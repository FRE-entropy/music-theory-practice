// 自定义难度配置：按模块细选题型、谱号、音域、变音与转位（纯逻辑，不依赖 DOM/React）
import type {
  ChordInversion,
  ChordQualityId,
  Clef,
  Difficulty,
  IntervalId,
  ModuleId,
  ScaleId,
} from './types'
import { CHORDS, CHORD_QUALITIES } from './chords'
import { INTERVAL_IDS, INTERVALS, INTERVAL_POOLS } from './intervals'
import { SCALE_IDS, SCALES, SCALE_POOLS } from './scales'

/** 题型：五线谱 / 钢琴键盘 */
export type QuestionMode = 'staff' | 'keyboard'

/** 音符认读音域：基础（五线内） / 扩展（加线） */
export type NoteRange = 'basic' | 'extended'

/** 音符认读自定义配置 */
export interface NoteCustomConfig {
  module: 'note-reading'
  clefs: Clef[]
  range: NoteRange
  includeAccidentals: boolean
}

/** 音程识别自定义配置 */
export interface IntervalCustomConfig {
  module: 'interval-id'
  intervals: IntervalId[]
  modes: QuestionMode[]
  clefs: Clef[]
  includeAccidentals: boolean
}

/** 和弦识别自定义配置 */
export interface ChordCustomConfig {
  module: 'chord-id'
  qualities: ChordQualityId[]
  inversions: ChordInversion[]
  modes: QuestionMode[]
  clefs: Clef[]
  includeAccidentals: boolean
}

/** 音阶与调式识别自定义配置 */
export interface ScaleCustomConfig {
  module: 'scale-id'
  scales: ScaleId[]
  clefs: Clef[]
  includeAccidentals: boolean
}

/** 自定义配置联合类型 */
export type CustomConfig =
  | NoteCustomConfig
  | IntervalCustomConfig
  | ChordCustomConfig
  | ScaleCustomConfig

/** 合法谱号列表 */
export const CLEF_VALUES: readonly Clef[] = ['treble', 'bass']

/** 合法题型列表 */
export const MODE_VALUES: readonly QuestionMode[] = ['staff', 'keyboard']

/** 合法转位列表 */
export const INVERSION_VALUES: readonly ChordInversion[] = [0, 1, 2, 3]

/** 各模块的默认自定义配置（每次返回独立对象） */
export function getDefaultCustomConfig(moduleId: ModuleId): CustomConfig {
  if (moduleId === 'note-reading') {
    return {
      module: 'note-reading',
      clefs: ['treble', 'bass'],
      range: 'basic',
      includeAccidentals: false,
    }
  }
  if (moduleId === 'interval-id') {
    return {
      module: 'interval-id',
      intervals: [...INTERVAL_POOLS.basic],
      modes: ['staff', 'keyboard'],
      clefs: ['treble', 'bass'],
      includeAccidentals: false,
    }
  }
  if (moduleId === 'scale-id') {
    return {
      module: 'scale-id',
      scales: [...SCALE_POOLS.basic],
      clefs: ['treble', 'bass'],
      includeAccidentals: false,
    }
  }
  return {
    module: 'chord-id',
    qualities: ['major', 'minor'],
    inversions: [0],
    modes: ['staff', 'keyboard'],
    clefs: ['treble', 'bass'],
    includeAccidentals: false,
  }
}

/** 是否为普通对象 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 从未知数组中筛出合法且去重的值 */
function uniqueValid<T>(raw: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<T>()
  const result: T[] = []
  for (const item of raw) {
    if (!allowed.includes(item as T)) continue
    const value = item as T
    if (seen.has(value)) continue
    seen.add(value)
    result.push(value)
  }
  return result
}

/** 将未知数据规范化为自定义配置；模块不合法时返回 null */
export function normalizeCustomConfig(raw: unknown): CustomConfig | null {
  if (!isRecord(raw)) return null
  if (raw.module === 'note-reading') {
    return {
      module: 'note-reading',
      clefs: uniqueValid(raw.clefs, CLEF_VALUES),
      range: raw.range === 'extended' ? 'extended' : 'basic',
      includeAccidentals: raw.includeAccidentals === true,
    }
  }
  if (raw.module === 'interval-id') {
    return {
      module: 'interval-id',
      intervals: uniqueValid(raw.intervals, INTERVAL_IDS),
      modes: uniqueValid(raw.modes, MODE_VALUES),
      clefs: uniqueValid(raw.clefs, CLEF_VALUES),
      includeAccidentals: raw.includeAccidentals === true,
    }
  }
  if (raw.module === 'chord-id') {
    return {
      module: 'chord-id',
      qualities: uniqueValid(raw.qualities, CHORD_QUALITIES),
      inversions: uniqueValid(raw.inversions, INVERSION_VALUES),
      modes: uniqueValid(raw.modes, MODE_VALUES),
      clefs: uniqueValid(raw.clefs, CLEF_VALUES),
      includeAccidentals: raw.includeAccidentals === true,
    }
  }
  if (raw.module === 'scale-id') {
    return {
      module: 'scale-id',
      scales: uniqueValid(raw.scales, SCALE_IDS),
      clefs: uniqueValid(raw.clefs, CLEF_VALUES),
      includeAccidentals: raw.includeAccidentals === true,
    }
  }
  return null
}

/** 听音模式下音程是否有至少两种可区分的听感（增四/减五算同一类） */
function hasEnoughEarIntervalTypes(intervals: readonly IntervalId[]): boolean {
  const categories = new Set(intervals.map((id) => (id === 'A4' || id === 'd5' ? 'tritone' : id)))
  return categories.size >= 2
}

/** 校验自定义配置，返回错误提示；合法时返回 null */
export function getCustomConfigError(config: CustomConfig, earMode = false): string | null {
  if (config.module === 'note-reading') {
    if (config.clefs.length === 0) return '请至少选择一个谱号'
    return null
  }
  if (config.module === 'interval-id') {
    if (config.intervals.length < 2) return '请至少选择两种音程'
    if (earMode && !hasEnoughEarIntervalTypes(config.intervals)) {
      return '听音模式下增四度与减五度听感相同，请再选择一种其他音程'
    }
    if (config.modes.length === 0) return '请至少选择一种题型'
    if (config.modes.includes('staff') && config.clefs.length === 0) {
      return '选择五线谱题型时请至少选择一个谱号'
    }
    return null
  }
  if (config.module === 'scale-id') {
    if (config.scales.length < 2) return '请至少选择两种音阶或调式'
    if (config.clefs.length === 0) return '请至少选择一个谱号'
    return null
  }
  if (config.qualities.length < 2) return '请至少选择两种和弦类型'
  if (config.inversions.length === 0) return '请至少选择一种转位'
  if (config.modes.length === 0) return '请至少选择一种题型'
  if (config.modes.includes('staff') && config.clefs.length === 0) {
    return '选择五线谱题型时请至少选择一个谱号'
  }
  const hasValidCombination = config.qualities.some((quality) =>
    config.inversions.some((inversion) => inversion < (CHORDS[quality].isSeventh ? 4 : 3)),
  )
  if (!hasValidCombination) {
    return '所选和弦与转位没有有效组合（第三转位仅适用于七和弦）'
  }
  return null
}

/** 从 URL 参数解析自定义配置；缺失或非法时回退到模块默认配置 */
export function parseCustomConfigParam(
  moduleId: ModuleId,
  raw: string | null,
  earMode = false,
): CustomConfig {
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw)
      const config = normalizeCustomConfig(parsed)
      if (config && config.module === moduleId && getCustomConfigError(config, earMode) === null) {
        return config
      }
    } catch {
      // JSON 解析失败时回退默认配置
    }
  }
  return getDefaultCustomConfig(moduleId)
}

/**
 * 自定义题目的基础难度标记：
 * 题目本身仍属于 basic/intermediate/advanced 之一，用于错题去重与统计；
 * 是否包含进阶内容决定映射到哪一档。
 */
export function getCustomQuestionDifficulty(config: CustomConfig): Difficulty {
  if (config.module === 'note-reading') {
    if (config.includeAccidentals) return 'advanced'
    return config.range === 'extended' ? 'intermediate' : 'basic'
  }
  if (config.module === 'interval-id') {
    if (config.includeAccidentals || config.intervals.some((id) => id === 'A4' || id === 'd5')) {
      return 'advanced'
    }
    if (config.intervals.some((id) => id === 'm6' || id === 'M6' || id === 'm7' || id === 'M7')) {
      return 'intermediate'
    }
    return 'basic'
  }
  if (config.module === 'scale-id') {
    if (config.includeAccidentals) return 'advanced'
    if (config.scales.every((id) => SCALE_POOLS.basic.includes(id))) return 'basic'
    if (config.scales.every((id) => SCALE_POOLS.intermediate.includes(id))) return 'intermediate'
    return 'advanced'
  }
  if (
    config.includeAccidentals ||
    config.qualities.some((quality) => CHORDS[quality].isSeventh) ||
    config.inversions.includes(3)
  ) {
    return 'advanced'
  }
  if (
    config.qualities.some((quality) => quality === 'diminished' || quality === 'augmented') ||
    config.inversions.some((inversion) => inversion > 0)
  ) {
    return 'intermediate'
  }
  return 'basic'
}

/** 自定义配置的一句话摘要（用于页面展示） */
export function describeCustomConfig(config: CustomConfig): string {
  if (config.module === 'note-reading') {
    const clefs = config.clefs.map((clef) => (clef === 'treble' ? '高音谱号' : '低音谱号')).join('、')
    const range = config.range === 'basic' ? '基础音域' : '扩展音域'
    const accidental = config.includeAccidentals ? '含变化音' : '自然音'
    return `${clefs || '未选谱号'} · ${range} · ${accidental}`
  }
  if (config.module === 'interval-id') {
    const modes = config.modes.map((mode) => (mode === 'staff' ? '五线谱' : '键盘')).join('、')
    const intervals = config.intervals.map((id) => INTERVALS[id].name).join('、')
    return `${modes || '未选题型'} · ${intervals || '未选音程'}`
  }
  if (config.module === 'scale-id') {
    const clefs = config.clefs.map((clef) => (clef === 'treble' ? '高音谱号' : '低音谱号')).join('、')
    const scales = config.scales.map((id) => SCALES[id].name).join('、')
    const accidental = config.includeAccidentals ? '含变化音主音' : '自然音主音'
    return `${clefs || '未选谱号'} · ${accidental} · ${scales || '未选音阶'}`
  }
  const modes = config.modes.map((mode) => (mode === 'staff' ? '五线谱' : '键盘')).join('、')
  const qualities = config.qualities.map((id) => CHORDS[id].name).join('、')
  return `${modes || '未选题型'} · ${qualities || '未选和弦'}`
}
