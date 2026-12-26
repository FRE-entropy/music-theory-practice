// 音阶与调式模块测试：定义构造、题目生成、自定义配置、判分与数据记录
import { describe, expect, it } from 'vitest'
import type { AnswerRecord, PracticeState, ScaleQuestion } from '../types'
import { pitchClassId } from '../notes'
import { staffPosition } from '../staff'
import {
  SCALES,
  SCALE_IDS,
  SCALE_POOLS,
  buildScalePitches,
} from '../scales'
import {
  generateCustomRound,
  generateQuestion,
  generateRound,
  generateScaleQuestion,
  questionKey,
} from '../generator'
import {
  checkAnswer,
  getCorrectAnswerLabel,
  getOptionLabel,
  getQuestionPrompt,
  getScaleFeedback,
} from '../grading'
import { getEarOptionLabel, getEarOptions } from '../ear'
import {
  getCustomConfigError,
  getCustomQuestionDifficulty,
  getDefaultCustomConfig,
  normalizeCustomConfig,
  type ScaleCustomConfig,
} from '../custom'
import { createInitialState, normalizeState } from '../../data/repository'
import { recordAnswer } from '../../data/progress'
import { mergeStates } from '../../data/merge'

/** 可复现的伪随机数生成器（mulberry32） */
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

/** 将音阶音列格式化为便于断言的字符串数组（如 C4、Eb4） */
function labels(pitches: ReturnType<typeof buildScalePitches>): string[] {
  return pitches.map((pitch) => `${pitchClassId(pitch)}${pitch.octave}`)
}

describe('音阶定义与构造', () => {
  it('各难度音阶池包含预期类型且选项顺序固定', () => {
    expect(SCALE_POOLS.basic).toEqual([
      'major',
      'natural-minor',
      'harmonic-minor',
      'pentatonic-minor',
    ])
    expect(SCALE_POOLS.intermediate).toEqual([
      'major',
      'natural-minor',
      'harmonic-minor',
      'pentatonic-minor',
      'pentatonic-major',
      'melodic-minor',
      'dorian',
      'mixolydian',
    ])
    expect(SCALE_POOLS.advanced).toEqual(SCALE_IDS)
    // 全部标识都有中文名与半音模式
    for (const id of SCALE_IDS) {
      expect(SCALES[id].name.length).toBeGreaterThan(0)
      expect(SCALES[id].semitones[0]).toBe(0)
      expect(SCALES[id].semitones[SCALES[id].semitones.length - 1]).toBe(12)
    }
  })

  it('常见大小调与五声调式拼写正确', () => {
    expect(labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'major'))).toEqual([
      'C4',
      'D4',
      'E4',
      'F4',
      'G4',
      'A4',
      'B4',
      'C5',
    ])
    expect(
      labels(buildScalePitches({ letter: 'A', accidental: 0, octave: 4 }, 'natural-minor')),
    ).toEqual(['A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5'])
    expect(
      labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'harmonic-minor')),
    ).toEqual(['C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4', 'B4', 'C5'])
    expect(
      labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'melodic-minor')),
    ).toEqual(['C4', 'D4', 'Eb4', 'F4', 'G4', 'A4', 'B4', 'C5'])
    expect(
      labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'pentatonic-major')),
    ).toEqual(['C4', 'D4', 'E4', 'G4', 'A4', 'C5'])
    expect(
      labels(buildScalePitches({ letter: 'A', accidental: 0, octave: 4 }, 'pentatonic-minor')),
    ).toEqual(['A4', 'C5', 'D5', 'E5', 'G5', 'A5'])
  })

  it('中古调式、布鲁斯、对称音阶与日本音阶拼写正确', () => {
    expect(labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'dorian'))).toEqual([
      'C4',
      'D4',
      'Eb4',
      'F4',
      'G4',
      'A4',
      'Bb4',
      'C5',
    ])
    expect(
      labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'mixolydian')),
    ).toEqual(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5'])
    expect(labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'lydian'))).toEqual([
      'C4',
      'D4',
      'E4',
      'F#4',
      'G4',
      'A4',
      'B4',
      'C5',
    ])
    expect(labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'blues'))).toEqual([
      'C4',
      'Eb4',
      'F4',
      'F#4',
      'G4',
      'Bb4',
      'C5',
    ])
    expect(
      labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'whole-tone')),
    ).toEqual(['C4', 'D4', 'E4', 'F#4', 'G#4', 'A#4', 'C5'])
    expect(labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'chromatic'))).toEqual([
      'C4',
      'C#4',
      'D4',
      'D#4',
      'E4',
      'F4',
      'F#4',
      'G4',
      'G#4',
      'A4',
      'A#4',
      'B4',
      'C5',
    ])
    expect(
      labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'japanese-in')),
    ).toEqual(['C4', 'Db4', 'F4', 'G4', 'Ab4', 'C5'])
    expect(
      labels(buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'japanese-yo')),
    ).toEqual(['C4', 'D4', 'F4', 'G4', 'A4', 'C5'])
  })

  it('降号主音使用降号拼写半音阶', () => {
    expect(labels(buildScalePitches({ letter: 'B', accidental: -1, octave: 4 }, 'chromatic'))).toEqual([
      'Bb4',
      'B4',
      'C5',
      'Db5',
      'D5',
      'Eb5',
      'E5',
      'F5',
      'Gb5',
      'G5',
      'Ab5',
      'A5',
      'Bb5',
    ])
  })
})

describe('音阶题目生成', () => {
  it('各难度题目满足模块、选项、音域与主音规则', () => {
    const rng = mulberry32(101)
    for (const difficulty of ['basic', 'intermediate', 'advanced'] as const) {
      for (let i = 0; i < 20; i++) {
        const q = generateQuestion('scale-id', difficulty, rng) as ScaleQuestion
        expect(q.module).toBe('scale-id')
        expect(q.difficulty).toBe(difficulty)
        expect(q.options).toEqual([...SCALE_POOLS[difficulty]])
        expect(q.options).toContain(q.correctAnswer)
        expect(q.tonic).toEqual(q.notes[0])
        expect(q.notes).toHaveLength(SCALES[q.correctAnswer].semitones.length)
        const last = q.notes[q.notes.length - 1]
        expect(pitchClassId(last)).toBe(pitchClassId(q.tonic))
        expect(last.octave).toBe(q.tonic.octave + 1)
        for (const note of q.notes) {
          const position = staffPosition(q.clef, note)
          expect(position).toBeGreaterThanOrEqual(-4)
          expect(position).toBeLessThanOrEqual(12)
        }
        if (difficulty !== 'advanced') {
          expect(q.tonic.accidental).toBe(0)
        }
      }
    }
  })

  it('advanced 难度会出现带变化音的主音', () => {
    const rng = mulberry32(202)
    let hasAccidentalTonic = false
    for (let i = 0; i < 80; i++) {
      const q = generateScaleQuestion('advanced', rng)
      if (q.tonic.accidental !== 0) hasAccidentalTonic = true
    }
    expect(hasAccidentalTonic).toBe(true)
  })

  it('相同随机种子生成相同题目，questionKey 唯一标识题目', () => {
    const qa = generateScaleQuestion('intermediate', mulberry32(303))
    const qb = generateScaleQuestion('intermediate', mulberry32(303))
    expect(qa).toEqual(qb)
    const key = questionKey(qa)
    expect(key).toContain('scale-id')
    expect(key).toContain(qa.scaleId)
    expect(key).toContain(pitchClassId(qa.tonic))
  })

  it('组卷长度为 10、同轮不重复且不连续重复', () => {
    const round = generateRound('scale-id', 'advanced', 10, mulberry32(404))
    expect(round).toHaveLength(10)
    const keys = round.map(questionKey)
    expect(new Set(keys).size).toBe(keys.length)
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i]).not.toBe(keys[i - 1])
    }
  })
})

describe('音阶自定义配置与生成', () => {
  it('默认配置合法，校验数量与谱号', () => {
    expect(getCustomConfigError(getDefaultCustomConfig('scale-id'))).toBeNull()
    const base: ScaleCustomConfig = {
      module: 'scale-id',
      scales: ['major', 'dorian'],
      clefs: ['treble'],
      includeAccidentals: false,
    }
    expect(getCustomConfigError(base)).toBeNull()
    expect(getCustomConfigError({ ...base, scales: ['major'] })).toContain('两种音阶')
    expect(getCustomConfigError({ ...base, clefs: [] })).toContain('谱号')
  })

  it('normalizeCustomConfig 去重并过滤非法值', () => {
    const config = normalizeCustomConfig({
      module: 'scale-id',
      scales: ['major', 'dorian', 'major', 'invalid'],
      clefs: ['treble', 'unknown'],
      includeAccidentals: true,
    })
    expect(config).toEqual({
      module: 'scale-id',
      scales: ['major', 'dorian'],
      clefs: ['treble'],
      includeAccidentals: true,
    })
  })

  it('自定义难度映射符合所选音阶与变音范围', () => {
    expect(
      getCustomQuestionDifficulty({
        module: 'scale-id',
        scales: ['major', 'natural-minor'],
        clefs: ['treble'],
        includeAccidentals: false,
      }),
    ).toBe('basic')
    expect(
      getCustomQuestionDifficulty({
        module: 'scale-id',
        scales: ['major', 'dorian'],
        clefs: ['treble'],
        includeAccidentals: false,
      }),
    ).toBe('intermediate')
    expect(
      getCustomQuestionDifficulty({
        module: 'scale-id',
        scales: ['major', 'lydian'],
        clefs: ['treble'],
        includeAccidentals: false,
      }),
    ).toBe('advanced')
    expect(
      getCustomQuestionDifficulty({
        module: 'scale-id',
        scales: ['major', 'natural-minor'],
        clefs: ['treble'],
        includeAccidentals: true,
      }),
    ).toBe('advanced')
  })

  it('自定义生成只包含所选音阶与谱号，选项保持固定顺序', () => {
    const config: ScaleCustomConfig = {
      module: 'scale-id',
      scales: ['mixolydian', 'dorian', 'major'],
      clefs: ['bass'],
      includeAccidentals: false,
    }
    const questions = generateCustomRound(config, 30, mulberry32(505)) as ScaleQuestion[]
    for (const q of questions) {
      expect(q.module).toBe('scale-id')
      expect(q.clef).toBe('bass')
      expect(config.scales).toContain(q.correctAnswer)
      expect(q.options).toEqual(['major', 'dorian', 'mixolydian'])
      expect(q.tonic.accidental).toBe(0)
    }
  })
})

describe('音阶判分、反馈与听音选项', () => {
  const question: ScaleQuestion = {
    module: 'scale-id',
    difficulty: 'basic',
    clef: 'treble',
    tonic: { letter: 'C', accidental: 0, octave: 4 },
    notes: buildScalePitches({ letter: 'C', accidental: 0, octave: 4 }, 'harmonic-minor'),
    scaleId: 'harmonic-minor',
    options: [...SCALE_POOLS.basic],
    correctAnswer: 'harmonic-minor',
  }

  it('判分严格比较答案并给出反馈文案', () => {
    expect(checkAnswer(question, 'harmonic-minor')).toBe(true)
    expect(checkAnswer(question, 'natural-minor')).toBe(false)
    expect(getScaleFeedback(question)).toMatchObject({
      scaleId: 'harmonic-minor',
      name: '和声小调',
      tonicLabel: 'C4',
      summary: '和声小调（主音 C4）',
    })
    expect(getScaleFeedback(question).noteLabels).toEqual([
      'C4',
      'D4',
      'E♭4',
      'F4',
      'G4',
      'A♭4',
      'B4',
      'C5',
    ])
  })

  it('选项文案、正确答案文案与题干文案正确', () => {
    expect(getOptionLabel(question, 'major', 'both')).toBe('大调')
    expect(getOptionLabel(question, 'pentatonic-minor', 'both')).toBe('小调五声（羽）')
    expect(getCorrectAnswerLabel(question, 'both')).toBe('和声小调')
    expect(getQuestionPrompt(question)).toBe('这个音阶属于什么类型？')
  })

  it('听音模式保留全部音阶选项并返回中文名称', () => {
    expect(getEarOptions(question)).toEqual(question.options)
    expect(getEarOptionLabel(question, 'harmonic-minor', 'both')).toBe('和声小调')
    expect(getEarOptionLabel(question, 'dorian', 'both')).toBe('多利亚调式')
  })
})

describe('音阶题数据记录与同步', () => {
  const now = new Date(2026, 11, 26, 10, 0, 0).getTime()

  it('记录作答后按 scale-id 模块累计并维护错题本', () => {
    const initial = createInitialState(now - 1000)
    const q = generateScaleQuestion('basic', mulberry32(606))
    const wrong = recordAnswer(initial, {
      question: q,
      answer: q.options.find((id) => id !== q.correctAnswer) ?? q.options[0],
      responseMs: 800,
      source: 'practice',
      now,
    })
    expect(wrong.totals.byModule['scale-id']).toEqual({ answered: 1, correct: 0 })
    expect(wrong.mistakes).toHaveLength(1)
    expect(wrong.mistakes[0].moduleId).toBe('scale-id')
    expect(wrong.mistakes[0].questionKey).toBe(questionKey(q))

    const right = recordAnswer(wrong, {
      question: q,
      answer: q.correctAnswer,
      responseMs: 600,
      source: 'mistake-review',
      now: now + 1000,
    })
    expect(right.totals.byModule['scale-id']).toEqual({ answered: 2, correct: 1 })
    expect(right.mistakes).toEqual([])
  })

  it('规范化与同步合并保留音阶记录且重复合并不膨胀统计', () => {
    const initial = createInitialState(now - 2000)
    const q = generateScaleQuestion('basic', mulberry32(707))
    const state = recordAnswer(initial, {
      question: q,
      answer: q.correctAnswer,
      responseMs: 500,
      source: 'practice',
      now,
    })
    const normalized = normalizeState(JSON.parse(JSON.stringify(state)))
    expect(normalized.totals.byModule['scale-id']).toEqual({ answered: 1, correct: 1 })
    expect(normalized.history).toHaveLength(1)

    let current: PracticeState = normalized
    let remote: PracticeState = normalizeState(JSON.parse(JSON.stringify(normalized)))
    for (let i = 0; i < 4; i++) {
      current = mergeStates(current, normalizeState(JSON.parse(JSON.stringify(remote))))
      remote = normalizeState(JSON.parse(JSON.stringify(current)))
    }
    expect(current.totals.byModule['scale-id']).toEqual({ answered: 1, correct: 1 })
    expect(current.totals.answered).toBe(1)
    const records: AnswerRecord[] = current.history
    expect(records).toHaveLength(1)
  })
})
