// 五线谱位置计算：约定最下面一条线为位置 0，向上每条线/间递增 1
// 线位置为偶数 0,2,4,6,8，间位置为奇数 1,3,5,7；加线为五线之外的偶数位置
import type { Accidental, Clef, Letter, Pitch } from './types'
import { LETTERS } from './notes'

/** 音名字母在自然音阶中的序号（C=0 ... B=6） */
const LETTER_INDEX: Record<Letter, number> = {
  C: 0,
  D: 1,
  E: 2,
  F: 3,
  G: 4,
  A: 5,
  B: 6,
}

/** 各谱号最下面一条线对应的自然音级序号（字母序号 + 八度 * 7） */
const BOTTOM_LINE_STEP: Record<Clef, number> = {
  treble: LETTER_INDEX.E + 4 * 7, // 高音谱号最下线为 E4
  bass: LETTER_INDEX.G + 2 * 7, // 低音谱号最下线为 G2
}

/** 将音名字母与八度换算为自然音级序号（每个八度 7 个自然音级） */
function diatonicStep(letter: Letter, octave: number): number {
  return LETTER_INDEX[letter] + octave * 7
}

/**
 * 计算音高在指定谱号五线谱上的位置
 * 仅由自然音级与八度决定，忽略升降号；最下面一条线为 0，向上递增
 */
export function staffPosition(clef: Clef, pitch: Pitch): number {
  return diatonicStep(pitch.letter, pitch.octave) - BOTTOM_LINE_STEP[clef]
}

/**
 * 计算该音需要的加线位置（升序，从下到上）
 * 仅返回五线之外（上方 > 8 或下方 < 0）的偶数位置
 */
export function ledgerLinePositions(clef: Clef, pitch: Pitch): number[] {
  const position = staffPosition(clef, pitch)
  const result: number[] = []

  if (position > 8) {
    // 上方加线：10, 12, ...，不超过音符所在位置
    const top = position % 2 === 0 ? position : position - 1
    for (let p = 10; p <= top; p += 2) {
      result.push(p)
    }
  } else if (position < 0) {
    // 下方加线：-2, -4, ...，不低于音符所在位置
    const bottom = position % 2 === 0 ? position : position + 1
    for (let p = bottom; p <= -2; p += 2) {
      result.push(p)
    }
  }

  return result
}

/** 由谱号与五线谱位置还原具体音高，可指定升降号（默认还原音 0） */
export function pitchFromStaffPosition(
  clef: Clef,
  position: number,
  accidental: Accidental = 0,
): Pitch {
  const step = position + BOTTOM_LINE_STEP[clef]
  const letter = LETTERS[((step % 7) + 7) % 7]
  const octave = Math.floor(step / 7)
  return { letter, accidental, octave }
}
