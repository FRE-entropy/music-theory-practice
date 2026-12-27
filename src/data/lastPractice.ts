// 上次练习配置：记录模块、难度/自定义配置与听音模式，供统计页「再练一组」沿用
import type { Difficulty, ModuleId } from '../core/types'
import {
  getCustomConfigError,
  normalizeCustomConfig,
  type CustomConfig,
} from '../core/custom'

/** 本地存储键 */
const STORAGE_KEY = 'mtp:last-practice'

/** 合法的模块标识 */
const MODULE_IDS: readonly ModuleId[] = [
  'note-reading',
  'interval-id',
  'chord-id',
  'scale-id',
]

/** 合法的难度标识（custom 表示自定义配置） */
const DIFFICULTY_VALUES: readonly (Difficulty | 'custom')[] = [
  'basic',
  'intermediate',
  'advanced',
  'custom',
]

/** 没有历史配置时的默认练习路径 */
export const DEFAULT_PRACTICE_PATH = '/practice?module=note-reading&difficulty=basic'

/** 上次练习配置 */
export interface LastPracticeConfig {
  moduleId: ModuleId
  difficulty: Difficulty | 'custom'
  earMode: boolean
  customConfig?: CustomConfig
}

/** 判断是否为合法模块标识 */
function isModuleId(value: unknown): value is ModuleId {
  return typeof value === 'string' && MODULE_IDS.includes(value as ModuleId)
}

/** 判断是否为合法难度标识 */
function isDifficulty(value: unknown): value is Difficulty | 'custom' {
  return typeof value === 'string' && DIFFICULTY_VALUES.includes(value as Difficulty | 'custom')
}

/** 保存上次练习配置；存储不可用时静默忽略 */
export function saveLastPracticeConfig(config: LastPracticeConfig): void {
  try {
    if (config.difficulty === 'custom' && !config.customConfig) return
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(config))
  } catch {
    // 存储不可用时忽略
  }
}

/** 读取并校验上次练习配置；损坏或非法时返回 null */
export function loadLastPracticeConfig(): LastPracticeConfig | null {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
    const record = parsed as Record<string, unknown>
    const moduleId = record.moduleId
    const difficulty = record.difficulty
    if (!isModuleId(moduleId)) return null
    if (!isDifficulty(difficulty)) return null
    const earMode = record.earMode === true

    if (difficulty === 'custom') {
      const customConfig = normalizeCustomConfig(record.customConfig)
      if (!customConfig || customConfig.module !== moduleId) return null
      if (getCustomConfigError(customConfig, earMode) !== null) return null
      return { moduleId, difficulty: 'custom', earMode, customConfig }
    }

    return { moduleId, difficulty, earMode }
  } catch {
    return null
  }
}

/** 生成沿用上次练习配置的练习页路径；无有效记录时回退默认路径 */
export function getLastPracticePath(): string {
  const config = loadLastPracticeConfig()
  if (!config) return DEFAULT_PRACTICE_PATH

  const params = new URLSearchParams()
  params.set('module', config.moduleId)
  params.set('difficulty', config.difficulty)
  if (config.earMode) params.set('mode', 'ear')
  if (config.difficulty === 'custom' && config.customConfig) {
    params.set('types', JSON.stringify(config.customConfig))
  }
  return `/practice?${params.toString()}`
}
