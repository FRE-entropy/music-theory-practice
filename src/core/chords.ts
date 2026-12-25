// 和弦定义、构造与转位命名：支持三和弦与常见七和弦
import type {
  Accidental,
  ChordInversion,
  ChordQualityId,
  Difficulty,
  Pitch,
} from './types'
import { LETTERS, pitchToMidi } from './notes'

/** 和弦性质定义 */
export interface ChordQualityDef {
  id: ChordQualityId
  name: string
  /** 相对根音的半音数（由低到高） */
  semitones: readonly number[]
  /** 相对根音的音程度数（用于确定音名字母与拼写） */
  degrees: readonly number[]
  /** 是否为七和弦 */
  isSeventh: boolean
}

/** 全部和弦性质，按从基础到复杂的顺序排列 */
export const CHORD_QUALITIES: readonly ChordQualityId[] = [
  'major',
  'minor',
  'diminished',
  'augmented',
  'dom7',
  'maj7',
  'min7',
  'halfDim7',
  'dim7',
]

/** 和弦性质定义表 */
export const CHORDS: Record<ChordQualityId, ChordQualityDef> = {
  major: { id: 'major', name: '大三和弦', semitones: [0, 4, 7], degrees: [1, 3, 5], isSeventh: false },
  minor: { id: 'minor', name: '小三和弦', semitones: [0, 3, 7], degrees: [1, 3, 5], isSeventh: false },
  diminished: {
    id: 'diminished',
    name: '减三和弦',
    semitones: [0, 3, 6],
    degrees: [1, 3, 5],
    isSeventh: false,
  },
  augmented: {
    id: 'augmented',
    name: '增三和弦',
    semitones: [0, 4, 8],
    degrees: [1, 3, 5],
    isSeventh: false,
  },
  dom7: {
    id: 'dom7',
    name: '大小七和弦',
    semitones: [0, 4, 7, 10],
    degrees: [1, 3, 5, 7],
    isSeventh: true,
  },
  maj7: {
    id: 'maj7',
    name: '大七和弦',
    semitones: [0, 4, 7, 11],
    degrees: [1, 3, 5, 7],
    isSeventh: true,
  },
  min7: {
    id: 'min7',
    name: '小七和弦',
    semitones: [0, 3, 7, 10],
    degrees: [1, 3, 5, 7],
    isSeventh: true,
  },
  halfDim7: {
    id: 'halfDim7',
    name: '半减七和弦',
    semitones: [0, 3, 6, 10],
    degrees: [1, 3, 5, 7],
    isSeventh: true,
  },
  dim7: {
    id: 'dim7',
    name: '减七和弦',
    semitones: [0, 3, 6, 9],
    degrees: [1, 3, 5, 7],
    isSeventh: true,
  },
}

/** 各难度对应的和弦性质池 */
export const CHORD_QUALITY_POOLS: Record<Difficulty, readonly ChordQualityId[]> = {
  basic: ['major', 'minor'],
  intermediate: ['major', 'minor', 'diminished', 'augmented'],
  advanced: [...CHORD_QUALITIES],
}

/** 各难度下三和弦允许的转位 */
export const TRIAD_INVERSIONS: Record<Difficulty, readonly ChordInversion[]> = {
  basic: [0],
  intermediate: [0, 1],
  advanced: [0, 1, 2],
}

/** 各难度下七和弦允许的转位（仅挑战难度出现七和弦） */
export const SEVENTH_INVERSIONS: Record<Difficulty, readonly ChordInversion[]> = {
  basic: [0],
  intermediate: [0],
  advanced: [0, 1, 2, 3],
}

/** 转位中文名称 */
const INVERSION_NAMES: readonly string[] = ['原位', '第一转位', '第二转位', '第三转位']

/** 三和弦转位的数字低音名称 */
const TRIAD_FIGURED: readonly (string | null)[] = [null, '六和弦', '四六和弦']

/** 七和弦转位的数字低音名称 */
const SEVENTH_FIGURED: readonly (string | null)[] = [null, '五六和弦', '三四和弦', '二和弦']

/** 转位显示文案，如「原位」「第一转位（六和弦）」 */
export function getChordInversionLabel(
  quality: ChordQualityId,
  inversion: ChordInversion,
): string {
  const name = INVERSION_NAMES[inversion] ?? INVERSION_NAMES[0]
  if (inversion === 0) return name
  const figured = CHORDS[quality].isSeventh
    ? SEVENTH_FIGURED[inversion]
    : TRIAD_FIGURED[inversion]
  return figured ? `${name}（${figured}）` : name
}

/**
 * 由根音、性质与转位构造和弦音（由低到高排列）
 * 先按音程度数确定音名字母与八度，再根据半音数反推升降号；
 * 若所需升降号超出 -1..1 范围或转位非法，抛出 Error 由调用方跳过
 */
export function buildChordPitches(
  root: Pitch,
  quality: ChordQualityId,
  inversion: ChordInversion = 0,
): Pitch[] {
  const def = CHORDS[quality]
  if (inversion < 0 || inversion >= def.semitones.length) {
    throw new Error(`非法的和弦转位：${quality} 转位 ${inversion}`)
  }

  const rootLetterIndex = LETTERS.indexOf(root.letter)
  const base: Pitch[] = def.semitones.map((semitones, index) => {
    const degree = def.degrees[index]
    const targetLetterStep = rootLetterIndex + degree - 1
    const targetLetter = LETTERS[targetLetterStep % 7]
    const targetOctave = root.octave + Math.floor(targetLetterStep / 7)
    const targetMidi = pitchToMidi(root) + semitones
    const naturalMidi = pitchToMidi({ letter: targetLetter, accidental: 0, octave: targetOctave })
    const accidental = targetMidi - naturalMidi

    if (accidental < -1 || accidental > 1) {
      throw new Error(`和弦拼写超出变化音范围：${quality}（所需升降号 ${accidental}）`)
    }

    return { letter: targetLetter, accidental: accidental as Accidental, octave: targetOctave }
  })

  // 转位：将最低的 inversion 个音依次移高一个八度
  const inverted = base.map((pitch, index) =>
    index < inversion ? { ...pitch, octave: pitch.octave + 1 } : pitch,
  )
  return inverted.sort((a, b) => pitchToMidi(a) - pitchToMidi(b))
}
