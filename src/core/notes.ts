// 音高与音名工具：MIDI、频率、音名标识、唱名与格式化
import type { Accidental, DisplayMode, Letter, Pitch, PitchClassId } from './types'

/** 七个基本音级，按 C 到 B 的顺序 */
export const LETTERS: readonly Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']

/** 七个自然音名标识 */
export const NATURAL_PITCH_CLASSES: readonly PitchClassId[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']

/** 常见变化音音名标识（与产品规格一致） */
export const COMMON_ACCIDENTAL_PITCH_CLASSES: readonly PitchClassId[] = [
  'C#',
  'D#',
  'F#',
  'G#',
  'A#',
  'Db',
  'Eb',
  'Gb',
  'Ab',
  'Bb',
]

/** 所有允许出现的音名标识：自然音在前，常见变化音在后，共 17 个 */
export const ALLOWED_PITCH_CLASSES: readonly PitchClassId[] = [
  ...NATURAL_PITCH_CLASSES,
  ...COMMON_ACCIDENTAL_PITCH_CLASSES,
]

/** 选项展示的固定顺序：按音级排列，等音相邻，保证按钮位置稳定 */
export const PITCH_CLASS_OPTION_ORDER: readonly PitchClassId[] = [
  'C',
  'C#',
  'Db',
  'D',
  'D#',
  'Eb',
  'E',
  'F',
  'F#',
  'Gb',
  'G',
  'G#',
  'Ab',
  'A',
  'A#',
  'Bb',
  'B',
]

/** 固定唱名映射 */
export const SOLFEGE: Record<Letter, string> = {
  C: 'do',
  D: 're',
  E: 'mi',
  F: 'fa',
  G: 'sol',
  A: 'la',
  B: 'si',
}

/** 自然音级相对 C 的半音偏移（八度内） */
const NATURAL_SEMITONES: Record<Letter, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
}

/** 音名标识的合法格式：一个大写音名字母，可选一个 # 或 b */
const PITCH_CLASS_PATTERN = /^([A-G])([#b]?)$/

/** 将音高转换为 MIDI 音高编号（C4 = 60，A4 = 69） */
export function pitchToMidi(pitch: Pitch): number {
  return (pitch.octave + 1) * 12 + NATURAL_SEMITONES[pitch.letter] + pitch.accidental
}

/** 将 MIDI 音高编号按十二平均律换算为频率（A4 = 440Hz） */
export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12)
}

/** 由音名字母与升降号生成音名标识，如 F#、Bb、C */
export function pitchClassId(pitch: Pick<Pitch, 'letter' | 'accidental'>): PitchClassId {
  if (pitch.accidental === 1) return `${pitch.letter}#`
  if (pitch.accidental === -1) return `${pitch.letter}b`
  return pitch.letter
}

/** 解析音名标识；格式非法时抛出 Error */
export function parsePitchClassId(id: PitchClassId): { letter: Letter; accidental: Accidental } {
  const match = PITCH_CLASS_PATTERN.exec(id)
  if (!match) {
    throw new Error(`非法的音名标识：${id}`)
  }
  const letter = match[1] as Letter
  const accidental: Accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0
  return { letter, accidental }
}

/** 判断音名标识是否在允许集合内（自然音 + 常见变化音） */
export function isAllowedPitchClass(id: PitchClassId): boolean {
  return ALLOWED_PITCH_CLASSES.includes(id)
}

/** 按显示模式格式化音名标识，如 F♯ / 升fa / F♯（升fa） */
export function formatPitchClass(id: PitchClassId, mode: DisplayMode): string {
  const { letter, accidental } = parsePitchClassId(id)
  const symbol = accidental === 1 ? '♯' : accidental === -1 ? '♭' : ''
  const letterText = `${letter}${symbol}`
  const solfegeText =
    accidental === 1
      ? `升${SOLFEGE[letter]}`
      : accidental === -1
        ? `降${SOLFEGE[letter]}`
        : SOLFEGE[letter]

  if (mode === 'letter') return letterText
  if (mode === 'solfege') return solfegeText
  return `${letterText}（${solfegeText}）`
}

/** 格式化具体音高，如 F♯4、B♭3、C4（使用 ♯/♭ 符号） */
export function formatPitch(pitch: Pitch): string {
  const symbol = pitch.accidental === 1 ? '♯' : pitch.accidental === -1 ? '♭' : ''
  return `${pitch.letter}${symbol}${pitch.octave}`
}

/** 判断两个音高是否完全相同（音名、升降号、八度均一致） */
export function pitchEquals(a: Pitch, b: Pitch): boolean {
  return a.letter === b.letter && a.accidental === b.accidental && a.octave === b.octave
}
