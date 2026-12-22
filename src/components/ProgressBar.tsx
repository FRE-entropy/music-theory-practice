// 进度条组件：圆角轨道 + 按比例填充的进度，带无障碍语义
import type { ReactElement } from 'react'
import './ProgressBar.css'

export interface ProgressBarProps {
  value: number
  /** 最大值，默认 100；小于等于 0 时按 0 处理 */
  max?: number
  /** 可访问性标签，如「本轮进度」 */
  label?: string
  /** 色调，默认 primary */
  tone?: 'primary' | 'success' | 'accent'
  className?: string
}

export function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'primary',
  className,
}: ProgressBarProps): ReactElement {
  // max 非法或小于等于 0 时视为 0，避免除零与负宽度
  const safeMax = Number.isFinite(max) && max > 0 ? max : 0
  const safeValue = Number.isFinite(value) ? value : 0
  const clampedValue = safeMax > 0 ? Math.min(Math.max(safeValue, 0), safeMax) : 0
  const percent = safeMax > 0 ? (clampedValue / safeMax) * 100 : 0

  const rootClassName = ['progress-bar', `progress-bar--${tone}`, className]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      className={rootClassName}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clampedValue}
      aria-label={label ?? '进度'}
    >
      <div className="progress-bar__fill" style={{ width: `${percent}%` }} />
    </div>
  )
}
