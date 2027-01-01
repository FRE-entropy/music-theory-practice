// 练习进度纯函数：记录作答、维护错题本、汇总学习统计
import type {
  AnswerRecord,
  AnswerSource,
  DailyTotals,
  MistakeItem,
  ModuleId,
  ModuleTotals,
  PracticeState,
  Question,
  Settings,
} from '../core/types'
import { questionKey } from '../core/generator'
import { checkAnswer } from '../core/grading'

/** 历史记录保留的最大条数 */
export const HISTORY_LIMIT = 1000

/** 星期标签，与 Date.getDay() 的 0..6 对应 */
const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

/** 本地日期键 YYYY-MM-DD（按本地时区，不是 UTC） */
export function formatDateKey(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** 取本地当天中午 12:00，避免夏令时/时间边界造成的日期偏移 */
function localNoon(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0)
}

/** 判断某天是否活跃（当天答题数大于 0） */
function isActiveDay(state: PracticeState, date: Date): boolean {
  return (state.totals.daily[formatDateKey(date)]?.answered ?? 0) > 0
}

/** 记录一次作答的输入参数 */
export interface RecordAnswerInput {
  question: Question
  answer: string
  responseMs: number
  source: AnswerSource
  now?: number
}

/** 记录一次作答，返回新状态（不修改传入状态） */
export function recordAnswer(state: PracticeState, input: RecordAnswerInput): PracticeState {
  const now = input.now ?? Date.now()
  const { question, answer, source } = input
  const correct = checkAnswer(question, answer)
  const moduleId = question.module
  const difficulty = question.difficulty
  const key = questionKey(question)
  const responseMs = Math.max(0, Math.round(input.responseMs || 0))

  const record: AnswerRecord = {
    id: `${now}-${state.history.length}-${Math.random().toString(36).slice(2, 8)}`,
    moduleId,
    difficulty,
    questionKey: key,
    answer,
    correct,
    answeredAt: now,
    responseMs,
    source,
  }

  // 追加历史记录，超过上限时丢弃最旧记录
  const history = [...state.history, record]
  if (history.length > HISTORY_LIMIT) {
    history.splice(0, history.length - HISTORY_LIMIT)
  }

  // 累计统计：总计、按模块、按本地日期
  const notePrev = state.totals.byModule['note-reading'] ?? { answered: 0, correct: 0 }
  const intervalPrev = state.totals.byModule['interval-id'] ?? { answered: 0, correct: 0 }
  const chordPrev = state.totals.byModule['chord-id'] ?? { answered: 0, correct: 0 }
  const scalePrev = state.totals.byModule['scale-id'] ?? { answered: 0, correct: 0 }
  const byModule: Record<ModuleId, ModuleTotals> = {
    'note-reading': { answered: notePrev.answered, correct: notePrev.correct },
    'interval-id': { answered: intervalPrev.answered, correct: intervalPrev.correct },
    'chord-id': { answered: chordPrev.answered, correct: chordPrev.correct },
    'scale-id': { answered: scalePrev.answered, correct: scalePrev.correct },
  }
  const modulePrev = byModule[moduleId]
  byModule[moduleId] = {
    answered: modulePrev.answered + 1,
    correct: modulePrev.correct + (correct ? 1 : 0),
  }

  const dateKey = formatDateKey(new Date(now))
  const dayPrev = state.totals.daily[dateKey] ?? { answered: 0, correct: 0 }
  const daily: Record<string, DailyTotals> = {
    ...state.totals.daily,
    [dateKey]: {
      answered: dayPrev.answered + 1,
      correct: dayPrev.correct + (correct ? 1 : 0),
    },
  }

  const totals = {
    answered: state.totals.answered + 1,
    correct: state.totals.correct + (correct ? 1 : 0),
    byModule,
    daily,
  }

  // 错题本维护
  let mistakes: MistakeItem[]
  if (!correct) {
    const existingIndex = state.mistakes.findIndex((item) => item.questionKey === key)
    if (existingIndex >= 0) {
      // 已有错题：累加错误次数并刷新最近错误时间，保留首次错误时间与题目
      mistakes = state.mistakes.map((item, index) =>
        index === existingIndex
          ? { ...item, wrongCount: item.wrongCount + 1, lastWrongAt: now }
          : item,
      )
    } else {
      mistakes = [
        ...state.mistakes,
        {
          questionKey: key,
          moduleId,
          difficulty,
          question,
          wrongCount: 1,
          firstWrongAt: now,
          lastWrongAt: now,
        },
      ]
    }
  } else if (source === 'mistake-review') {
    // 错题重练答对：移出错题本
    mistakes = state.mistakes.filter((item) => item.questionKey !== key)
  } else {
    // 普通练习答对：不自动移出错题本
    mistakes = state.mistakes
  }

  return {
    schemaVersion: 3,
    updatedAt: now,
    settings: state.settings,
    mistakes,
    history,
    totals,
  }
}

/** 移除一条错题，返回新状态 */
export function removeMistake(state: PracticeState, key: string, now?: number): PracticeState {
  return {
    ...state,
    updatedAt: now ?? Date.now(),
    mistakes: state.mistakes.filter((item) => item.questionKey !== key),
  }
}

/** 合并更新设置（dailyGoal 至少为 1），返回新状态 */
export function updateSettings(
  state: PracticeState,
  patch: Partial<Settings>,
  now?: number,
): PracticeState {
  const dailyGoal =
    patch.dailyGoal !== undefined
      ? Math.max(1, Math.round(patch.dailyGoal))
      : state.settings.dailyGoal
  return {
    ...state,
    settings: { ...state.settings, ...patch, dailyGoal },
    updatedAt: now ?? Date.now(),
  }
}

/** 获取错题列表：可按模块筛选（不传或 'all' 返回全部），按 lastWrongAt 降序 */
export function getMistakes(state: PracticeState, moduleId?: ModuleId | 'all'): MistakeItem[] {
  const filtered =
    !moduleId || moduleId === 'all'
      ? [...state.mistakes]
      : state.mistakes.filter((item) => item.moduleId === moduleId)
  return filtered.sort((a, b) => b.lastWrongAt - a.lastWrongAt)
}

/** 今日已答题数（按本地自然日，包含答错） */
export function getTodayAnswered(state: PracticeState, now?: number): number {
  const dateKey = formatDateKey(new Date(now ?? Date.now()))
  return state.totals.daily[dateKey]?.answered ?? 0
}

/** 今日答对题数（按本地自然日，用于今日进度；答错不计入） */
export function getTodayCorrect(state: PracticeState, now?: number): number {
  const dateKey = formatDateKey(new Date(now ?? Date.now()))
  return state.totals.daily[dateKey]?.correct ?? 0
}

/** 连续打卡天数 */
export function getStreakDays(state: PracticeState, now?: number): number {
  const cursor = localNoon(new Date(now ?? Date.now()))
  if (!isActiveDay(state, cursor)) {
    // 今天不活跃时，从昨天开始统计
    cursor.setDate(cursor.getDate() - 1)
    if (!isActiveDay(state, cursor)) return 0
  }
  let streak = 0
  while (isActiveDay(state, cursor)) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

/** 单模块统计 */
export interface ModuleStat {
  answered: number
  correct: number
  accuracy: number
}

/** 单日统计 */
export interface DayStat {
  date: string
  weekdayLabel: string
  answered: number
  correct: number
  isToday: boolean
}

/** 学习统计汇总 */
export interface PracticeStats {
  /** 今日答题总数（答对 + 答错） */
  todayAnswered: number
  /** 今日答对题数（今日进度，答错不计入） */
  todayCorrect: number
  dailyGoal: number
  totalAnswered: number
  totalCorrect: number
  accuracy: number
  streakDays: number
  byModule: Record<ModuleId, ModuleStat>
  last7Days: DayStat[]
}

/** 汇总学习统计（accuracy 为 0..1，未作答时为 0） */
export function getStats(state: PracticeState, now?: number): PracticeStats {
  const nowValue = now ?? Date.now()
  const todayAnswered = getTodayAnswered(state, nowValue)
  const todayCorrect = getTodayCorrect(state, nowValue)
  const totalAnswered = state.totals.answered
  const totalCorrect = state.totals.correct

  const toModuleStat = (totals: ModuleTotals | undefined): ModuleStat => {
    const answered = totals?.answered ?? 0
    const correct = totals?.correct ?? 0
    return { answered, correct, accuracy: answered > 0 ? correct / answered : 0 }
  }

  // 最近 7 天：从 6 天前到今天，共 7 项
  const last7Days: DayStat[] = []
  const base = localNoon(new Date(nowValue))
  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset, 12, 0, 0, 0)
    const dateKey = formatDateKey(date)
    const dayTotals = state.totals.daily[dateKey]
    last7Days.push({
      date: dateKey,
      weekdayLabel: WEEKDAY_LABELS[date.getDay()],
      answered: dayTotals?.answered ?? 0,
      correct: dayTotals?.correct ?? 0,
      isToday: offset === 0,
    })
  }

  return {
    todayAnswered,
    todayCorrect,
    dailyGoal: state.settings.dailyGoal,
    totalAnswered,
    totalCorrect,
    accuracy: totalAnswered > 0 ? totalCorrect / totalAnswered : 0,
    streakDays: getStreakDays(state, nowValue),
    byModule: {
      'note-reading': toModuleStat(state.totals.byModule['note-reading']),
      'interval-id': toModuleStat(state.totals.byModule['interval-id']),
      'chord-id': toModuleStat(state.totals.byModule['chord-id']),
      'scale-id': toModuleStat(state.totals.byModule['scale-id']),
    },
    last7Days,
  }
}
