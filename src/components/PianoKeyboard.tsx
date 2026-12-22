// 钢琴键盘组件：纯内联 SVG 绘制，用于键盘类音程题高亮两个琴键
// 不显示任何音名/八度文字，避免泄露答案
import { useId } from 'react'
import type { ReactElement } from 'react'
import './PianoKeyboard.css'

export interface PianoKeyboardProps {
  /** 需要高亮的琴键 MIDI 列表 */
  highlightMidis: number[]
  /** 起始/结束 MIDI，默认 60（C4）与 84（C6） */
  lowMidi?: number
  highMidi?: number
  ariaLabel?: string
  className?: string
}

/* ---------- 键盘几何常量 ---------- */

/** 一个八度内的白键半音偏移：C D E F G A B */
const WHITE_PITCH_CLASSES = new Set([0, 2, 4, 5, 7, 9, 11])
/** 一个八度内的黑键半音偏移：C# D# F# G# A# */
const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10])

const WHITE_KEY_WIDTH = 44
const WHITE_KEY_HEIGHT = 200
/** 黑键宽度约为白键的 0.62，高度约为白键的 0.62 */
const BLACK_KEY_WIDTH = WHITE_KEY_WIDTH * 0.62
const BLACK_KEY_HEIGHT = WHITE_KEY_HEIGHT * 0.62
/** 画布四周留白与外框圆角 */
const BOARD_PADDING = 6
const BOARD_RADIUS = 8
/** 黑键底部圆角 */
const BLACK_KEY_RADIUS = 4

interface WhiteKey {
  midi: number
  index: number
}

interface BlackKey {
  midi: number
  x: number
}

interface KeyboardLayout {
  whites: WhiteKey[]
  blacks: BlackKey[]
}

/** 将任意整数映射到 0..11 的半音类别 */
function pitchClassOf(midi: number): number {
  return ((midi % 12) + 12) % 12
}

/** 根据 MIDI 范围生成白键序号与黑键横坐标 */
function buildKeyboardLayout(lowMidi: number, highMidi: number): KeyboardLayout {
  const whites: WhiteKey[] = []
  const blacks: BlackKey[] = []
  if (!Number.isFinite(lowMidi) || !Number.isFinite(highMidi)) {
    return { whites, blacks }
  }

  // 限制在合法 MIDI 范围内，避免异常输入生成过多琴键
  const low = Math.max(0, Math.min(127, Math.round(lowMidi)))
  const high = Math.max(0, Math.min(127, Math.round(highMidi)))
  if (high < low) {
    return { whites, blacks }
  }

  // 先枚举白键并记录其序号
  const whiteIndexByMidi = new Map<number, number>()
  for (let midi = low; midi <= high; midi += 1) {
    if (!WHITE_PITCH_CLASSES.has(pitchClassOf(midi))) continue
    whiteIndexByMidi.set(midi, whites.length)
    whites.push({ midi, index: whites.length })
  }

  // 黑键位置基于其左侧白键，居中压在两个白键的交界处
  for (let midi = low; midi <= high; midi += 1) {
    if (!BLACK_PITCH_CLASSES.has(pitchClassOf(midi))) continue
    const leftIndex = whiteIndexByMidi.get(midi - 1)
    const rightIndex = whiteIndexByMidi.get(midi + 1)
    // 范围边界缺少相邻白键时跳过，保证键盘两端整齐
    if (leftIndex === undefined || rightIndex === undefined) continue
    const boundaryX = BOARD_PADDING + (leftIndex + 1) * WHITE_KEY_WIDTH
    blacks.push({ midi, x: boundaryX - BLACK_KEY_WIDTH / 2 })
  }

  return { whites, blacks }
}

/** 生成顶部平直、底部圆角的黑键路径 */
function blackKeyPath(x: number, y: number, width: number, height: number): string {
  const r = BLACK_KEY_RADIUS
  const right = x + width
  const bottom = y + height
  return [
    `M ${x} ${y}`,
    `H ${right}`,
    `V ${bottom - r}`,
    `Q ${right} ${bottom} ${right - r} ${bottom}`,
    `H ${x + r}`,
    `Q ${x} ${bottom} ${x} ${bottom - r}`,
    'Z',
  ].join(' ')
}

export function PianoKeyboard({
  highlightMidis,
  lowMidi = 60,
  highMidi = 84,
  ariaLabel = '钢琴键盘',
  className,
}: PianoKeyboardProps): ReactElement {
  const rawId = useId()
  const clipId = `piano-keyboard-clip-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const { whites, blacks } = buildKeyboardLayout(lowMidi, highMidi)
  const highlightSet = new Set(highlightMidis)

  const boardWidth = whites.length * WHITE_KEY_WIDTH
  const viewWidth = boardWidth + BOARD_PADDING * 2
  const viewHeight = WHITE_KEY_HEIGHT + BOARD_PADDING * 2
  const rootClassName = className ? `piano-keyboard ${className}` : 'piano-keyboard'

  return (
    <svg
      className={rootClassName}
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      width="100%"
      role="img"
      aria-label={ariaLabel}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            x={BOARD_PADDING}
            y={BOARD_PADDING}
            width={boardWidth}
            height={WHITE_KEY_HEIGHT}
            rx={BOARD_RADIUS}
          />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {/* 白键：等宽并排，高亮时填充靛蓝主色 */}
        {whites.map((key) => {
          const isHighlighted = highlightSet.has(key.midi)
          const x = BOARD_PADDING + key.index * WHITE_KEY_WIDTH
          return (
            <rect
              key={key.midi}
              x={x}
              y={BOARD_PADDING}
              width={WHITE_KEY_WIDTH}
              height={WHITE_KEY_HEIGHT}
              fill={isHighlighted ? 'var(--color-primary)' : 'var(--color-surface)'}
              stroke={
                isHighlighted ? 'var(--color-primary-active)' : 'var(--color-border-strong)'
              }
              strokeWidth={1.2}
            />
          )
        })}

        {/* 黑键：覆盖在白键上方，默认深墨色，高亮时填充琥珀辅色 */}
        {blacks.map((key) => {
          const isHighlighted = highlightSet.has(key.midi)
          return (
            <path
              key={key.midi}
              d={blackKeyPath(
                key.x,
                BOARD_PADDING,
                BLACK_KEY_WIDTH,
                BLACK_KEY_HEIGHT,
              )}
              fill={isHighlighted ? 'var(--color-accent)' : 'var(--color-text)'}
            />
          )
        })}
      </g>

      {/* 圆角外框 */}
      <rect
        x={BOARD_PADDING}
        y={BOARD_PADDING}
        width={boardWidth}
        height={WHITE_KEY_HEIGHT}
        rx={BOARD_RADIUS}
        fill="none"
        stroke="var(--color-border-strong)"
        strokeWidth={1.5}
      />
    </svg>
  )
}
