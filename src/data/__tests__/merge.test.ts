import { describe, expect, it } from 'vitest'
import type {
  AnswerRecord,
  MistakeItem,
  ModuleId,
  PracticeState,
  Settings,
} from '../../core/types'
import { createInitialState, normalizeState } from '../repository'
import { HISTORY_LIMIT, formatDateKey } from '../progress'
import { mergeStates } from '../merge'

/** 基准时间：2026-03-01 10:00（本地时间） */
const T0 = new Date(2026, 2, 1, 10, 0, 0).getTime()
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/** 构造答题记录 */
function record(
  id: string,
  moduleId: ModuleId,
  correct: boolean,
  answeredAt: number,
  source: AnswerRecord['source'] = 'practice',
): AnswerRecord {
  return {
    id,
    moduleId,
    difficulty: 'basic',
    questionKey: `q-${id}`,
    answer: 'C',
    correct,
    answeredAt,
    responseMs: 1000,
    source,
  }
}

/** 构造错题条目 */
function mistake(
  questionKey: string,
  wrongCount: number,
  firstWrongAt: number,
  lastWrongAt: number,
): MistakeItem {
  return {
    questionKey,
    moduleId: 'note-reading',
    difficulty: 'basic',
    question: {
      module: 'note-reading',
      difficulty: 'basic',
      clef: 'treble',
      pitch: { letter: 'C', accidental: 0, octave: 4 },
      options: ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
      correctAnswer: 'C',
    },
    wrongCount,
    firstWrongAt,
    lastWrongAt,
  }
}

/** 根据历史记录计算与真实作答一致的统计 */
function totalsFromHistory(history: AnswerRecord[]): PracticeState['totals'] {
  const totals: PracticeState['totals'] = {
    answered: history.length,
    correct: history.filter((item) => item.correct).length,
    byModule: {
      'note-reading': { answered: 0, correct: 0 },
      'interval-id': { answered: 0, correct: 0 },
      'chord-id': { answered: 0, correct: 0 },
      'scale-id': { answered: 0, correct: 0 },
    },
    daily: {},
  }
  for (const item of history) {
    const moduleTotals = totals.byModule[item.moduleId]
    moduleTotals.answered += 1
    if (item.correct) moduleTotals.correct += 1
    const dateKey = formatDateKey(new Date(item.answeredAt))
    const day = totals.daily[dateKey] ?? { answered: 0, correct: 0 }
    day.answered += 1
    if (item.correct) day.correct += 1
    totals.daily[dateKey] = day
  }
  return totals
}

/** 构造练习状态 */
function makeState(options: {
  updatedAt?: number
  settings?: Partial<Settings>
  history?: AnswerRecord[]
  mistakes?: MistakeItem[]
} = {}): PracticeState {
  const base = createInitialState(T0)
  const history = options.history ?? []
  return {
    ...base,
    updatedAt: options.updatedAt ?? T0,
    settings: { ...base.settings, ...options.settings },
    history,
    mistakes: options.mistakes ?? [],
    totals: totalsFromHistory(history),
  }
}

describe('mergeStates', () => {
  it('含和弦模块的同步反复规范化与合并不会放大今日统计', () => {
    const local = makeState({
      history: [
        record('c1', 'chord-id', true, T0),
        record('c2', 'chord-id', false, T0 + HOUR),
      ],
    })
    let current = local
    let remote = normalizeState(JSON.parse(JSON.stringify(local)))
    for (let i = 0; i < 5; i++) {
      current = mergeStates(current, normalizeState(JSON.parse(JSON.stringify(remote))))
      remote = normalizeState(JSON.parse(JSON.stringify(current)))
    }
    const dateKey = formatDateKey(new Date(T0))
    expect(current.totals.daily[dateKey]).toEqual({ answered: 2, correct: 1 })
    expect(current.totals.answered).toBe(2)
    expect(current.totals.byModule['chord-id']).toEqual({ answered: 2, correct: 1 })
  })

  it('合并两端历史记录，并按两端新增记录累计统计', () => {
    const local = makeState({
      history: [
        record('a1', 'note-reading', true, T0),
        record('a2', 'interval-id', false, T0 + HOUR),
      ],
    })
    const remote = makeState({
      history: [
        record('b1', 'note-reading', false, T0 + 2 * HOUR),
        record('b2', 'interval-id', true, T0 + 2 * HOUR + 1000),
      ],
    })

    const merged = mergeStates(local, remote)

    expect(merged.history.map((item) => item.id)).toEqual(['a1', 'a2', 'b1', 'b2'])
    expect(merged.totals.answered).toBe(4)
    expect(merged.totals.correct).toBe(2)
    expect(merged.totals.byModule['note-reading']).toEqual({ answered: 2, correct: 1 })
    expect(merged.totals.byModule['interval-id']).toEqual({ answered: 2, correct: 1 })
    const dateKey = formatDateKey(new Date(T0))
    expect(merged.totals.daily[dateKey]).toEqual({ answered: 4, correct: 2 })
  })

  it('相同 id 的历史记录只保留一份', () => {
    const shared = record('same', 'note-reading', true, T0)
    const local = makeState({ history: [shared] })
    const remote = makeState({ history: [shared] })

    const merged = mergeStates(local, remote)

    expect(merged.history).toHaveLength(1)
    expect(merged.totals.answered).toBe(1)
  })

  it('历史记录超过上限时保留最近 1000 条，统计不丢失', () => {
    const localHistory = Array.from({ length: HISTORY_LIMIT }, (_, index) =>
      record(`l${index}`, 'note-reading', true, T0 + index * 1000),
    )
    const remoteHistory = [
      record('r0', 'interval-id', false, T0 + HISTORY_LIMIT * 1000),
      record('r1', 'interval-id', true, T0 + HISTORY_LIMIT * 1000 + 1000),
    ]

    const merged = mergeStates(
      makeState({ history: localHistory }),
      makeState({ history: remoteHistory }),
    )

    expect(merged.history).toHaveLength(HISTORY_LIMIT)
    expect(merged.history[0].id).toBe('l2')
    expect(merged.history[merged.history.length - 1].id).toBe('r1')
    expect(merged.totals.answered).toBe(HISTORY_LIMIT + 2)
    expect(merged.totals.correct).toBe(HISTORY_LIMIT + 1)
  })

  it('历史截断后与新记录合并不会重复累计统计（单端继续作答）', () => {
    const shared = Array.from({ length: HISTORY_LIMIT }, (_, index) =>
      record(`r${index}`, 'note-reading', true, T0 + index * 1000),
    )
    const remote = makeState({ history: shared })
    const localHistory = [
      ...shared.slice(1),
      record('new', 'note-reading', true, T0 + HISTORY_LIMIT * 1000),
    ]
    const local = makeState({ history: localHistory })

    const merged = mergeStates(local, remote)
    const dateKey = formatDateKey(new Date(T0))
    expect(merged.totals.answered).toBe(HISTORY_LIMIT + 1)
    expect(merged.totals.daily[dateKey]).toEqual({
      answered: HISTORY_LIMIT + 1,
      correct: HISTORY_LIMIT + 1,
    })

    // 与旧云端重复合并、或重复合并自身，统计都保持稳定
    expect(mergeStates(merged, remote).totals.answered).toBe(HISTORY_LIMIT + 1)
    expect(mergeStates(merged, merged).totals.answered).toBe(HISTORY_LIMIT + 1)
  })

  it('历史截断后两端各自新增记录时能正确累加且不膨胀', () => {
    const shared = Array.from({ length: HISTORY_LIMIT }, (_, index) =>
      record(`s${index}`, 'note-reading', true, T0 + index * 1000),
    )
    const local = makeState({
      history: [
        ...shared.slice(1),
        record('local-new', 'note-reading', true, T0 + HISTORY_LIMIT * 1000),
      ],
    })
    const remote = makeState({
      history: [
        ...shared.slice(1),
        record('remote-new', 'interval-id', false, T0 + HISTORY_LIMIT * 1000 + 500),
      ],
    })

    const merged = mergeStates(local, remote)
    expect(merged.history).toHaveLength(HISTORY_LIMIT)
    expect(merged.history.some((item) => item.id === 'local-new')).toBe(true)
    expect(merged.history.some((item) => item.id === 'remote-new')).toBe(true)
    expect(merged.totals.answered).toBe(HISTORY_LIMIT + 1)
    expect(merged.totals.correct).toBe(HISTORY_LIMIT)
    expect(merged.totals.byModule['interval-id']).toEqual({ answered: 1, correct: 0 })
    expect(mergeStates(merged, local).totals.answered).toBe(HISTORY_LIMIT + 1)
    expect(mergeStates(merged, remote).totals.answered).toBe(HISTORY_LIMIT + 1)
  })

  it('本机为全新状态时采用云端的设置与记录，不被默认设置覆盖', () => {
    const remote = makeState({
      updatedAt: T0,
      settings: { displayMode: 'letter', dailyGoal: 50, intervalPlayback: 'together' },
      history: [record('r1', 'note-reading', true, T0)],
    })
    // 全新本机状态的 updatedAt 更新，但没有任何练习数据
    const local = createInitialState(T0 + DAY)

    const merged = mergeStates(local, remote)

    expect(merged.settings.displayMode).toBe('letter')
    expect(merged.settings.dailyGoal).toBe(50)
    expect(merged.settings.intervalPlayback).toBe('together')
    expect(merged.totals.answered).toBe(1)
    expect(merged.updatedAt).toBe(T0 + DAY)
  })

  it('两端都有练习数据时设置取 updatedAt 较新的一侧', () => {
    const localHistory = [record('l1', 'note-reading', true, T0)]
    const remoteHistory = [record('r1', 'note-reading', true, T0)]

    const localNewer = mergeStates(
      makeState({ updatedAt: T0 + DAY, settings: { dailyGoal: 30 }, history: localHistory }),
      makeState({ updatedAt: T0, settings: { dailyGoal: 50 }, history: remoteHistory }),
    )
    expect(localNewer.settings.dailyGoal).toBe(30)

    const remoteNewer = mergeStates(
      makeState({ updatedAt: T0, settings: { dailyGoal: 30 }, history: localHistory }),
      makeState({ updatedAt: T0 + DAY, settings: { dailyGoal: 50 }, history: remoteHistory }),
    )
    expect(remoteNewer.settings.dailyGoal).toBe(50)
  })

  it('错题按题目合并：错误次数取较大值，首次错误取较早值，最近错误取较晚值', () => {
    const local = makeState({
      mistakes: [
        mistake('q1', 2, T0, T0 + 2 * HOUR),
        mistake('only-local', 1, T0, T0),
      ],
    })
    const remote = makeState({
      mistakes: [
        mistake('q1', 1, T0 + HOUR, T0 + 3 * HOUR),
        mistake('only-remote', 4, T0, T0 + 4 * HOUR),
      ],
    })

    const merged = mergeStates(local, remote)
    const byKey = new Map(merged.mistakes.map((item) => [item.questionKey, item]))

    expect(byKey.get('q1')).toMatchObject({
      wrongCount: 2,
      firstWrongAt: T0,
      lastWrongAt: T0 + 3 * HOUR,
    })
    expect(byKey.has('only-local')).toBe(true)
    expect(byKey.get('only-remote')?.wrongCount).toBe(4)
  })

  it('错题重练答对后，不会因另一端仍有旧错题而被重新合并回来', () => {
    const remote = makeState({
      mistakes: [
        mistake('q-resolved', 1, T0, T0 + 2 * HOUR),
        mistake('q-still-wrong', 1, T0, T0 + 4 * HOUR),
      ],
    })
    const local = makeState({
      history: [
        record('resolved', 'note-reading', true, T0 + 3 * HOUR, 'mistake-review'),
      ],
    })

    const merged = mergeStates(local, remote)
    const keys = merged.mistakes.map((item) => item.questionKey)

    expect(keys).not.toContain('q-resolved')
    expect(keys).toContain('q-still-wrong')
  })

  it('合并结果幂等：重复合并不会重复累计统计', () => {
    const local = makeState({
      history: [
        record('l1', 'note-reading', true, T0),
        record('l2', 'note-reading', false, T0 + HOUR),
      ],
      mistakes: [mistake('q1', 2, T0, T0 + HOUR)],
    })
    const remote = makeState({
      history: [record('r1', 'interval-id', true, T0 + 2 * HOUR)],
      mistakes: [mistake('q2', 1, T0, T0 + 2 * HOUR)],
    })

    const merged = mergeStates(local, remote)
    const mergedAgain = mergeStates(merged, merged)
    const mergedWithRemote = mergeStates(merged, remote)

    expect(mergedAgain).toEqual(merged)
    expect(mergedWithRemote).toEqual(merged)
    expect(mergedAgain.totals.answered).toBe(3)
  })

  it('不修改传入的本地与云端状态', () => {
    const local = makeState({
      history: [record('l1', 'note-reading', true, T0)],
      mistakes: [mistake('q1', 1, T0, T0)],
    })
    const remote = makeState({
      history: [record('r1', 'interval-id', false, T0 + HOUR)],
    })
    const localSnapshot = JSON.parse(JSON.stringify(local))
    const remoteSnapshot = JSON.parse(JSON.stringify(remote))

    mergeStates(local, remote)

    expect(local).toEqual(localSnapshot)
    expect(remote).toEqual(remoteSnapshot)
  })
})
