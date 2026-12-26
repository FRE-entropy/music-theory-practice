// 音阶与调式定义与构造：支持常见大小调、中古调式、五声、布鲁斯、全音阶、半音阶与日本音阶
import type { Accidental, Difficulty, Letter, Pitch, ScaleId } from './types'
import { LETTERS, pitchToMidi } from './notes'

/** 音阶/调式定义 */
export interface ScaleDef {
  id: ScaleId
  /** 选项与反馈中显示的中文名称 */
  name: string
  /** 相对主音的半音数（由低到高，包含结束主音） */
  semitones: readonly number[]
  /**
   * 相对主音的音名字母级数（0 为主音字母，7 为高八度主音字母）；
   * 对称音阶（全音阶、半音阶）改用升降号拼写表，无需提供
   */
  degrees?: readonly number[]
  /** 是否为对称音阶（使用统一的升降号拼写表） */
  symmetric?: boolean
}

/** 全部音阶与调式标识，按由基础到进阶的顺序排列（也是选项的固定顺序） */
export const SCALE_IDS: readonly ScaleId[] = [
  'major',
  'natural-minor',
  'harmonic-minor',
  'pentatonic-minor',
  'pentatonic-major',
  'melodic-minor',
  'dorian',
  'mixolydian',
  'phrygian',
  'lydian',
  'locrian',
  'harmonic-major',
  'blues',
  'whole-tone',
  'chromatic',
  'japanese-in',
  'japanese-yo',
]

/** 音阶与调式定义表 */
export const SCALES: Record<ScaleId, ScaleDef> = {
  major: {
    id: 'major',
    name: '大调',
    semitones: [0, 2, 4, 5, 7, 9, 11, 12],
    degrees: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  'natural-minor': {
    id: 'natural-minor',
    name: '自然小调',
    semitones: [0, 2, 3, 5, 7, 8, 10, 12],
    degrees: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  'harmonic-minor': {
    id: 'harmonic-minor',
    name: '和声小调',
    semitones: [0, 2, 3, 5, 7, 8, 11, 12],
    degrees: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  'pentatonic-minor': {
    id: 'pentatonic-minor',
    name: '小调五声（羽）',
    semitones: [0, 3, 5, 7, 10, 12],
    degrees: [0, 2, 3, 4, 6, 7],
  },
  'pentatonic-major': {
    id: 'pentatonic-major',
    name: '大调五声（宫）',
    semitones: [0, 2, 4, 7, 9, 12],
    degrees: [0, 1, 2, 4, 5, 7],
  },
  'melodic-minor': {
    id: 'melodic-minor',
    name: '旋律小调',
    semitones: [0, 2, 3, 5, 7, 9, 11, 12],
    degrees: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  dorian: {
    id: 'dorian',
    name: '多利亚调式',
    semitones: [0, 2, 3, 5, 7, 9, 10, 12],
    degrees: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  mixolydian: {
    id: 'mixolydian',
    name: '混合利底亚调式',
    semitones: [0, 2, 4, 5, 7, 9, 10, 12],
    degrees: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  phrygian: {
    id: 'phrygian',
    name: '弗里几亚调式',
    semitones: [0, 1, 3, 5, 7, 8, 10, 12],
    degrees: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  lydian: {
    id: 'lydian',
    name: '利底亚调式',
    semitones: [0, 2, 4, 6, 7, 9, 11, 12],
    degrees: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  locrian: {
    id: 'locrian',
    name: '洛克里亚调式',
    semitones: [0, 1, 3, 5, 6, 8, 10, 12],
    degrees: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  'harmonic-major': {
    id: 'harmonic-major',
    name: '和声大调',
    semitones: [0, 2, 4, 5, 7, 8, 11, 12],
    degrees: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  blues: {
    id: 'blues',
    name: '布鲁斯音阶',
    semitones: [0, 3, 5, 6, 7, 10, 12],
    degrees: [0, 2, 3, 3, 4, 6, 7],
  },
  'whole-tone': {
    id: 'whole-tone',
    name: '全音阶',
    semitones: [0, 2, 4, 6, 8, 10, 12],
    symmetric: true,
  },
  chromatic: {
    id: 'chromatic',
    name: '半音阶',
    semitones: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    symmetric: true,
  },
  'japanese-in': {
    id: 'japanese-in',
    name: '日本都节音阶',
    semitones: [0, 1, 5, 7, 8, 12],
    degrees: [0, 1, 3, 4, 5, 7],
  },
  'japanese-yo': {
    id: 'japanese-yo',
    name: '日本琉球音阶',
    semitones: [0, 2, 5, 7, 9, 12],
    degrees: [0, 1, 3, 4, 5, 7],
  },
}

/** 各难度对应的音阶/调式池 */
export const SCALE_POOLS: Record<Difficulty, readonly ScaleId[]> = {
  basic: ['major', 'natural-minor', 'harmonic-minor', 'pentatonic-minor'],
  intermediate: [
    'major',
    'natural-minor',
    'harmonic-minor',
    'pentatonic-minor',
    'pentatonic-major',
    'melodic-minor',
    'dorian',
    'mixolydian',
  ],
  advanced: [...SCALE_IDS],
}

/** 十二平均律音级的升号拼写表 */
const SHARP_SPELLING: readonly { letter: Letter; accidental: Accidental }[] = [
  { letter: 'C', accidental: 0 },
  { letter: 'C', accidental: 1 },
  { letter: 'D', accidental: 0 },
  { letter: 'D', accidental: 1 },
  { letter: 'E', accidental: 0 },
  { letter: 'F', accidental: 0 },
  { letter: 'F', accidental: 1 },
  { letter: 'G', accidental: 0 },
  { letter: 'G', accidental: 1 },
  { letter: 'A', accidental: 0 },
  { letter: 'A', accidental: 1 },
  { letter: 'B', accidental: 0 },
]

/** 十二平均律音级的降号拼写表 */
const FLAT_SPELLING: readonly { letter: Letter; accidental: Accidental }[] = [
  { letter: 'C', accidental: 0 },
  { letter: 'D', accidental: -1 },
  { letter: 'D', accidental: 0 },
  { letter: 'E', accidental: -1 },
  { letter: 'E', accidental: 0 },
  { letter: 'F', accidental: 0 },
  { letter: 'G', accidental: -1 },
  { letter: 'G', accidental: 0 },
  { letter: 'A', accidental: -1 },
  { letter: 'A', accidental: 0 },
  { letter: 'B', accidental: -1 },
  { letter: 'B', accidental: 0 },
]

/**
 * 由主音构造音阶音（由主音上行一个八度，包含结束主音）
 * 先按音名字母级数确定拼写与八度，再根据半音数反推升降号；
 * 若所需升降号超出 -1..1 范围，抛出 Error 由调用方跳过
 */
export function buildScalePitches(tonic: Pitch, scaleId: ScaleId): Pitch[] {
  const def = SCALES[scaleId]
  const tonicMidi = pitchToMidi(tonic)

  if (def.symmetric) {
    // 对称音阶：根据主音升降号选择统一的升号或降号拼写表
    const spelling = tonic.accidental === -1 ? FLAT_SPELLING : SHARP_SPELLING
    return def.semitones.map((semitone) => {
      const midi = tonicMidi + semitone
      const pitchClass = ((midi % 12) + 12) % 12
      const { letter, accidental } = spelling[pitchClass]
      const octave = Math.floor(midi / 12) - 1
      return { letter, accidental, octave }
    })
  }

  const degrees = def.degrees
  if (!degrees || degrees.length !== def.semitones.length) {
    throw new Error(`音阶定义不完整：${scaleId}`)
  }

  const rootLetterIndex = LETTERS.indexOf(tonic.letter)
  return def.semitones.map((semitone, index) => {
    const letterStep = rootLetterIndex + degrees[index]
    const letter = LETTERS[letterStep % 7]
    const octave = tonic.octave + Math.floor(letterStep / 7)
    const targetMidi = tonicMidi + semitone
    const naturalMidi = pitchToMidi({ letter, accidental: 0, octave })
    const accidental = targetMidi - naturalMidi

    if (accidental < -1 || accidental > 1) {
      throw new Error(`音阶拼写超出变化音范围：${scaleId}（所需升降号 ${accidental}）`)
    }

    return { letter, accidental: accidental as Accidental, octave }
  })
}
