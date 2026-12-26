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
    a.intervalPlayback === b.intervalPlayback &&
    a.autoPlayReferenceTone === b.autoPlayReferenceTone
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
      'scale-id': { answered: 0, correct: 0 },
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

/** 取两个计数对中较大的一组（先比较答题数，再比较正确数） */
function pickLargerPair(a: CountPair, b: CountPair): CountPair {
  if (a.answered !== b.answered) return a.answered > b.answered ? a : b
  return a.correct >= b.correct ? a : b
}

/** 历史记录中最早的作答时间；历史为空时返回 -Infinity，表示全部记录都视为新增 */
function historyAnchor(history: AnswerRecord[]): number {
  let anchor = Number.POSITIVE_INFINITY
  for (const record of history) {
    if (record.answeredAt < anchor) anchor = record.answeredAt
  }
  return Number.isFinite(anchor) ? anchor : Number.NEGATIVE_INFINITY
}

/**
 * 合并累计统计：
 * 在各自累计值的基础上，加上另一端历史中“确实未被自己计入”的记录。
 * 由于历史只保留最近 1000 条，另一端的旧记录可能已被自己计入但被历史截断丢弃，
 * 因此只统计不早于自己历史窗口起点的记录，避免重复累加导致统计成倍膨胀。
 */
function mergeTotals(
  local: PracticeState,
  remote: PracticeState,
  remoteExtraForLocal: AnswerRecord[],
  localExtraForRemote: AnswerRecord[],
): PracticeState['totals'] {
  const remoteExtra = countRecords(remoteExtraForLocal)
  const localExtra = countRecords(localExtraForRemote)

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
    return pickLargerPair(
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
      'scale-id': mergeModule('scale-id'),
    },
    daily,
  }
}

/**
 * 合并本地与云端练习状态，返回全新的合并结果（不修改入参）。
 * 合并结果对同一份数据重复合并保持稳定（幂等），且不会因历史截断重复累计统计。
 */
export function mergeStates(local: PracticeState, remote: PracticeState): PracticeState {
  const localIds = new Set(local.history.map((record) => record.id))
  const remoteIds = new Set(remote.history.map((record) => record.id))
  const localOnly = local.history.filter((record) => !remoteIds.has(record.id))
  const remoteOnly = remote.history.filter((record) => !localIds.has(record.id))

  // 只把不早于对端历史窗口起点的记录视为对端尚未计入的新增记录
  const anchorLocal = historyAnchor(local.history)
  const anchorRemote = historyAnchor(remote.history)
  const remoteExtraForLocal = remoteOnly.filter((record) => record.answeredAt >= anchorLocal)
  const localExtraForRemote = localOnly.filter((record) => record.answeredAt >= anchorRemote)

  const history = mergeHistory(local.history, remote.history)

  return {
    schemaVersion: 3,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    settings: mergeSettings(local, remote),
    mistakes: mergeMistakes(local.mistakes, remote.mistakes, history),
    history,
    totals: mergeTotals(local, remote, remoteExtraForLocal, localExtraForRemote),
  }
}
