// 本地与云端练习状态的合并逻辑：纯函数、幂等，供首次登录与多端同步使用
import type {
  AnswerRecord,
  DailyTotals,
  MistakeItem,
  ModuleId,
  ModuleTotals,
  PracticeState,
  Settings,
} from '../core/types'
import { DEFAULT_SETTINGS } from './repository'
import { HISTORY_LIMIT, formatDateKey } from './progress'

/** 计数对：答题数与正确数 */
interface CountPair {
  answered: number
  correct: number
}

/** 按模块与日期拆分的记录计数 */
interface RecordCounts {
  total: CountPair
  byModule: Record<ModuleId, CountPair>
  daily: Record<string, CountPair>
}

/** 判断两份设置是否完全一致 */
function isSameSettings(a: Settings, b: Settings): boolean {
  return (
    a.displayMode === b.displayMode &&
    a.soundEnabled === b.soundEnabled &&
    a.dailyGoal === b.dailyGoal &&
    a.intervalPlayback === b.intervalPlayback
  )
}

/** 是否已经产生过练习数据 */
function hasActivity(state: PracticeState): boolean {
  return state.totals.answered > 0 || state.history.length > 0 || state.mistakes.length > 0
}

/** 是否为从未使用过的全新状态（无练习记录且设置为默认值） */
function isUntouched(state: PracticeState): boolean {
  return !hasActivity(state) && isSameSettings(state.settings, DEFAULT_SETTINGS)
}

/**
 * 合并设置：
 * 一侧是全新状态时优先采用另一侧的设置，避免新设备登录后用默认值覆盖云端偏好；
 * 两侧都有使用时按 updatedAt 较新的一侧为准（时间相同取本地）。
 */
function mergeSettings(local: PracticeState, remote: PracticeState): Settings {
  const localUntouched = isUntouched(local)
  const remoteUntouched = isUntouched(remote)
  if (localUntouched && !remoteUntouched) return { ...remote.settings }
  if (remoteUntouched && !localUntouched) return { ...local.settings }
  return local.updatedAt >= remote.updatedAt ? { ...local.settings } : { ...remote.settings }
}

/** 合并答题历史：按 id 去重，按作答时间升序，保留最近 HISTORY_LIMIT 条 */
function mergeHistory(local: AnswerRecord[], remote: AnswerRecord[]): AnswerRecord[] {
  const map = new Map<string, AnswerRecord>()
  for (const record of local) map.set(record.id, record)
  for (const record of remote) {
    if (!map.has(record.id)) map.set(record.id, record)
  }
  return Array.from(map.values())
    .sort((a, b) => a.answeredAt - b.answeredAt || a.id.localeCompare(b.id))
    .slice(-HISTORY_LIMIT)
}

/**
 * 合并错题本：
 * 同一道题取最近一次错误时间较新的记录，错误次数取较大值（保证重复合并幂等），
 * 首次错误时间取较早值。
 * 若合并后的历史中存在更晚的「错题重练答对」记录，则视为已掌握并移除，
 * 避免另一端把已经消除的错题重新合并回来。
 */
function mergeMistakes(
  local: MistakeItem[],
  remote: MistakeItem[],
  history: AnswerRecord[],
): MistakeItem[] {
  const map = new Map<string, MistakeItem>()
  for (const item of local) map.set(item.questionKey, item)
  for (const item of remote) {
    const existing = map.get(item.questionKey)
    if (!existing) {
      map.set(item.questionKey, item)
      continue
    }
    const latest = item.lastWrongAt > existing.lastWrongAt ? item : existing
    map.set(item.questionKey, {
      ...latest,
      wrongCount: Math.max(existing.wrongCount, item.wrongCount),
      firstWrongAt: Math.min(existing.firstWrongAt, item.firstWrongAt),
      lastWrongAt: Math.max(existing.lastWrongAt, item.lastWrongAt),
    })
  }

  const resolvedAt = new Map<string, number>()
  for (const record of history) {
    if (record.source === 'mistake-review' && record.correct) {
      const prev = resolvedAt.get(record.questionKey) ?? 0
      if (record.answeredAt > prev) resolvedAt.set(record.questionKey, record.answeredAt)
    }
  }

  return Array.from(map.values()).filter((item) => {
    const resolved = resolvedAt.get(item.questionKey)
    return resolved === undefined || resolved <= item.lastWrongAt
  })
}

/** 统计一组答题记录的答题数/正确数（按总计、模块与本地日期） */
function countRecords(records: AnswerRecord[]): RecordCounts {
  const counts: RecordCounts = {
    total: { answered: 0, correct: 0 },
    byModule: {
      'note-reading': { answered: 0, correct: 0 },
      'interval-id': { answered: 0, correct: 0 },
      'chord-id': { answered: 0, correct: 0 },
    },
    daily: {},
  }
  for (const record of records) {
    const add = record.correct ? 1 : 0
    counts.total.answered += 1
    counts.total.correct += add

    const moduleCount = counts.byModule[record.moduleId]
    moduleCount.answered += 1
    moduleCount.correct += add

    const dateKey = formatDateKey(new Date(record.answeredAt))
    const dayCount = counts.daily[dateKey] ?? { answered: 0, correct: 0 }
    dayCount.answered += 1
    dayCount.correct += add
    counts.daily[dateKey] = dayCount
  }
  return counts
}

/** 逐项取较大的计数对 */
function maxPair(a: CountPair, b: CountPair): CountPair {
  return {
    answered: Math.max(a.answered, b.answered),
    correct: Math.max(a.correct, b.correct),
  }
}

/**
 * 合并累计统计：
 * 本地累计 + 仅云端有的历史记录数，与云端累计 + 仅本地有的历史记录数取较大值。
 * 这样既能把两端新增的答题计入，又能在重复合并同一份数据时保持幂等。
 */
function mergeTotals(
  local: PracticeState,
  remote: PracticeState,
  localOnly: AnswerRecord[],
  remoteOnly: AnswerRecord[],
): PracticeState['totals'] {
  const localExtra = countRecords(localOnly)
  const remoteExtra = countRecords(remoteOnly)

  const mergeBucket = (
    localValue: CountPair | undefined,
    remoteValue: CountPair | undefined,
    localExtraValue: CountPair | undefined,
    remoteExtraValue: CountPair | undefined,
  ): CountPair => {
    const l = localValue ?? { answered: 0, correct: 0 }
    const r = remoteValue ?? { answered: 0, correct: 0 }
    const le = localExtraValue ?? { answered: 0, correct: 0 }
    const re = remoteExtraValue ?? { answered: 0, correct: 0 }
    return maxPair(
      { answered: l.answered + re.answered, correct: l.correct + re.correct },
      { answered: r.answered + le.answered, correct: r.correct + le.correct },
    )
  }

  const mergeModule = (moduleId: ModuleId): ModuleTotals =>
    mergeBucket(
      local.totals.byModule[moduleId],
      remote.totals.byModule[moduleId],
      localExtra.byModule[moduleId],
      remoteExtra.byModule[moduleId],
    )

  const dateKeys = new Set<string>([
    ...Object.keys(local.totals.daily),
    ...Object.keys(remote.totals.daily),
    ...Object.keys(localExtra.daily),
    ...Object.keys(remoteExtra.daily),
  ])
  const daily: Record<string, DailyTotals> = {}
  for (const dateKey of dateKeys) {
    daily[dateKey] = mergeBucket(
      local.totals.daily[dateKey],
      remote.totals.daily[dateKey],
      localExtra.daily[dateKey],
      remoteExtra.daily[dateKey],
    )
  }

  return {
    ...mergeBucket(
      { answered: local.totals.answered, correct: local.totals.correct },
      { answered: remote.totals.answered, correct: remote.totals.correct },
      localExtra.total,
      remoteExtra.total,
    ),
    byModule: {
      'note-reading': mergeModule('note-reading'),
      'interval-id': mergeModule('interval-id'),
      'chord-id': mergeModule('chord-id'),
    },
    daily,
  }
}

/**
 * 合并本地与云端练习状态，返回全新的合并结果（不修改入参）。
 * 合并结果对同一份数据重复合并保持稳定（幂等）。
 */
export function mergeStates(local: PracticeState, remote: PracticeState): PracticeState {
  const localIds = new Set(local.history.map((record) => record.id))
  const remoteIds = new Set(remote.history.map((record) => record.id))
  const localOnly = local.history.filter((record) => !remoteIds.has(record.id))
  const remoteOnly = remote.history.filter((record) => !localIds.has(record.id))

  const history = mergeHistory(local.history, remote.history)

  return {
    schemaVersion: 1,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    settings: mergeSettings(local, remote),
    mistakes: mergeMistakes(local.mistakes, remote.mistakes, history),
    history,
    totals: mergeTotals(local, remote, localOnly, remoteOnly),
  }
}
