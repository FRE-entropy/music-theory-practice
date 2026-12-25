import { describe, expect, it } from 'vitest'
import type { ChordQuestion, IntervalQuestion, NoteReadingQuestion } from '../types'
import { NATURAL_PITCH_CLASSES, PITCH_CLASS_OPTION_ORDER, pitchClassId, pitchToMidi } from '../notes'
import { INTERVAL_IDS } from '../intervals'
import { CHORD_QUALITIES } from '../chords'
import {
  getCustomConfigError,
  getCustomQuestionDifficulty,
  getDefaultCustomConfig,
  normalizeCustomConfig,
  parseCustomConfigParam,
  type ChordCustomConfig,
  type IntervalCustomConfig,
  type NoteCustomConfig,
} from '../custom'
import { generateCustomRound } from '../generator'

// 可复现的伪随机数生成器（mulberry32）
function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('自定义配置校验与规范化', () => {
  it('各模块默认配置均合法', () => {
    expect(getCustomConfigError(getDefaultCustomConfig('note-reading'))).toBeNull()
    expect(getCustomConfigError(getDefaultCustomConfig('interval-id'))).toBeNull()
    expect(getCustomConfigError(getDefaultCustomConfig('chord-id'))).toBeNull()
  })

  it('音符认读必须至少选一个谱号', () => {
    const config: NoteCustomConfig = {
      module: 'note-reading',
      clefs: [],
      range: 'basic',
      includeAccidentals: false,
    }
    expect(getCustomConfigError(config)).toContain('谱号')
  })

  it('音程识别校验数量、听音三全音合并与题型谱号', () => {
    const base: IntervalCustomConfig = {
      module: 'interval-id',
      intervals: ['P4', 'P5'],
      modes: ['staff'],
      clefs: ['treble'],
      includeAccidentals: false,
    }
    expect(getCustomConfigError({ ...base, intervals: ['P4'] })).toContain('两种音程')
    expect(getCustomConfigError({ ...base, modes: [] })).toContain('题型')
    expect(getCustomConfigError({ ...base, clefs: [] })).toContain('谱号')
    // 听音模式下增四度/减五度听感相同，只选这两项不能开始
    const tritoneOnly: IntervalCustomConfig = { ...base, intervals: ['A4', 'd5'] }
    expect(getCustomConfigError(tritoneOnly, false)).toBeNull()
    expect(getCustomConfigError(tritoneOnly, true)).toContain('增四度与减五度')
    expect(getCustomConfigError({ ...base, intervals: ['A4', 'd5', 'P4'] }, true)).toBeNull()
  })

  it('和弦识别校验数量、有效转位组合与题型', () => {
    const base: ChordCustomConfig = {
      module: 'chord-id',
      qualities: ['major', 'minor'],
      inversions: [0],
      modes: ['staff'],
      clefs: ['treble'],
      includeAccidentals: false,
    }
    expect(getCustomConfigError({ ...base, qualities: ['major'] })).toContain('两种和弦')
    expect(getCustomConfigError({ ...base, inversions: [] })).toContain('转位')
    // 三和弦没有第三转位
    expect(getCustomConfigError({ ...base, inversions: [3] })).toContain('第三转位')
    // 同时选原位时存在有效组合
    expect(getCustomConfigError({ ...base, inversions: [0, 3] })).toBeNull()
    // 七和弦支持第三转位
    expect(getCustomConfigError({ ...base, qualities: ['dom7', 'maj7'], inversions: [3] })).toBeNull()
  })

  it('normalizeCustomConfig 去重并过滤非法值', () => {
    const config = normalizeCustomConfig({
      module: 'chord-id',
      qualities: ['major', 'minor', 'major', 'invalid'],
      inversions: [0, 1, 1, 9],
      modes: ['staff', 'keyboard', 'staff'],
      clefs: ['treble', 'unknown'],
      includeAccidentals: true,
    })
    expect(config).toEqual({
      module: 'chord-id',
      qualities: ['major', 'minor'],
      inversions: [0, 1],
      modes: ['staff', 'keyboard'],
      clefs: ['treble'],
      includeAccidentals: true,
    })
  })

  it('parseCustomConfigParam 支持往返解析并在非法时回退默认', () => {
    const config: IntervalCustomConfig = {
      module: 'interval-id',
      intervals: ['m3', 'M3', 'P5'],
      modes: ['keyboard'],
      clefs: [],
      includeAccidentals: true,
    }
    expect(parseCustomConfigParam('interval-id', JSON.stringify(config))).toEqual(config)
    expect(parseCustomConfigParam('interval-id', '{bad json')).toEqual(
      getDefaultCustomConfig('interval-id'),
    )
    expect(parseCustomConfigParam('chord-id', JSON.stringify(config))).toEqual(
      getDefaultCustomConfig('chord-id'),
    )
  })

  it('自定义难度映射符合内容复杂度', () => {
    expect(
      getCustomQuestionDifficulty({
        module: 'note-reading',
        clefs: ['treble'],
        range: 'basic',
        includeAccidentals: false,
      }),
    ).toBe('basic')
    expect(
      getCustomQuestionDifficulty({
        module: 'interval-id',
        intervals: ['m6', 'M6'],
        modes: ['staff'],
        clefs: ['treble'],
        includeAccidentals: false,
      }),
    ).toBe('intermediate')
    expect(
      getCustomQuestionDifficulty({
        module: 'chord-id',
        qualities: ['major', 'dom7'],
        inversions: [0],
        modes: ['staff'],
        clefs: ['treble'],
        includeAccidentals: false,
      }),
    ).toBe('advanced')
  })
})

describe('自定义题目生成', () => {
  it('音符认读只使用所选谱号、音域与变音范围', () => {
    const naturalConfig: NoteCustomConfig = {
      module: 'note-reading',
      clefs: ['bass'],
      range: 'basic',
      includeAccidentals: false,
    }
    const questions = generateCustomRound(naturalConfig, 30, mulberry32(7)) as NoteReadingQuestion[]
    for (const q of questions) {
      expect(q.module).toBe('note-reading')
      expect(q.clef).toBe('bass')
      const midi = pitchToMidi(q.pitch)
      expect(midi).toBeGreaterThanOrEqual(43)
      expect(midi).toBeLessThanOrEqual(57)
      expect(NATURAL_PITCH_CLASSES).toContain(pitchClassId(q.pitch))
      expect(q.options).toEqual([...NATURAL_PITCH_CLASSES])
      expect(q.options).toContain(q.correctAnswer)
    }

    const accidentalConfig: NoteCustomConfig = {
      module: 'note-reading',
      clefs: ['treble'],
      range: 'extended',
      includeAccidentals: true,
    }
    const accQuestions = generateCustomRound(
      accidentalConfig,
      40,
      mulberry32(11),
    ) as NoteReadingQuestion[]
    let hasAccidental = false
    for (const q of accQuestions) {
      expect(q.clef).toBe('treble')
      const midi = pitchToMidi(q.pitch)
      expect(midi).toBeGreaterThanOrEqual(60)
      expect(midi).toBeLessThanOrEqual(84)
      if (q.pitch.accidental !== 0) hasAccidental = true
      expect(q.options).toEqual([...PITCH_CLASS_OPTION_ORDER])
      expect(q.options).toContain(q.correctAnswer)
    }
    expect(hasAccidental).toBe(true)
  })

  it('音程识别只生成所选音程，选项仅包含所选音程并遵循题型/谱号', () => {
    const config: IntervalCustomConfig = {
      module: 'interval-id',
      intervals: ['m3', 'M3', 'P5'],
      modes: ['keyboard'],
      clefs: [],
      includeAccidentals: false,
    }
    const questions = generateCustomRound(config, 30, mulberry32(13)) as IntervalQuestion[]
    for (const q of questions) {
      expect(q.module).toBe('interval-id')
      expect(q.mode).toBe('keyboard')
      expect(q.clef).toBeNull()
      expect(config.intervals).toContain(q.correctAnswer)
      expect(q.options).toEqual(INTERVAL_IDS.filter((id) => config.intervals.includes(id)))
    }

    const staffConfig: IntervalCustomConfig = {
      ...config,
      modes: ['staff'],
      clefs: ['bass'],
    }
    const staffQuestions = generateCustomRound(staffConfig, 20, mulberry32(17)) as IntervalQuestion[]
    for (const q of staffQuestions) {
      expect(q.mode).toBe('staff')
      expect(q.clef).toBe('bass')
    }
  })

  it('和弦识别只生成所选性质与转位，三和弦不会出现第三转位', () => {
    const config: ChordCustomConfig = {
      module: 'chord-id',
      qualities: ['major', 'minor', 'dom7'],
      inversions: [0, 3],
      modes: ['staff', 'keyboard'],
      clefs: ['treble', 'bass'],
      includeAccidentals: false,
    }
    const questions = generateCustomRound(config, 40, mulberry32(19)) as ChordQuestion[]
    for (const q of questions) {
      expect(q.module).toBe('chord-id')
      expect(config.qualities).toContain(q.correctAnswer)
      expect(q.options).toEqual(CHORD_QUALITIES.filter((quality) => config.qualities.includes(quality)))
      expect(config.inversions).toContain(q.inversion)
      if (q.quality !== 'dom7') {
        expect(q.inversion).toBe(0)
      }
      if (q.mode === 'staff') {
        expect(['treble', 'bass']).toContain(q.clef)
      } else {
        expect(q.clef).toBeNull()
      }
    }
  })
})
