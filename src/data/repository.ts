// 练习数据仓库：存储契约、初始状态与存储数据的规范化
import type {
  AnswerRecord,
  DailyTotals,
  Difficulty,
  MistakeItem,
  ModuleId,
  ModuleTotals,
  PracticeState,
  Settings,
} from '../core/types'
import { HISTORY_LIMIT, formatDateKey } from './progress'

/** 本地存储使用的键名 */
export const STORAGE_KEY = 'mtp:v1'

/** 默认设置 */
export const DEFAULT_SETTINGS: Settings = {
  displayMode: 'both',
  soundEnabled: true,
  dailyGoal: 20,
  intervalPlayback: 'sequential',
  autoPlayReferenceTone: false,
}

/** 练习数据仓库接口：load 读取状态，save 持久化状态 */
export interface PracticeRepository {
  load(): PracticeState
  save(state: PracticeState): void
}

/** 创建全新的初始练习状态（每次返回独立对象，避免共享引用） */
export function createInitialState(now?: number): PracticeState {
  return {
    schemaVersion: 3,
    updatedAt: now ?? Date.now(),
    settings: { ...DEFAULT_SETTINGS },
    mistakes: [],
    history: [],
    totals: {
      answered: 0,
      correct: 0,
      byModule: {
        'note-reading': { answered: 0, correct: 0 },
        'interval-id': { answered: 0, correct: 0 },
        'chord-id': { answered: 0, correct: 0 },
        'scale-id': { answered: 0, correct: 0 },
      },
      daily: {},
    },
  }
}

/** 是否为普通对象（排除 null 与数组） */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 是否为合法模块标识 */
function isModuleId(value: unknown): value is ModuleId {
  return (
    value === 'note-reading' ||
    value === 'interval-id' ||
    value === 'chord-id' ||
    value === 'scale-id'
  )
}

/** 是否为合法难度等级 */
function isDifficulty(value: unknown): value is Difficulty {
  return value === 'basic' || value === 'intermediate' || value === 'advanced'
}

/** 将未知值转为非负数字，非法时回退 */
function toCount(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback
}

/** 规范化设置：缺失或类型错误时回退默认值 */
function normalizeSettings(raw: unknown): Settings {
  const source = isRecord(raw) ? raw : {}
  const displayMode =
    source.displayMode === 'letter' ||
    source.displayMode === 'solfege' ||
    source.displayMode === 'both'
      ? source.displayMode
      : DEFAULT_SETTINGS.displayMode
  const soundEnabled =
    typeof source.soundEnabled === 'boolean'
      ? source.soundEnabled
      : DEFAULT_SETTINGS.soundEnabled
  const dailyGoal =
    typeof source.dailyGoal === 'number' && Number.isFinite(source.dailyGoal)
      ? Math.max(1, Math.round(source.dailyGoal))
      : DEFAULT_SETTINGS.dailyGoal
  const intervalPlayback =
    source.intervalPlayback === 'sequential' || source.intervalPlayback === 'together'
      ? source.intervalPlayback
      : DEFAULT_SETTINGS.intervalPlayback
  const autoPlayReferenceTone =
    typeof source.autoPlayReferenceTone === 'boolean'
      ? source.autoPlayReferenceTone
      : DEFAULT_SETTINGS.autoPlayReferenceTone
  return { displayMode, soundEnabled, dailyGoal, intervalPlayback, autoPlayReferenceTone }
}

/** 校验错题条目基本结构 */
function isMistakeItem(value: unknown): value is MistakeItem {
  if (!isRecord(value)) return false
  return (
    typeof value.questionKey === 'string' &&
    isModuleId(value.moduleId) &&
    isDifficulty(value.difficulty) &&
    isRecord(value.question) &&
    typeof value.wrongCount === 'number' &&
    typeof value.firstWrongAt === 'number' &&
    typeof value.lastWrongAt === 'number'
  )
}

/** 校验答题记录基本结构 */
function isAnswerRecord(value: unknown): value is AnswerRecord {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    isModuleId(value.moduleId) &&
    isDifficulty(value.difficulty) &&
    typeof value.questionKey === 'string' &&
    typeof value.answer === 'string' &&
    typeof value.correct === 'boolean' &&
    typeof value.answeredAt === 'number' &&
    typeof value.responseMs === 'number' &&
    (value.source === 'practice' || value.source === 'mistake-review')
  )
}

/** 规范化单模块累计统计 */
function normalizeModuleTotals(raw: unknown): ModuleTotals {
  if (!isRecord(raw)) return { answered: 0, correct: 0 }
  return { answered: toCount(raw.answered), correct: toCount(raw.correct) }
}

/** 规范化按日累计统计 */
function normalizeDaily(raw: unknown): Record<string, DailyTotals> {
  if (!isRecord(raw)) return {}
  const daily: Record<string, DailyTotals> = {}
  for (const [dateKey, value] of Object.entries(raw)) {
    if (!isRecord(value)) continue
    daily[dateKey] = { answered: toCount(value.answered), correct: toCount(value.correct) }
  }
  return daily
}

/** 根据保留的答题历史重建累计统计（用于修复旧版可能膨胀的统计） */
function countHistoryTotals(history: AnswerRecord[]): PracticeState['totals'] {
  const totals: PracticeState['totals'] = {
    answered: 0,
    correct: 0,
    byModule: {
      'note-reading': { answered: 0, correct: 0 },
      'interval-id': { answered: 0, correct: 0 },
      'chord-id': { answered: 0, correct: 0 },
      'scale-id': { answered: 0, correct: 0 },
    },
    daily: {},
  }
  for (const record of history) {
    const add = record.correct ? 1 : 0
    totals.answered += 1
    totals.correct += add
    const moduleTotals = totals.byModule[record.moduleId]
    moduleTotals.answered += 1
    moduleTotals.correct += add
    const dateKey = formatDateKey(new Date(record.answeredAt))
    const day = totals.daily[dateKey] ?? { answered: 0, correct: 0 }
    day.answered += 1
    day.correct += add
    totals.daily[dateKey] = day
  }
  return totals
}

/**
 * 规范化从存储读出的未知数据：
 * 明显不合法（非对象、schemaVersion 不匹配）时返回初始状态，
 * 其余字段缺失或类型错误时按默认值补全。
 * 旧版 schemaVersion 1/2 的统计可能因历史截断或和弦记录丢失在同步合并时膨胀，
 * 这里按保留的历史记录重建统计并升级到 schemaVersion 3。
 */
export function normalizeState(raw: unknown, now?: number): PracticeState {
  if (
    !isRecord(raw) ||
    (raw.schemaVersion !== 1 && raw.schemaVersion !== 2 && raw.schemaVersion !== 3)
  ) {
    return createInitialState(now)
  }

  const rawTotals = isRecord(raw.totals) ? raw.totals : {}
  const rawByModule = isRecord(rawTotals.byModule) ? rawTotals.byModule : {}

  const mistakes = Array.isArray(raw.mistakes) ? raw.mistakes.filter(isMistakeItem) : []
  const history = Array.isArray(raw.history)
    ? raw.history.filter(isAnswerRecord).slice(-HISTORY_LIMIT)
    : []
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? raw.updatedAt
      : now ?? Date.now()
  const settings = normalizeSettings(raw.settings)

  if (raw.schemaVersion !== 3) {
    return {
      schemaVersion: 3,
      updatedAt,
      settings,
      mistakes,
      history,
      totals: countHistoryTotals(history),
    }
  }

  return {
    schemaVersion: 3,
    updatedAt,
    settings,
    mistakes,
    history,
    totals: {
      answered: toCount(rawTotals.answered),
      correct: toCount(rawTotals.correct),
      byModule: {
        'note-reading': normalizeModuleTotals(rawByModule['note-reading']),
        'interval-id': normalizeModuleTotals(rawByModule['interval-id']),
        'chord-id': normalizeModuleTotals(rawByModule['chord-id']),
        'scale-id': normalizeModuleTotals(rawByModule['scale-id']),
      },
      daily: normalizeDaily(rawTotals.daily),
    },
  }
}
