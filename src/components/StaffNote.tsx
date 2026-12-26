// 五线谱绘制组件：支持单音与和声音程
// 谱号、变音记号与符头采用 Bravura 开源音乐字体的标准矢量轮廓（内联 SVG path），
// 不依赖设备字体或外部图片，保证不同平台上的造型与专业乐谱一致
import type { ReactElement } from 'react'
import type { Clef, Pitch } from '../core/types'
import { ledgerLinePositions, staffPosition } from '../core/staff'
import {
  MUSIC_GLYPHS,
  MUSIC_GLYPH_STAFF_SPACES_PER_EM,
  MUSIC_GLYPH_UNITS_PER_EM,
} from './musicGlyphs'
import type { MusicGlyphName } from './musicGlyphs'
import './StaffNote.css'

export interface StaffNoteProps {
  clef: Clef
  /** 1 个音为单音题；2 个音为和声音程（上下叠放） */
  notes: Pitch[]
  /** 横向依次排列多个音（用于音阶展示），默认 false 时按和声叠放 */
  sequence?: boolean
  /** 是否高亮强调（可选，如答对/答错状态），默认 false */
  highlight?: boolean
  /** 屏幕阅读器描述，不要包含答案音名 */
  ariaLabel?: string
  className?: string
}

/* ---------- 画布与谱表几何常量 ---------- */

const VIEW_WIDTH = 340
const VIEW_HEIGHT = 200
/** 谱线左右端点 */
const STAFF_X_START = 14
const STAFF_X_END = 326
/** 音阶横向排列：起始横坐标、右侧留白、基础间距与带变音记号时的额外间距 */
const SEQUENCE_START_X = 96
/** 首个音带变音记号时向右让出的距离，避免与谱号重叠 */
const SEQUENCE_ACCIDENTAL_LEAD = 26
const SEQUENCE_RIGHT_PADDING = 24
const SEQUENCE_BASE_GAP = 24
const SEQUENCE_ACCIDENTAL_EXTRA = 24

/** 音阶横向排列的起始横坐标（首音有变音记号时右移） */
function sequenceStartX(notes: Pitch[]): number {
  return SEQUENCE_START_X + (notes.length > 0 && notes[0].accidental !== 0 ? SEQUENCE_ACCIDENTAL_LEAD : 0)
}
/** 五条谱线的 y 坐标（自上而下），线距 20，半格 10 */
const STAFF_LINE_YS = [56, 76, 96, 116, 136] as const
/** 最下面一条线（位置 0）对应的 y 坐标 */
const BOTTOM_LINE_Y = 136
/** 每条线/间之间的半格高度 */
const HALF_SPACE = 10
/** 一个完整谱表间距的像素高度（线距） */
const STAFF_SPACE = HALF_SPACE * 2
/** Bravura 字体设计单位到像素的缩放比例（每谱表间距 250 单位） */
const GLYPH_SCALE =
  STAFF_SPACE / (MUSIC_GLYPH_UNITS_PER_EM / MUSIC_GLYPH_STAFF_SPACES_PER_EM)
/** 加线相对符头中心的半宽 */
const LEDGER_HALF_WIDTH = 18
/** 谱号左边缘的 x 坐标 */
const CLEF_X = 26
/** 高音谱号原点所在谱表位置：第二线 G4 */
const TREBLE_CLEF_POSITION = 2
/** 低音谱号原点所在谱表位置：第四线 F3 */
const BASS_CLEF_POSITION = 6
/** 音符横向位置：单音/普通和声居中；二度音程错开避免符头重叠 */
const DEFAULT_NOTE_X = 205
const SECOND_LOWER_X = 188
const SECOND_UPPER_X = 222
/** 变音记号与符头左边缘的间距 */
const ACCIDENTAL_GAP = 4
/** 两音同列且都有变音记号时，上方音记号再向左错开的距离 */
const ACCIDENTAL_STAGGER_X = 26

/** 由谱表位置计算纵坐标：位置 0 在底线 y=136，向上每格减 10 */
function positionToY(position: number): number {
  return BOTTOM_LINE_Y - position * HALF_SPACE
}

/** 符号轮廓在屏幕上的像素宽度 */
function glyphWidthPx(glyph: MusicGlyphName): number {
  const { xMin, xMax } = MUSIC_GLYPHS[glyph].bbox
  return (xMax - xMin) * GLYPH_SCALE
}

/** 符头半宽（像素） */
const NOTEHEAD_HALF_WIDTH = glyphWidthPx('noteheadBlack') / 2

/** 变音记号左边缘的 x 坐标：紧贴符头左侧并留出固定间距 */
function accidentalLeftX(noteX: number, accidental: 1 | -1): number {
  const glyph: MusicGlyphName = accidental === 1 ? 'accidentalSharp' : 'accidentalFlat'
  return noteX - NOTEHEAD_HALF_WIDTH - ACCIDENTAL_GAP - glyphWidthPx(glyph)
}

/* ---------- 乐谱符号渲染 ---------- */

interface MusicGlyphProps {
  glyph: MusicGlyphName
  /** 符号原点在画布上的 x 坐标 */
  x: number
  /** 符号原点在画布上的 y 坐标（谱线位置） */
  y: number
  color: string
}

/** 按 Bravura 轮廓绘制单个乐谱符号；字体 y 轴向上，渲染时翻转 */
function MusicGlyph({ glyph, x, y, color }: MusicGlyphProps): ReactElement {
  return (
    <g transform={`translate(${x} ${y}) scale(${GLYPH_SCALE} ${-GLYPH_SCALE})`}>
      <path d={MUSIC_GLYPHS[glyph].d} fill={color} />
    </g>
  )
}

/* ---------- 音符布局计算 ---------- */

interface PositionedNote {
  pitch: Pitch
  position: number
  x: number
  y: number
  accidentalX: number
  ledgerLines: number[]
}

/** 计算每个音在谱表上的位置、横坐标、加线与变音记号坐标 */
function layoutNotes(clef: Clef, notes: Pitch[]): PositionedNote[] {
  // 按谱表位置从小到大排序（下方音在前），同位置时保持传入顺序
  const sorted = notes
    .map((pitch, index) => ({ pitch, index, position: staffPosition(clef, pitch) }))
    .sort((a, b) => a.position - b.position || a.index - b.index)

  // 相邻音位置差为 1（二度）时错开横向位置，避免符头重叠：
  // 下方音左移、上方音右移；其余音保持在中间列
  const xs = sorted.map(() => DEFAULT_NOTE_X)
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].position - sorted[i - 1].position === 1) {
      if (xs[i - 1] === DEFAULT_NOTE_X) xs[i - 1] = SECOND_LOWER_X
      xs[i] = SECOND_UPPER_X
    }
  }

  return sorted.map((item, i) => {
    const x = xs[i]
    let accidentalX =
      item.pitch.accidental === 0 ? x : accidentalLeftX(x, item.pitch.accidental)

    // 同列且距离较近（三度及以内）的多个变音记号依次向左错开，避免重叠
    if (item.pitch.accidental !== 0) {
      let collisions = 0
      for (let j = 0; j < i; j++) {
        if (
          xs[j] === x &&
          sorted[j].pitch.accidental !== 0 &&
          item.position - sorted[j].position <= 3
        ) {
          collisions += 1
        }
      }
      accidentalX -= ACCIDENTAL_STAGGER_X * collisions
    }

    return {
      pitch: item.pitch,
      position: item.position,
      x,
      y: positionToY(item.position),
      accidentalX,
      ledgerLines: ledgerLinePositions(clef, item.pitch),
    }
  })
}

/** 计算音阶横向排列的每个音位置：按最小间距排布，再把剩余空间均分到各间距 */
function layoutSequenceNotes(clef: Clef, notes: Pitch[], viewWidth: number): PositionedNote[] {
  const startX = sequenceStartX(notes)
  const rightX = viewWidth - SEQUENCE_RIGHT_PADDING
  const gaps = notes.slice(1).map((pitch) => {
    return SEQUENCE_BASE_GAP + (pitch.accidental !== 0 ? SEQUENCE_ACCIDENTAL_EXTRA : 0)
  })
  const minimumSpan = gaps.reduce((sum, gap) => sum + gap, 0)
  const available = Math.max(0, rightX - startX)
  const extraPerGap = gaps.length > 0 ? Math.max(0, available - minimumSpan) / gaps.length : 0

  const xs: number[] = [startX]
  let cursor = startX
  for (const gap of gaps) {
    cursor += gap + extraPerGap
    xs.push(cursor)
  }

  return notes.map((pitch, index) => {
    const x = xs[index]
    const position = staffPosition(clef, pitch)
    const accidentalX =
      pitch.accidental === 0 ? x : accidentalLeftX(x, pitch.accidental)
    return {
      pitch,
      position,
      x,
      y: positionToY(position),
      accidentalX,
      ledgerLines: ledgerLinePositions(clef, pitch),
    }
  })
}

/* ---------- 组件主体 ---------- */

export function StaffNote({
  clef,
  notes,
  sequence = false,
  highlight = false,
  ariaLabel,
  className,
}: StaffNoteProps): ReactElement {
  // 音阶横向排列时按音符数量与变音记号动态扩展画布宽度，避免符头与变音记号重叠
  const sequenceWidth = sequence
    ? sequenceStartX(notes) +
      notes
        .slice(1)
        .reduce(
          (sum, pitch) =>
            sum + SEQUENCE_BASE_GAP + (pitch.accidental !== 0 ? SEQUENCE_ACCIDENTAL_EXTRA : 0),
          0,
        ) +
      SEQUENCE_RIGHT_PADDING
    : VIEW_WIDTH
  const viewWidth = Math.max(VIEW_WIDTH, sequenceWidth)
  const staffXEnd = sequence ? viewWidth - 14 : STAFF_X_END
  const positioned = sequence
    ? layoutSequenceNotes(clef, notes, viewWidth)
    : layoutNotes(clef, notes)
  // 高亮时符头与变音记号使用主色强调
  const inkColor = highlight ? 'var(--color-primary)' : 'var(--color-text)'
  const label =
    ariaLabel ?? (sequence ? '五线谱音阶' : notes.length > 1 ? '五线谱音程' : '五线谱音符')
  const rootClassName = className ? `staff-note ${className}` : 'staff-note'

  return (
    <svg
      className={rootClassName}
      viewBox={`0 0 ${viewWidth} ${VIEW_HEIGHT}`}
      width="100%"
      role="img"
      aria-label={label}
      preserveAspectRatio="xMidYMid meet"
    >
      {/* 五条谱线 */}
      <g stroke="var(--color-text-secondary)" strokeWidth={1.6} strokeLinecap="round">
        {STAFF_LINE_YS.map((y) => (
          <line key={y} x1={STAFF_X_START} y1={y} x2={staffXEnd} y2={y} />
        ))}
      </g>

      {/* 谱号：Bravura 标准轮廓，原点分别落在 G4 线与 F3 线上 */}
      <MusicGlyph
        glyph={clef === 'treble' ? 'gClef' : 'fClef'}
        x={CLEF_X}
        y={positionToY(clef === 'treble' ? TREBLE_CLEF_POSITION : BASS_CLEF_POSITION)}
        color="var(--color-text)"
      />

      {/* 加线：每个音单独绘制，居中于自己的符头 */}
      <g stroke="var(--color-text)" strokeWidth={1.8} strokeLinecap="round">
        {positioned.flatMap((note, noteIndex) =>
          note.ledgerLines.map((linePosition) => (
            <line
              key={`${noteIndex}-${linePosition}`}
              x1={note.x - LEDGER_HALF_WIDTH}
              y1={positionToY(linePosition)}
              x2={note.x + LEDGER_HALF_WIDTH}
              y2={positionToY(linePosition)}
            />
          )),
        )}
      </g>

      {/* 变音记号与符头 */}
      {positioned.map((note, i) => (
        <g key={`${note.pitch.letter}-${note.pitch.accidental}-${note.pitch.octave}-${i}`}>
          {note.pitch.accidental !== 0 && (
            <MusicGlyph
              glyph={note.pitch.accidental === 1 ? 'accidentalSharp' : 'accidentalFlat'}
              x={note.accidentalX}
              y={note.y}
              color={inkColor}
            />
          )}
          <MusicGlyph
            glyph="noteheadBlack"
            x={note.x - NOTEHEAD_HALF_WIDTH}
            y={note.y}
            color={inkColor}
          />
        </g>
      ))}
    </svg>
  )
}
