// 音程定义、构造与识别：包含拼写规则与难度音程池
import type { Accidental, Difficulty, IntervalId, Pitch } from './types'
import { LETTERS, pitchToMidi } from './notes'

/** 音程定义 */
export interface IntervalDef {
  id: IntervalId
  name: string
  semitones: number
  degree: number
}

/** 全部 13 种音程，按固定顺序排列 */
export const INTERVAL_IDS: readonly IntervalId[] = [
  'm2',
  'M2',
  'm3',
  'M3',
  'P4',
  'A4',
  'd5',
  'P5',
  'm6',
  'M6',
  'm7',
  'M7',
  'P8',
]

/** 音程定义表：名称、半音数、度数 */
export const INTERVALS: Record<IntervalId, IntervalDef> = {
  m2: { id: 'm2', name: '小二度', semitones: 1, degree: 2 },
  M2: { id: 'M2', name: '大二度', semitones: 2, degree: 2 },
  m3: { id: 'm3', name: '小三度', semitones: 3, degree: 3 },
  M3: { id: 'M3', name: '大三度', semitones: 4, degree: 3 },
  P4: { id: 'P4', name: '纯四度', semitones: 5, degree: 4 },
  A4: { id: 'A4', name: '增四度', semitones: 6, degree: 4 },
  d5: { id: 'd5', name: '减五度', semitones: 6, degree: 5 },
  P5: { id: 'P5', name: '纯五度', semitones: 7, degree: 5 },
  m6: { id: 'm6', name: '小六度', semitones: 8, degree: 6 },
  M6: { id: 'M6', name: '大六度', semitones: 9, degree: 6 },
  m7: { id: 'm7', name: '小七度', semitones: 10, degree: 7 },
  M7: { id: 'M7', name: '大七度', semitones: 11, degree: 7 },
  P8: { id: 'P8', name: '纯八度', semitones: 12, degree: 8 },
}

/** 各难度对应的音程池 */
export const INTERVAL_POOLS: Record<Difficulty, readonly IntervalId[]> = {
  basic: ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'P8'],
  intermediate: ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'P8', 'm6', 'M6', 'm7', 'M7'],
  advanced: [...INTERVAL_IDS],
}

/**
 * 由根音与音程构造上方音
 * 按音程度数确定目标字母与八度，再根据半音数反推升降号；
 * 若所需升降号超出 -1..1 范围，抛出 Error 由调用方重试
 */
export function buildIntervalPitch(root: Pitch, intervalId: IntervalId): Pitch {
  const def = INTERVALS[intervalId]
  const rootLetterIndex = LETTERS.indexOf(root.letter)
  const targetLetterStep = rootLetterIndex + def.degree - 1
  const targetLetter = LETTERS[targetLetterStep % 7]
  const targetOctave = root.octave + Math.floor(targetLetterStep / 7)

  const targetMidi = pitchToMidi(root) + def.semitones
  const naturalMidi = pitchToMidi({ letter: targetLetter, accidental: 0, octave: targetOctave })
  const accidental = targetMidi - naturalMidi

  if (accidental < -1 || accidental > 1) {
    throw new Error(`音程拼写超出变化音范围：${intervalId}（所需升降号 ${accidental}）`)
  }

  return {
    letter: targetLetter,
    accidental: accidental as Accidental,
    octave: targetOctave,
  }
}

/**
 * 返回 upper 相对 lower 的半音距离
 * 说明：若 upper 低于 lower，直接返回负值而不抛错（调用方需自行校验方向）
 */
export function intervalSemitones(lower: Pitch, upper: Pitch): number {
  return pitchToMidi(upper) - pitchToMidi(lower)
}

/**
 * 根据两音的实际拼写识别音程
 * 字母跨度决定度数，MIDI 差决定半音数，从而区分增四度与减五度；
 * 若上方音不高于下方音或无法匹配任何音程，抛出 Error
 */
export function identifyInterval(lower: Pitch, upper: Pitch): IntervalId {
  const semitones = intervalSemitones(lower, upper)
  if (semitones <= 0) {
    throw new Error('无法识别音程：上方音必须高于下方音')
  }

  const lowerStep = LETTERS.indexOf(lower.letter) + lower.octave * 7
  const upperStep = LETTERS.indexOf(upper.letter) + upper.octave * 7
  const degree = upperStep - lowerStep + 1

  const matched = INTERVAL_IDS.find((id) => {
    const def = INTERVALS[id]
    return def.degree === degree && def.semitones === semitones
  })

  if (!matched) {
    throw new Error(`无法识别音程：度数 ${degree}，半音数 ${semitones}`)
  }

  return matched
}

/** 判断某音程是否属于指定难度的音程池 */
export function isValidIntervalForDifficulty(
  intervalId: IntervalId,
  difficulty: Difficulty,
): boolean {
  return INTERVAL_POOLS[difficulty].includes(intervalId)
}
