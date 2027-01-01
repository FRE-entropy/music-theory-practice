import { describe, expect, it } from 'vitest'
import type {
  AnswerSource,
  IntervalQuestion,
  NoteReadingQuestion,
  PracticeState,
  Question,
} from '../../core/types'
import { questionKey } from '../../core/generator'
import { pitchClassId } from '../../core/notes'
import { createInitialState } from '../repository'
import {
  HISTORY_LIMIT,
  formatDateKey,
  getMistakes,
  getStats,
  getStreakDays,
  getTodayAnswered,
  getTodayCorrect,
  recordAnswer,
  removeMistake,
  updateSettings,
} from '../progress'

/** 构造固定本地时间戳（月份为 0 基） */
function ts(year: number, month: number, day: number, hour = 10, minute = 0, second = 0): number {
  return new Date(year, month, day, hour, minute, second).getTime()
}

/** 构造音符认读题夹具 */
function makeNoteQuestion(
  pitch: NoteReadingQuestion['pitch'],
  difficulty: NoteReadingQuestion['difficulty'] = 'basic',
): NoteReadingQuestion {
  return {
    module: 'note-reading',
    difficulty,
    clef: 'treble',
    pitch,
    options: ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
    correctAnswer: pitchClassId(pitch),
  }
}

/** 构造音程识别题夹具 */
function makeIntervalQuestion(
  correctAnswer: IntervalQuestion['correctAnswer'],
  difficulty: IntervalQuestion['difficulty'] = 'basic',
): IntervalQuestion {
  return {
    module: 'interval-id',
    difficulty,
    mode: 'staff',
    clef: 'treble',
    lower: { letter: 'C', accidental: 0, octave: 4 },
    upper: { letter: 'E', accidental: 0, octave: 4 },
    options: [correctAnswer],
    correctAnswer,
  }
}

const qC4 = makeNoteQuestion({ letter: 'C', accidental: 0, octave: 4 })
const qD4 = makeNoteQuestion({ letter: 'D', accidental: 0, octave: 4 })
const qFSharp4 = makeNoteQuestion({ letter: 'F', accidental: 1, octave: 4 })
const qInterval = makeIntervalQuestion('M3')

/** 简化的作答调用 */
function answer(
  state: PracticeState,
  question: Question,
  answerText: string,
  now: number,
  source: AnswerSource = 'practice',
  responseMs = 1000,
): PracticeState {
  return recordAnswer(state, { question, answer: answerText, responseMs, source, now })
}

describe('formatDateKey', () => {
  it('按本地时区输出补零的 YYYY-MM-DD', () => {
    expect(formatDateKey(new Date(2026, 0, 5, 10, 0, 0))).toBe('2026-01-05')
    expect(formatDateKey(new Date(2026, 11, 22, 23, 59, 59))).toBe('2026-12-22')
    // 本地零点后不久仍属于当天，不应被转成 UTC 的前一天
    expect(formatDateKey(new Date(2026, 11, 22, 0, 30, 0))).toBe('2026-12-22')
  })
})

describe('recordAnswer 记录作答', () => {
  it('答对时更新 totals、byModule、daily、history 与 updatedAt', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const now = ts(2026, 11, 22, 10)
    const next = answer(initial, qC4, 'C', now, 'practice', 1234.6)

    expect(next).not.toBe(initial)
    expect(next.schemaVersion).toBe(3)
    expect(next.updatedAt).toBe(now)
    expect(next.settings).toEqual(initial.settings)

    expect(next.totals.answered).toBe(1)
    expect(next.totals.correct).toBe(1)
    expect(next.totals.byModule['note-reading']).toEqual({ answered: 1, correct: 1 })
    expect(next.totals.byModule['interval-id']).toEqual({ answered: 0, correct: 0 })
    expect(next.totals.daily['2026-12-22']).toEqual({ answered: 1, correct: 1 })

    expect(next.history).toHaveLength(1)
    const record = next.history[0]
    expect(record.moduleId).toBe('note-reading')
    expect(record.difficulty).toBe('basic')
    expect(record.questionKey).toBe(questionKey(qC4))
    expect(record.answer).toBe('C')
    expect(record.correct).toBe(true)
    expect(record.answeredAt).toBe(now)
    expect(record.responseMs).toBe(1235)
    expect(record.source).toBe('practice')
    expect(typeof record.id).toBe('string')
    expect(record.id.length).toBeGreaterThan(0)

    expect(next.mistakes).toEqual([])
  })

  it('答错时计入作答但正确数不增加，并写入错题本', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const now = ts(2026, 11, 22, 10)
    const next = answer(initial, qC4, 'D', now, 'practice', -20)

    expect(next.totals.answered).toBe(1)
    expect(next.totals.correct).toBe(0)
    expect(next.totals.byModule['note-reading']).toEqual({ answered: 1, correct: 0 })
    expect(next.totals.daily['2026-12-22']).toEqual({ answered: 1, correct: 0 })
    expect(next.history[0].correct).toBe(false)
    expect(next.history[0].answer).toBe('D')
    expect(next.history[0].responseMs).toBe(0)

    expect(next.mistakes).toHaveLength(1)
    const mistake = next.mistakes[0]
    expect(mistake.questionKey).toBe(questionKey(qC4))
    expect(mistake.moduleId).toBe('note-reading')
    expect(mistake.difficulty).toBe('basic')
    expect(mistake.question).toEqual(qC4)
    expect(mistake.wrongCount).toBe(1)
    expect(mistake.firstWrongAt).toBe(now)
    expect(mistake.lastWrongAt).toBe(now)
  })

  it('音程题按 interval-id 模块累计', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const now = ts(2026, 11, 22, 10)
    const next = answer(initial, qInterval, 'M3', now, 'practice', 800)

    expect(next.history[0].moduleId).toBe('interval-id')
    expect(next.history[0].difficulty).toBe('basic')
    expect(next.history[0].correct).toBe(true)
    expect(next.totals.byModule['interval-id']).toEqual({ answered: 1, correct: 1 })
    expect(next.totals.byModule['note-reading']).toEqual({ answered: 0, correct: 0 })
  })

  it('判分与传入答案一致：错误答案始终判错', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const now = ts(2026, 11, 22, 10)
    const wrong = answer(initial, qC4, 'E', now)
    expect(wrong.history[0].correct).toBe(false)
    expect(wrong.totals.correct).toBe(0)
    expect(wrong.mistakes).toHaveLength(1)

    const right = answer(initial, qC4, qC4.correctAnswer, now)
    expect(right.history[0].correct).toBe(true)
    expect(right.totals.correct).toBe(1)
    expect(right.mistakes).toEqual([])
  })

  it('不修改传入的原状态（不可变）', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const snapshot = JSON.parse(JSON.stringify(initial)) as PracticeState
    const now = ts(2026, 11, 22, 10)

    const wrongState = answer(initial, qC4, 'D', now)
    answer(wrongState, qC4, 'C', now + 1000, 'mistake-review')

    expect(initial).toEqual(snapshot)
    expect(initial.history).toHaveLength(0)
    expect(initial.mistakes).toHaveLength(0)
    expect(initial.totals.answered).toBe(0)
    expect(initial.totals.daily).toEqual({})
    expect(initial.updatedAt).toBe(ts(2026, 11, 22, 9))

    // 新状态与原状态不共享 history / totals / byModule / daily 引用
    expect(wrongState.history).not.toBe(initial.history)
    expect(wrongState.totals).not.toBe(initial.totals)
    expect(wrongState.totals.byModule).not.toBe(initial.totals.byModule)
    expect(wrongState.totals.daily).not.toBe(initial.totals.daily)
  })
})

describe('错题本维护', () => {
  it('同一题答错两次只保留一条，wrongCount 累加，首次时间保留、最近时间更新', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const t1 = ts(2026, 11, 22, 10)
    const t2 = ts(2026, 11, 22, 11)

    const state1 = answer(initial, qC4, 'D', t1)
    const state2 = answer(state1, qC4, 'A', t2)

    expect(state2.mistakes).toHaveLength(1)
    const mistake = state2.mistakes[0]
    expect(mistake.questionKey).toBe(questionKey(qC4))
    expect(mistake.wrongCount).toBe(2)
    expect(mistake.firstWrongAt).toBe(t1)
    expect(mistake.lastWrongAt).toBe(t2)
    expect(mistake.question).toEqual(qC4)
    expect(state1.mistakes[0].wrongCount).toBe(1)
  })

  it('不同题目的错题分别保留', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const state1 = answer(initial, qC4, 'D', ts(2026, 11, 22, 10))
    const state2 = answer(state1, qD4, 'C', ts(2026, 11, 22, 11))
    const state3 = answer(state2, qInterval, 'm3', ts(2026, 11, 22, 12))

    expect(state3.mistakes).toHaveLength(3)
    const keys = state3.mistakes.map((item) => item.questionKey)
    expect(keys).toContain(questionKey(qC4))
    expect(keys).toContain(questionKey(qD4))
    expect(keys).toContain(questionKey(qInterval))
    expect(new Set(keys).size).toBe(3)
  })

  it('普通练习答对不移除已有错题', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const t1 = ts(2026, 11, 22, 10)
    const t2 = ts(2026, 11, 22, 11)
    const state1 = answer(initial, qC4, 'D', t1)
    const state2 = answer(state1, qC4, 'C', t2, 'practice')

    expect(state2.mistakes).toHaveLength(1)
    expect(state2.mistakes[0].wrongCount).toBe(1)
    expect(state2.mistakes[0].firstWrongAt).toBe(t1)
    expect(state2.mistakes[0].lastWrongAt).toBe(t1)
    expect(state2.history[1].correct).toBe(true)
  })

  it('错题重练答对时移除该错题', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const state1 = answer(initial, qC4, 'D', ts(2026, 11, 22, 10))
    const state2 = answer(state1, qC4, 'C', ts(2026, 11, 22, 11), 'mistake-review')

    expect(state2.mistakes).toEqual([])
    expect(state2.history[1].source).toBe('mistake-review')
    expect(state2.history[1].correct).toBe(true)
    expect(state2.totals.correct).toBe(1)
  })

  it('错题重练答错时 wrongCount 加一并保留错题', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const t1 = ts(2026, 11, 22, 10)
    const t2 = ts(2026, 11, 22, 11)
    const state1 = answer(initial, qC4, 'D', t1)
    const state2 = answer(state1, qC4, 'E', t2, 'mistake-review')

    expect(state2.mistakes).toHaveLength(1)
    expect(state2.mistakes[0].wrongCount).toBe(2)
    expect(state2.mistakes[0].firstWrongAt).toBe(t1)
    expect(state2.mistakes[0].lastWrongAt).toBe(t2)
    expect(state2.totals.answered).toBe(2)
    expect(state2.totals.correct).toBe(0)
  })

  it('removeMistake 移除指定错题并更新 updatedAt，不修改原状态', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    let state = answer(initial, qC4, 'D', ts(2026, 11, 22, 10))
    state = answer(state, qD4, 'C', ts(2026, 11, 22, 11))
    const snapshot = JSON.parse(JSON.stringify(state)) as PracticeState
    const t3 = ts(2026, 11, 22, 12)

    const next = removeMistake(state, questionKey(qC4), t3)
    expect(next.mistakes).toHaveLength(1)
    expect(next.mistakes[0].questionKey).toBe(questionKey(qD4))
    expect(next.updatedAt).toBe(t3)
    expect(state).toEqual(snapshot)

    // 移除不存在的错题不报错，其余数据保留
    const noop = removeMistake(state, 'not-exist', t3)
    expect(noop.mistakes).toHaveLength(2)
    expect(noop.updatedAt).toBe(t3)
  })

  it('getMistakes 按 lastWrongAt 降序并支持按模块筛选', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    let state = answer(initial, qC4, 'D', ts(2026, 11, 22, 10))
    state = answer(state, qD4, 'C', ts(2026, 11, 22, 11))
    state = answer(state, qInterval, 'm3', ts(2026, 11, 22, 12))
    state = answer(state, qFSharp4, 'F', ts(2026, 11, 22, 13))

    const originalOrder = state.mistakes.map((item) => item.questionKey)

    const all = getMistakes(state)
    expect(all.map((item) => item.questionKey)).toEqual([
      questionKey(qFSharp4),
      questionKey(qInterval),
      questionKey(qD4),
      questionKey(qC4),
    ])

    const allExplicit = getMistakes(state, 'all')
    expect(allExplicit.map((item) => item.questionKey)).toEqual(all.map((item) => item.questionKey))

    const notes = getMistakes(state, 'note-reading')
    expect(notes).toHaveLength(3)
    expect(notes.every((item) => item.moduleId === 'note-reading')).toBe(true)
    expect(notes.map((item) => item.questionKey)).toEqual([
      questionKey(qFSharp4),
      questionKey(qD4),
      questionKey(qC4),
    ])

    const intervals = getMistakes(state, 'interval-id')
    expect(intervals).toHaveLength(1)
    expect(intervals[0].questionKey).toBe(questionKey(qInterval))

    // 不修改原状态的错题顺序
    expect(state.mistakes.map((item) => item.questionKey)).toEqual(originalOrder)

    // 再次答错旧题后，最近错误时间更新，排序随之变化
    const updated = answer(state, qC4, 'D', ts(2026, 11, 22, 14))
    expect(getMistakes(updated)[0].questionKey).toBe(questionKey(qC4))
  })
})

describe('history 上限', () => {
  it('记录 1005 次后只保留最近 1000 条，累计数仍为 1005', () => {
    const base = ts(2026, 11, 22, 10)
    let state = createInitialState(base)
    for (let index = 0; index < 1005; index++) {
      state = answer(state, qC4, 'C', base + index * 1000)
    }

    expect(state.history).toHaveLength(HISTORY_LIMIT)
    expect(state.history).toHaveLength(1000)
    expect(state.totals.answered).toBe(1005)
    expect(state.totals.correct).toBe(1005)
    expect(state.mistakes).toHaveLength(0)

    // 最旧的 5 条被丢弃，保留索引 5..1004 的记录
    expect(state.history[0].answeredAt).toBe(base + 5 * 1000)
    expect(state.history[state.history.length - 1].answeredAt).toBe(base + 1004 * 1000)
    expect(new Set(state.history.map((item) => item.id)).size).toBe(1000)
  })
})

describe('getStreakDays 连续打卡', () => {
  it('今天、昨天、前天均活跃时返回 3', () => {
    let state = createInitialState(ts(2026, 11, 1))
    state = answer(state, qC4, 'C', ts(2026, 11, 20, 10))
    state = answer(state, qC4, 'C', ts(2026, 11, 21, 10))
    state = answer(state, qC4, 'C', ts(2026, 11, 22, 10))
    expect(getStreakDays(state, ts(2026, 11, 22, 20))).toBe(3)
  })

  it('今天不活跃但昨天、前天活跃时返回 2', () => {
    let state = createInitialState(ts(2026, 11, 1))
    state = answer(state, qC4, 'C', ts(2026, 11, 20, 10))
    state = answer(state, qC4, 'C', ts(2026, 11, 21, 10))
    expect(getStreakDays(state, ts(2026, 11, 22, 20))).toBe(2)
  })

  it('昨天不活跃时返回 0（即使前天活跃）', () => {
    let state = createInitialState(ts(2026, 11, 1))
    state = answer(state, qC4, 'C', ts(2026, 11, 20, 10))
    expect(getStreakDays(state, ts(2026, 11, 22, 20))).toBe(0)
  })

  it('跨月边界（2026-02-28 与 2026-03-01）连续计数正确', () => {
    let state = createInitialState(ts(2026, 1, 1))
    state = answer(state, qC4, 'C', ts(2026, 1, 27, 10))
    state = answer(state, qC4, 'C', ts(2026, 1, 28, 10))
    state = answer(state, qC4, 'C', ts(2026, 2, 1, 10))
    expect(getStreakDays(state, ts(2026, 2, 1, 12))).toBe(3)

    // 缺少 2 月 27 日时，从 3 月 1 日向前只连续到 2 月 28 日
    let twoDays = createInitialState(ts(2026, 1, 1))
    twoDays = answer(twoDays, qC4, 'C', ts(2026, 1, 28, 10))
    twoDays = answer(twoDays, qC4, 'C', ts(2026, 2, 1, 10))
    expect(getStreakDays(twoDays, ts(2026, 2, 1, 12))).toBe(2)
  })

  it('跨年边界（2025-12-31 与 2026-01-01）连续计数正确', () => {
    let state = createInitialState(ts(2025, 11, 1))
    state = answer(state, qC4, 'C', ts(2025, 11, 31, 10))
    state = answer(state, qC4, 'C', ts(2026, 0, 1, 10))
    expect(getStreakDays(state, ts(2026, 0, 1, 12))).toBe(2)
  })

  it('同一天多次答题不重复计天', () => {
    let state = createInitialState(ts(2026, 11, 1))
    state = answer(state, qC4, 'C', ts(2026, 11, 22, 8))
    state = answer(state, qC4, 'C', ts(2026, 11, 22, 12))
    state = answer(state, qC4, 'C', ts(2026, 11, 22, 20))
    expect(getStreakDays(state, ts(2026, 11, 22, 23))).toBe(1)
  })

  it('空状态返回 0', () => {
    const state = createInitialState(ts(2026, 11, 1))
    expect(getStreakDays(state, ts(2026, 11, 22, 10))).toBe(0)
  })
})

describe('getTodayAnswered 与 getTodayCorrect', () => {
  it('今日作答数包含答错，今日进度只统计答对', () => {
    let state = createInitialState(ts(2026, 11, 1))
    state = answer(state, qC4, 'C', ts(2026, 11, 21, 10))
    state = answer(state, qC4, 'C', ts(2026, 11, 22, 10))
    state = answer(state, qC4, 'D', ts(2026, 11, 22, 11))

    expect(getTodayAnswered(state, ts(2026, 11, 22, 23))).toBe(2)
    expect(getTodayCorrect(state, ts(2026, 11, 22, 23))).toBe(1)
    expect(getTodayAnswered(state, ts(2026, 11, 21, 23))).toBe(1)
    expect(getTodayCorrect(state, ts(2026, 11, 21, 23))).toBe(1)
    expect(getTodayCorrect(state, ts(2026, 11, 23, 0, 1))).toBe(0)
    expect(getTodayAnswered(createInitialState(ts(2026, 11, 1)), ts(2026, 11, 22, 10))).toBe(0)
    expect(getTodayCorrect(createInitialState(ts(2026, 11, 1)), ts(2026, 11, 22, 10))).toBe(0)
  })
})

describe('getStats 学习统计', () => {
  it('汇总今日、累计、正确率、模块统计与最近 7 天', () => {
    let state = createInitialState(ts(2026, 11, 1))
    state = updateSettings(state, { dailyGoal: 15 }, ts(2026, 11, 1, 9))

    // 12-16：1 对
    state = answer(state, qC4, 'C', ts(2026, 11, 16, 10))
    // 12-18：1 对 1 错
    state = answer(state, qC4, 'C', ts(2026, 11, 18, 10))
    state = answer(state, qD4, 'A', ts(2026, 11, 18, 10, 5))
    // 12-22（今天）：3 题，2 对 1 错
    state = answer(state, qInterval, 'M3', ts(2026, 11, 22, 10))
    state = answer(state, qFSharp4, 'F', ts(2026, 11, 22, 10, 5))
    state = answer(state, qC4, 'C', ts(2026, 11, 22, 10, 10))

    const now = ts(2026, 11, 22, 20)
    const stats = getStats(state, now)

    expect(stats.todayAnswered).toBe(3)
    expect(stats.todayCorrect).toBe(2)
    expect(stats.dailyGoal).toBe(15)
    expect(stats.totalAnswered).toBe(6)
    expect(stats.totalCorrect).toBe(4)
    expect(stats.accuracy).toBeCloseTo(4 / 6, 10)
    expect(stats.streakDays).toBe(1)

    expect(stats.byModule['note-reading'].answered).toBe(5)
    expect(stats.byModule['note-reading'].correct).toBe(3)
    expect(stats.byModule['note-reading'].accuracy).toBeCloseTo(3 / 5, 10)
    expect(stats.byModule['interval-id']).toEqual({ answered: 1, correct: 1, accuracy: 1 })

    expect(stats.last7Days).toHaveLength(7)
    expect(stats.last7Days.map((day) => day.date)).toEqual([
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
    ])
    expect(stats.last7Days.map((day) => day.weekdayLabel)).toEqual([
      '周三',
      '周四',
      '周五',
      '周六',
      '周日',
      '周一',
      '周二',
    ])
    expect(stats.last7Days.map((day) => day.answered)).toEqual([1, 0, 2, 0, 0, 0, 3])
    expect(stats.last7Days.map((day) => day.correct)).toEqual([1, 0, 1, 0, 0, 0, 2])
    expect(stats.last7Days.map((day) => day.isToday)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ])
  })

  it('空状态：正确率为 0，三个模块都存在，最近 7 天全为 0', () => {
    const state = createInitialState(ts(2026, 11, 22, 9))
    const stats = getStats(state, ts(2026, 11, 22, 10))

    expect(stats.todayAnswered).toBe(0)
    expect(stats.todayCorrect).toBe(0)
    expect(stats.dailyGoal).toBe(20)
    expect(stats.totalAnswered).toBe(0)
    expect(stats.totalCorrect).toBe(0)
    expect(stats.accuracy).toBe(0)
    expect(stats.streakDays).toBe(0)
    expect(stats.byModule).toEqual({
      'note-reading': { answered: 0, correct: 0, accuracy: 0 },
      'interval-id': { answered: 0, correct: 0, accuracy: 0 },
      'chord-id': { answered: 0, correct: 0, accuracy: 0 },
      'scale-id': { answered: 0, correct: 0, accuracy: 0 },
    })
    expect(stats.last7Days).toHaveLength(7)
    expect(stats.last7Days.map((day) => day.date)).toEqual([
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
    ])
    for (const day of stats.last7Days) {
      expect(day.answered).toBe(0)
      expect(day.correct).toBe(0)
    }
    expect(stats.last7Days[6].isToday).toBe(true)
    expect(stats.last7Days.filter((day) => day.isToday)).toHaveLength(1)
  })

  it('最近 7 天可跨月正确回溯', () => {
    let state = createInitialState(ts(2026, 1, 1))
    state = answer(state, qC4, 'C', ts(2026, 2, 1, 10))
    const stats = getStats(state, ts(2026, 2, 1, 12))

    expect(stats.last7Days.map((day) => day.date)).toEqual([
      '2026-02-23',
      '2026-02-24',
      '2026-02-25',
      '2026-02-26',
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
    ])
    expect(stats.last7Days[6].answered).toBe(1)
    expect(stats.last7Days[6].isToday).toBe(true)
  })
})

describe('updateSettings 更新设置', () => {
  it('合并部分设置且不修改原状态', () => {
    const state = createInitialState(ts(2026, 11, 22, 9))
    const t1 = ts(2026, 11, 22, 10)
    const next = updateSettings(state, { displayMode: 'letter' }, t1)

    expect(next).not.toBe(state)
    expect(next.settings).not.toBe(state.settings)
    expect(next.settings).toEqual({
      displayMode: 'letter',
      soundEnabled: true,
      dailyGoal: 20,
      intervalPlayback: 'sequential',
      autoPlayReferenceTone: false,
    })
    expect(next.updatedAt).toBe(t1)
    expect(state.settings).toEqual({
      displayMode: 'both',
      soundEnabled: true,
      dailyGoal: 20,
      intervalPlayback: 'sequential',
      autoPlayReferenceTone: false,
    })
    expect(state.updatedAt).toBe(ts(2026, 11, 22, 9))

    const full = updateSettings(
      state,
      { displayMode: 'solfege', soundEnabled: false, dailyGoal: 30, intervalPlayback: 'together' },
      t1,
    )
    expect(full.settings).toEqual({
      displayMode: 'solfege',
      soundEnabled: false,
      dailyGoal: 30,
      intervalPlayback: 'together',
      autoPlayReferenceTone: false,
    })
  })

  it('dailyGoal 下限为 1 并取整', () => {
    const state = createInitialState(ts(2026, 11, 22, 9))
    const now = ts(2026, 11, 22, 10)

    expect(updateSettings(state, { dailyGoal: 0 }, now).settings.dailyGoal).toBe(1)
    expect(updateSettings(state, { dailyGoal: -10 }, now).settings.dailyGoal).toBe(1)
    expect(updateSettings(state, { dailyGoal: 0.2 }, now).settings.dailyGoal).toBe(1)
    expect(updateSettings(state, { dailyGoal: 12.6 }, now).settings.dailyGoal).toBe(13)
    expect(updateSettings(state, { dailyGoal: 50 }, now).settings.dailyGoal).toBe(50)
  })

  it('更新设置时保留错题、历史与统计', () => {
    const initial = createInitialState(ts(2026, 11, 22, 9))
    const answered = answer(initial, qC4, 'D', ts(2026, 11, 22, 10))
    const next = updateSettings(answered, { soundEnabled: false }, ts(2026, 11, 22, 11))

    expect(next.history).toEqual(answered.history)
    expect(next.mistakes).toEqual(answered.mistakes)
    expect(next.totals).toEqual(answered.totals)
    expect(next.settings.soundEnabled).toBe(false)
    expect(next.updatedAt).toBe(ts(2026, 11, 22, 11))
  })
})
