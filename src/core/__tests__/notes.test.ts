import { describe, expect, it } from 'vitest'
import type { Pitch } from '../types'
import {
  ALLOWED_PITCH_CLASSES,
  COMMON_ACCIDENTAL_PITCH_CLASSES,
  LETTERS,
  NATURAL_PITCH_CLASSES,
  SOLFEGE,
  formatPitch,
  formatPitchClass,
  isAllowedPitchClass,
  midiToFrequency,
  parsePitchClassId,
  pitchClassId,
  pitchEquals,
  pitchToMidi,
} from '../notes'

// 构造音高的测试辅助函数
function p(letter: Pitch['letter'], accidental: Pitch['accidental'], octave: number): Pitch {
  return { letter, accidental, octave }
}

describe('音高常量', () => {
  it('LETTERS 按 C 到 B 排列', () => {
    expect(LETTERS).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B'])
  })

  it('自然音与常见变化音常量符合规格', () => {
    expect(NATURAL_PITCH_CLASSES).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B'])
    expect(COMMON_ACCIDENTAL_PITCH_CLASSES).toEqual([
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
    ])
    expect(ALLOWED_PITCH_CLASSES).toHaveLength(17)
    expect(ALLOWED_PITCH_CLASSES.slice(0, 7)).toEqual(NATURAL_PITCH_CLASSES)
    expect(ALLOWED_PITCH_CLASSES.slice(7)).toEqual(COMMON_ACCIDENTAL_PITCH_CLASSES)
  })

  it('SOLFEGE 固定唱名正确', () => {
    expect(SOLFEGE).toEqual({
      C: 'do',
      D: 're',
      E: 'mi',
      F: 'fa',
      G: 'sol',
      A: 'la',
      B: 'si',
    })
  })
})

describe('MIDI 与频率换算', () => {
  it('C4 为 60，A4 为 69，B3 为 59', () => {
    expect(pitchToMidi(p('C', 0, 4))).toBe(60)
    expect(pitchToMidi(p('A', 0, 4))).toBe(69)
    expect(pitchToMidi(p('B', 0, 3))).toBe(59)
  })

  it('升降号影响 MIDI，跨八度进位正确', () => {
    expect(pitchToMidi(p('C', 1, 4))).toBe(61)
    expect(pitchToMidi(p('D', -1, 4))).toBe(61)
    expect(pitchToMidi(p('C', 0, 5))).toBe(72)
    expect(pitchToMidi(p('B', 0, 4))).toBe(71)
    expect(pitchToMidi(p('A', 0, 0))).toBe(21)
  })

  it('十二平均律频率换算', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 6)
    expect(midiToFrequency(60)).toBeCloseTo(261.625565, 4)
    expect(midiToFrequency(72)).toBeCloseTo(523.251131, 4)
    // 每升高 12 个半音频率翻倍
    expect(midiToFrequency(81)).toBeCloseTo(880, 6)
  })
})

describe('音名标识的生成与解析', () => {
  it('pitchClassId 生成自然音、升号、降号标识', () => {
    expect(pitchClassId({ letter: 'C', accidental: 0 })).toBe('C')
    expect(pitchClassId({ letter: 'F', accidental: 1 })).toBe('F#')
    expect(pitchClassId({ letter: 'B', accidental: -1 })).toBe('Bb')
  })

  it('parsePitchClassId 解析合法标识', () => {
    expect(parsePitchClassId('C')).toEqual({ letter: 'C', accidental: 0 })
    expect(parsePitchClassId('F#')).toEqual({ letter: 'F', accidental: 1 })
    expect(parsePitchClassId('Bb')).toEqual({ letter: 'B', accidental: -1 })
    // 语法合法但不在允许集合内的音名也能解析
    expect(parsePitchClassId('Cb')).toEqual({ letter: 'C', accidental: -1 })
    expect(parsePitchClassId('E#')).toEqual({ letter: 'E', accidental: 1 })
  })

  it('parsePitchClassId 对非法输入抛出错误', () => {
    expect(() => parsePitchClassId('H')).toThrow()
    expect(() => parsePitchClassId('')).toThrow()
    expect(() => parsePitchClassId('c')).toThrow()
    expect(() => parsePitchClassId('C##')).toThrow()
    expect(() => parsePitchClassId('Cbb')).toThrow()
    expect(() => parsePitchClassId('C#4')).toThrow()
    expect(() => parsePitchClassId(' C')).toThrow()
    expect(() => parsePitchClassId('C♯')).toThrow()
  })

  it('isAllowedPitchClass 仅允许自然音与常见变化音', () => {
    for (const id of ALLOWED_PITCH_CLASSES) {
      expect(isAllowedPitchClass(id)).toBe(true)
    }
    expect(isAllowedPitchClass('Cb')).toBe(false)
    expect(isAllowedPitchClass('E#')).toBe(false)
    expect(isAllowedPitchClass('B#')).toBe(false)
    expect(isAllowedPitchClass('Fb')).toBe(false)
    expect(isAllowedPitchClass('H')).toBe(false)
  })
})

describe('格式化输出', () => {
  it('formatPitchClass 按显示模式输出', () => {
    expect(formatPitchClass('F#', 'letter')).toBe('F♯')
    expect(formatPitchClass('Bb', 'letter')).toBe('B♭')
    expect(formatPitchClass('C', 'letter')).toBe('C')

    expect(formatPitchClass('F#', 'solfege')).toBe('升fa')
    expect(formatPitchClass('Bb', 'solfege')).toBe('降si')
    expect(formatPitchClass('G', 'solfege')).toBe('sol')

    expect(formatPitchClass('F#', 'both')).toBe('F♯（升fa）')
    expect(formatPitchClass('Bb', 'both')).toBe('B♭（降si）')
    expect(formatPitchClass('C', 'both')).toBe('C（do）')
  })

  it('formatPitchClass 对非法标识抛出错误', () => {
    expect(() => formatPitchClass('X', 'letter')).toThrow()
  })

  it('formatPitch 使用升降号符号', () => {
    expect(formatPitch(p('F', 1, 4))).toBe('F♯4')
    expect(formatPitch(p('B', -1, 3))).toBe('B♭3')
    expect(formatPitch(p('C', 0, 4))).toBe('C4')
  })

  it('pitchEquals 比较音名、升降号与八度', () => {
    expect(pitchEquals(p('C', 0, 4), p('C', 0, 4))).toBe(true)
    expect(pitchEquals(p('F', 1, 4), p('F', 0, 4))).toBe(false)
    expect(pitchEquals(p('C', 0, 4), p('C', 0, 5))).toBe(false)
    // 等音但拼写不同不相等
    expect(pitchEquals(p('C', 1, 4), p('D', -1, 4))).toBe(false)
  })
})
