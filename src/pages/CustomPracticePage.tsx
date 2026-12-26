// 自定义练习配置页：按模块勾选题型、谱号、音域、变音、音程、和弦与转位
import { useEffect, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { ChordInversion, ChordQualityId, Clef, IntervalId, ModuleId, ScaleId } from '../core/types'
import { CHORDS, CHORD_QUALITIES } from '../core/chords'
import { INTERVALS, INTERVAL_IDS, INTERVAL_POOLS } from '../core/intervals'
import { SCALES, SCALE_IDS, SCALE_POOLS } from '../core/scales'
import {
  CLEF_VALUES,
  MODE_VALUES,
  describeCustomConfig,
  getCustomConfigError,
  getDefaultCustomConfig,
  normalizeCustomConfig,
  type CustomConfig,
  type NoteRange,
  type QuestionMode,
} from '../core/custom'
import './CustomPracticePage.css'

/** 模块名称 */
const MODULE_NAMES: Record<ModuleId, string> = {
  'note-reading': '音符认读',
  'interval-id': '音程识别',
  'chord-id': '和弦识别',
  'scale-id': '音阶与调式',
}

/** 谱号名称 */
const CLEF_LABELS: Record<Clef, string> = {
  treble: '高音谱号',
  bass: '低音谱号',
}

/** 题型名称 */
const MODE_LABELS: Record<QuestionMode, string> = {
  staff: '五线谱',
  keyboard: '钢琴键盘',
}

/** 转位名称 */
const INVERSION_LABELS: Record<ChordInversion, string> = {
  0: '原位',
  1: '第一转位',
  2: '第二转位',
  3: '第三转位',
}

/** 本地存储键前缀 */
const STORAGE_PREFIX = 'mtp:custom-config:'

/** 解析模块参数 */
function parseModuleParam(value: string | null): ModuleId {
  if (value === 'interval-id' || value === 'chord-id' || value === 'scale-id') return value
  return 'note-reading'
}

/** 读取上次保存的自定义配置；损坏或模块不匹配时回退默认配置 */
function loadCustomConfig(moduleId: ModuleId): CustomConfig {
  try {
    const raw = globalThis.localStorage?.getItem(`${STORAGE_PREFIX}${moduleId}`)
    if (raw) {
      const config = normalizeCustomConfig(JSON.parse(raw) as unknown)
      if (config && config.module === moduleId) return config
    }
  } catch {
    // 存储不可用或 JSON 损坏时使用默认配置
  }
  return getDefaultCustomConfig(moduleId)
}

/** 保存自定义配置，便于下次进入时沿用 */
function saveCustomConfig(config: CustomConfig): void {
  try {
    globalThis.localStorage?.setItem(`${STORAGE_PREFIX}${config.module}`, JSON.stringify(config))
  } catch {
    // 存储不可用时忽略，仅本次生效
  }
}

/** 在数组中切换某个值 */
function toggleValue<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

/** 可多选的胶囊按钮 */
function ChipButton({
  active,
  children,
  onClick,
}: {
  active: boolean
  children: ReactNode
  onClick: () => void
}): ReactElement {
  return (
    <button
      type="button"
      className={`custom-chip${active ? ' is-active' : ''}`}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/** 配置分组 */
function FieldGroup({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: ReactNode
}): ReactElement {
  return (
    <div className="custom-field">
      <div className="custom-field__head">
        <h2>{title}</h2>
        {hint && <p className="muted">{hint}</p>}
      </div>
      <div className="custom-field__options">{children}</div>
    </div>
  )
}

export default function CustomPracticePage(): ReactElement {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const moduleId = parseModuleParam(searchParams.get('module'))
  const earMode = searchParams.get('mode') === 'ear'
  const [config, setConfig] = useState<CustomConfig>(() => loadCustomConfig(moduleId))

  // 模块切换时加载对应配置
  useEffect(() => {
    setConfig(loadCustomConfig(moduleId))
  }, [moduleId])

  const updateConfig = (next: CustomConfig) => {
    setConfig(next)
    saveCustomConfig(next)
  }

  const error = getCustomConfigError(config, earMode)
  const summary = describeCustomConfig(config)

  const handleBack = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }

  const handleReset = () => {
    updateConfig(getDefaultCustomConfig(moduleId))
  }

  const handleStart = () => {
    if (error) return
    const types = encodeURIComponent(JSON.stringify(config))
    navigate(
      `/practice?module=${moduleId}&difficulty=custom&types=${types}${earMode ? '&mode=ear' : ''}`,
    )
  }

  return (
    <div className="page custom-page">
      <header className="custom-head">
        <button type="button" className="custom-back" onClick={handleBack}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6 9 12l6 6" />
          </svg>
          <span>返回</span>
        </button>
        <div className="custom-head__titles">
          <h1>{MODULE_NAMES[moduleId]} · 自定义</h1>
          <p className="muted">
            {earMode ? '听音模式 · 自选题型，每轮 10 题' : '看谱模式 · 自选题型，每轮 10 题'}
          </p>
        </div>
      </header>

      <section className="card custom-summary" aria-label="当前配置摘要">
        <div className="custom-summary__text">
          <span className="custom-summary__label muted">当前配置</span>
          <p className="custom-summary__value">{summary}</p>
        </div>
        <button type="button" className="btn btn-ghost custom-summary__reset" onClick={handleReset}>
          恢复默认
        </button>
      </section>

      <section className="card custom-card" aria-label="自定义题型配置">
        {config.module === 'note-reading' && (
          <>
            <FieldGroup title="谱号" hint="可同时选择高音与低音谱号">
              {CLEF_VALUES.map((clef) => (
                <ChipButton
                  key={clef}
                  active={config.clefs.includes(clef)}
                  onClick={() => updateConfig({ ...config, clefs: toggleValue(config.clefs, clef) })}
                >
                  {CLEF_LABELS[clef]}
                </ChipButton>
              ))}
            </FieldGroup>

            <FieldGroup title="音域" hint="基础为五线内，扩展会加入上下加线音">
              {(['basic', 'extended'] as NoteRange[]).map((range) => (
                <ChipButton
                  key={range}
                  active={config.range === range}
                  onClick={() => updateConfig({ ...config, range })}
                >
                  {range === 'basic' ? '基础（五线内）' : '扩展（加线）'}
                </ChipButton>
              ))}
            </FieldGroup>

            <FieldGroup title="变音" hint="开启后会出现升号、降号音">
              <ChipButton
                active={config.includeAccidentals}
                onClick={() =>
                  updateConfig({ ...config, includeAccidentals: !config.includeAccidentals })
                }
              >
                包含变化音（♯ / ♭）
              </ChipButton>
            </FieldGroup>
          </>
        )}

        {config.module === 'interval-id' && (
          <>
            <FieldGroup title="音程类型" hint="至少选择两种，选项只包含所选音程">
              {INTERVAL_IDS.map((id) => (
                <ChipButton
                  key={id}
                  active={config.intervals.includes(id)}
                  onClick={() =>
                    updateConfig({
                      ...config,
                      intervals: toggleValue(config.intervals, id as IntervalId),
                    })
                  }
                >
                  {INTERVALS[id].name}
                </ChipButton>
              ))}
            </FieldGroup>
            <div className="custom-quick-actions">
              <button
                type="button"
                className="btn btn-ghost custom-quick-btn"
                onClick={() => updateConfig({ ...config, intervals: [...INTERVAL_IDS] })}
              >
                全选音程
              </button>
              <button
                type="button"
                className="btn btn-ghost custom-quick-btn"
                onClick={() => updateConfig({ ...config, intervals: [...INTERVAL_POOLS.basic] })}
              >
                仅基础音程
              </button>
            </div>

            <FieldGroup title="题型" hint="可同时选择五线谱与钢琴键盘">
              {MODE_VALUES.map((mode) => (
                <ChipButton
                  key={mode}
                  active={config.modes.includes(mode)}
                  onClick={() => updateConfig({ ...config, modes: toggleValue(config.modes, mode) })}
                >
                  {MODE_LABELS[mode]}
                </ChipButton>
              ))}
            </FieldGroup>

            {config.modes.includes('staff') && (
              <FieldGroup title="谱号" hint="仅五线谱题型使用">
                {CLEF_VALUES.map((clef) => (
                  <ChipButton
                    key={clef}
                    active={config.clefs.includes(clef)}
                    onClick={() => updateConfig({ ...config, clefs: toggleValue(config.clefs, clef) })}
                  >
                    {CLEF_LABELS[clef]}
                  </ChipButton>
                ))}
              </FieldGroup>
            )}

            <FieldGroup title="变音" hint="开启后根音与上方音可含升号、降号">
              <ChipButton
                active={config.includeAccidentals}
                onClick={() =>
                  updateConfig({ ...config, includeAccidentals: !config.includeAccidentals })
                }
              >
                包含变化音（♯ / ♭）
              </ChipButton>
            </FieldGroup>
          </>
        )}

        {config.module === 'chord-id' && (
          <>
            <FieldGroup title="和弦类型" hint="至少选择两种，选项只包含所选和弦">
              {CHORD_QUALITIES.map((quality) => (
                <ChipButton
                  key={quality}
                  active={config.qualities.includes(quality)}
                  onClick={() =>
                    updateConfig({
                      ...config,
                      qualities: toggleValue(config.qualities, quality as ChordQualityId),
                    })
                  }
                >
                  {CHORDS[quality].name}
                </ChipButton>
              ))}
            </FieldGroup>
            <div className="custom-quick-actions">
              <button
                type="button"
                className="btn btn-ghost custom-quick-btn"
                onClick={() => updateConfig({ ...config, qualities: [...CHORD_QUALITIES] })}
              >
                全选和弦
              </button>
              <button
                type="button"
                className="btn btn-ghost custom-quick-btn"
                onClick={() => updateConfig({ ...config, qualities: ['major', 'minor'] })}
              >
                仅大三 / 小三
              </button>
            </div>

            <FieldGroup title="转位" hint="第三转位仅适用于七和弦">
              {(Object.keys(INVERSION_LABELS).map(Number) as ChordInversion[]).map((inversion) => (
                <ChipButton
                  key={inversion}
                  active={config.inversions.includes(inversion)}
                  onClick={() =>
                    updateConfig({
                      ...config,
                      inversions: toggleValue(config.inversions, inversion),
                    })
                  }
                >
                  {INVERSION_LABELS[inversion]}
                </ChipButton>
              ))}
            </FieldGroup>

            <FieldGroup title="题型" hint="可同时选择五线谱与钢琴键盘">
              {MODE_VALUES.map((mode) => (
                <ChipButton
                  key={mode}
                  active={config.modes.includes(mode)}
                  onClick={() => updateConfig({ ...config, modes: toggleValue(config.modes, mode) })}
                >
                  {MODE_LABELS[mode]}
                </ChipButton>
              ))}
            </FieldGroup>

            {config.modes.includes('staff') && (
              <FieldGroup title="谱号" hint="仅五线谱题型使用">
                {CLEF_VALUES.map((clef) => (
                  <ChipButton
                    key={clef}
                    active={config.clefs.includes(clef)}
                    onClick={() => updateConfig({ ...config, clefs: toggleValue(config.clefs, clef) })}
                  >
                    {CLEF_LABELS[clef]}
                  </ChipButton>
                ))}
              </FieldGroup>
            )}

            <FieldGroup title="变音" hint="开启后根音可含升号、降号">
              <ChipButton
                active={config.includeAccidentals}
                onClick={() =>
                  updateConfig({ ...config, includeAccidentals: !config.includeAccidentals })
                }
              >
                包含变化音（♯ / ♭）
              </ChipButton>
            </FieldGroup>
          </>
        )}

        {config.module === 'scale-id' && (
          <>
            <FieldGroup title="音阶与调式" hint="至少选择两种，选项只包含所选音阶与调式">
              {SCALE_IDS.map((id) => (
                <ChipButton
                  key={id}
                  active={config.scales.includes(id)}
                  onClick={() =>
                    updateConfig({
                      ...config,
                      scales: toggleValue(config.scales, id as ScaleId),
                    })
                  }
                >
                  {SCALES[id].name}
                </ChipButton>
              ))}
            </FieldGroup>
            <div className="custom-quick-actions">
              <button
                type="button"
                className="btn btn-ghost custom-quick-btn"
                onClick={() => updateConfig({ ...config, scales: [...SCALE_IDS] })}
              >
                全选音阶
              </button>
              <button
                type="button"
                className="btn btn-ghost custom-quick-btn"
                onClick={() => updateConfig({ ...config, scales: [...SCALE_POOLS.basic] })}
              >
                仅基础音阶
              </button>
              <button
                type="button"
                className="btn btn-ghost custom-quick-btn"
                onClick={() => updateConfig({ ...config, scales: [...SCALE_POOLS.intermediate] })}
              >
                基础 + 进阶
              </button>
            </div>

            <FieldGroup title="谱号" hint="可同时选择高音与低音谱号">
              {CLEF_VALUES.map((clef) => (
                <ChipButton
                  key={clef}
                  active={config.clefs.includes(clef)}
                  onClick={() => updateConfig({ ...config, clefs: toggleValue(config.clefs, clef) })}
                >
                  {CLEF_LABELS[clef]}
                </ChipButton>
              ))}
            </FieldGroup>

            <FieldGroup title="变音" hint="开启后主音可能带升号或降号">
              <ChipButton
                active={config.includeAccidentals}
                onClick={() =>
                  updateConfig({ ...config, includeAccidentals: !config.includeAccidentals })
                }
              >
                包含变化音主音（♯ / ♭）
              </ChipButton>
            </FieldGroup>
          </>
        )}
      </section>

      {/* 底部固定开始栏 */}
      <div className="custom-dock">
        <div className="custom-dock__inner">
          {error ? (
            <p className="custom-error" role="alert">
              {error}
            </p>
          ) : (
            <p className="custom-dock__hint muted">每轮 10 题 · 作答结果照常计入统计与错题本</p>
          )}
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={handleStart}
            disabled={Boolean(error)}
          >
            开始练习
          </button>
        </div>
      </div>
    </div>
  )
}
