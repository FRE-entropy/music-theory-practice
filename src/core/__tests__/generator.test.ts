import { describe, expect, it } from 'vitest'
import type {
  Clef,
  Difficulty,
  IntervalId,
  IntervalQuestion,
  MistakeItem,
  NoteReadingQuestion,
} from '../types'
import { ALLOWED_PITCH_CLASSES, NATURAL_PITCH_CLASSES, pitchClassId, pitchToMidi } from '../notes'
import { staffPosition } from '../staff'
import { INTERVALS, INTERVAL_POOLS, identifyInterval, intervalSemitones } from '../intervals'
import {
  generateIntervalQuestion,
  generateMistakeRound,
  generateNoteQuestion,
  generateQuestion,
  generateRound,
  questionKey,
  shuffle,
} from '../generator'

// 可复现的伪随机数生成器（mulberry32），用于让随机测试结果稳定可复现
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

const DIFFICULTIES: readonly Difficulty[] = ['basic', 'intermediate', 'advanced']
const CLEFS: readonly Clef[] = ['treble', 'bass']

// 各难度与谱号的音符题音域（MIDI 闭区间）
const NOTE_RANGES: Record<Difficulty, Record<Clef, readonly [number, number]>> = {
  basic: { treble: [64, 77], bass: [43, 57] }, // E4–F5 / G2–A3
  intermediate: { treble: [60, 84], bass: [40, 60] }, // C4–C6 / E2–C4
  advanced: { treble: [60, 84], bass: [40, 60] }, // C4–C6 / E2–C4
}

describe('shuffle 洗牌', () => {
  it('返回新数组、不修改原数组且元素集合不变', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8]
    const result = shuffle(input, mulberry32(42))
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(result).not.toBe(input)
    expect(result).toHaveLength(input.length)
    expect([...result].sort((a, b) => a - b)).toEqual(input)
  })

  it('相同种子结果可复现，不同种子结果不同', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8]
    expect(shuffle(input, mulberry32(1))).toEqual(shuffle(input, mulberry32(1)))
    expect(shuffle(input, mulberry32(1))).not.toEqual(shuffle(input, mulberry32(2)))
  })
})

describe('音符认读题生成', () => {
  it.each(DIFFICULTIES)('%s 难度满足谱号、音域、音名与选项规则', (difficulty) => {
    const rng = mulberry32(1000 + DIFFICULTIES.indexOf(difficulty))
    const seenClefs = new Set<Clef>()
    const minMidi: Record<Clef, number> = { treble: Infinity, bass: Infinity }
    const maxMidi: Record<Clef, number> = { treble: -Infinity, bass: -Infinity }
    const seenPitchClasses = new Set<string>()
    let hasAccidental = false
    let hasLedgerNote = false

    for (let i = 0; i < 300; i++) {
      const q = generateNoteQuestion(difficulty, rng)
      expect(q.module).toBe('note-reading')
      expect(q.difficulty).toBe(difficulty)
      expect(CLEFS).toContain(q.clef)
      seenClefs.add(q.clef)

      // 音域校验（含端点）
      const [min, max] = NOTE_RANGES[difficulty][q.clef]
      const midi = pitchToMidi(q.pitch)
      expect(midi).toBeGreaterThanOrEqual(min)
      expect(midi).toBeLessThanOrEqual(max)
      minMidi[q.clef] = Math.min(minMidi[q.clef], midi)
      maxMidi[q.clef] = Math.max(maxMidi[q.clef], midi)

      // correctAnswer 与音高一致
      const correct = pitchClassId(q.pitch)
      expect(q.correctAnswer).toBe(correct)
      seenPitchClasses.add(correct)

      if (difficulty === 'advanced') {
        // 挑战难度允许常见变化音，音名必须在 17 个允许音名内
        expect(ALLOWED_PITCH_CLASSES).toContain(correct)
        if (q.pitch.accidental !== 0) hasAccidental = true
        const position = staffPosition(q.clef, q.pitch)
        if (position < 0 || position > 8) hasLedgerNote = true
      } else {
        // 入门与进阶仅自然音
        expect(q.pitch.accidental).toBe(0)
        expect(NATURAL_PITCH_CLASSES).toContain(correct)
      }

      // 选项：7 个互不相同且包含正确答案
      expect(q.options).toHaveLength(7)
      expect(new Set(q.options).size).toBe(7)
      expect(q.options).toContain(q.correctAnswer)
      if (difficulty === 'advanced') {
        for (const option of q.options) {
          expect(ALLOWED_PITCH_CLASSES).toContain(option)
        }
      } else {
        // 入门与进阶：7 个自然音名全部出现
        expect([...q.options].sort()).toEqual([...NATURAL_PITCH_CLASSES].sort())
      }
    }

    // 两个谱号都出现，且每个谱号都能取到音域上下边界
    expect(seenClefs).toEqual(new Set(['treble', 'bass']))
    for (const clef of CLEFS) {
      const [min, max] = NOTE_RANGES[difficulty][clef]
      expect(minMidi[clef]).toBe(min)
      expect(maxMidi[clef]).toBe(max)
    }

    if (difficulty === 'advanced') {
      // 挑战难度能覆盖变化音、加线音以及全部 17 个允许音名
      expect(hasAccidental).toBe(true)
      expect(hasLedgerNote).toBe(true)
      expect(seenPitchClasses.size).toBe(17)
    }
  })

  it('入门难度边界音高恰好为 E4/F5（高音）与 G2/A3（低音）', () => {
    // 直接验证音域表常量与题面约定一致
    expect(NOTE_RANGES.basic.treble).toEqual([pitchToMidi({ letter: 'E', accidental: 0, octave: 4 }), pitchToMidi({ letter: 'F', accidental: 0, octave: 5 })])
    expect(NOTE_RANGES.basic.bass).toEqual([pitchToMidi({ letter: 'G', accidental: 0, octave: 2 }), pitchToMidi({ letter: 'A', accidental: 0, octave: 3 })])
    expect(NOTE_RANGES.intermediate.treble).toEqual([pitchToMidi({ letter: 'C', accidental: 0, octave: 4 }), pitchToMidi({ letter: 'C', accidental: 0, octave: 6 })])
    expect(NOTE_RANGES.intermediate.bass).toEqual([pitchToMidi({ letter: 'E', accidental: 0, octave: 2 }), pitchToMidi({ letter: 'C', accidental: 0, octave: 4 })])
  })

  it('同种子生成结果可复现', () => {
    const a = generateNoteQuestion('advanced', mulberry32(123))
    const b = generateNoteQuestion('advanced', mulberry32(123))
    expect(a).toEqual(b)
  })
})

describe('音程识别题生成', () => {
  it.each(DIFFICULTIES)('%s 难度满足音程池、音高约束与题型规则', (difficulty) => {
    const rng = mulberry32(2000 + DIFFICULTIES.indexOf(difficulty))
    const pool = INTERVAL_POOLS[difficulty]
    const seenIntervals = new Set<IntervalId>()
    const seenModes = new Set<'staff' | 'keyboard'>()
    const seenClefs = new Set<Clef>()
    let hasShuffledOptions = false
    let hasAccidental = false

    for (let i = 0; i < 300; i++) {
      const q = generateIntervalQuestion(difficulty, rng)
      expect(q.module).toBe('interval-id')
      expect(q.difficulty).toBe(difficulty)

      // 正确答案在对应音程池内
      expect(pool).toContain(q.correctAnswer)
      seenIntervals.add(q.correctAnswer)

      // 识别结果与构造一致，半音数与定义一致
      expect(identifyInterval(q.lower, q.upper)).toBe(q.correctAnswer)
      expect(intervalSemitones(q.lower, q.upper)).toBe(INTERVALS[q.correctAnswer].semitones)

      // 选项集合等于该难度音程池，且已打乱
      expect(q.options).toHaveLength(pool.length)
      expect(new Set(q.options).size).toBe(pool.length)
      expect([...q.options].sort()).toEqual([...pool].sort())
      expect(q.options).toContain(q.correctAnswer)
      if (q.options.join(',') !== pool.join(',')) hasShuffledOptions = true

      // 题型规则
      seenModes.add(q.mode)
      if (difficulty === 'basic') {
        expect(q.mode).toBe('staff')
      }

      if (q.mode === 'keyboard') {
        // 键盘题：无谱号，两音在 C4–C6（MIDI 60–84）
        expect(q.clef).toBeNull()
        expect(q.lower.octave).toBe(4)
        for (const pitch of [q.lower, q.upper]) {
          const midi = pitchToMidi(pitch)
          expect(midi).toBeGreaterThanOrEqual(60)
          expect(midi).toBeLessThanOrEqual(84)
        }
      } else {
        // 五线谱题：有谱号，两音位置在 [-4, 12]
        expect(q.clef).not.toBeNull()
        const clef = q.clef as Clef
        seenClefs.add(clef)
        expect([3, 4]).toContain(q.lower.octave)
        for (const pitch of [q.lower, q.upper]) {
          const position = staffPosition(clef, pitch)
          expect(position).toBeGreaterThanOrEqual(-4)
          expect(position).toBeLessThanOrEqual(12)
        }
      }

      // 音高拼写约束
      if (difficulty === 'advanced') {
        expect(ALLOWED_PITCH_CLASSES).toContain(pitchClassId(q.lower))
        expect(ALLOWED_PITCH_CLASSES).toContain(pitchClassId(q.upper))
        if (q.lower.accidental !== 0 || q.upper.accidental !== 0) hasAccidental = true
      } else {
        expect(q.lower.accidental).toBe(0)
        expect(q.upper.accidental).toBe(0)
      }
    }

    // 音程池内所有音程都出现过
    expect(seenIntervals.size).toBe(pool.length)
    // 选项确实经过打乱
    expect(hasShuffledOptions).toBe(true)

    if (difficulty === 'basic') {
      expect([...seenModes]).toEqual(['staff'])
    } else {
      expect(seenModes).toEqual(new Set(['staff', 'keyboard']))
    }

    if (difficulty === 'advanced') {
      // 挑战难度能出现增四/减五与变化音
      expect(seenIntervals.has('A4')).toBe(true)
      expect(seenIntervals.has('d5')).toBe(true)
      expect(hasAccidental).toBe(true)
    }
  })

  it('五线谱题两个谱号都会出现', () => {
    const rng = mulberry32(2500)
    const seenClefs = new Set<Clef>()
    for (let i = 0; i < 300; i++) {
      const q = generateIntervalQuestion('intermediate', rng)
      if (q.mode === 'staff' && q.clef !== null) {
        seenClefs.add(q.clef)
      }
    }
    expect(seenClefs).toEqual(new Set(['treble', 'bass']))
  })

  it('同种子生成结果可复现', () => {
    const a = generateIntervalQuestion('advanced', mulberry32(321))
    const b = generateIntervalQuestion('advanced', mulberry32(321))
    expect(a).toEqual(b)
  })
})

describe('generateQuestion 按模块分发', () => {
  it('按模块返回对应题型且同种子可复现', () => {
    const rngA = mulberry32(8000)
    const rngB = mulberry32(8000)
    for (let i = 0; i < 20; i++) {
      const note = generateQuestion('note-reading', 'basic', rngA)
      expect(note.module).toBe('note-reading')
      const interval = generateQuestion('interval-id', 'advanced', rngA)
      expect(interval.module).toBe('interval-id')
      expect(note).toEqual(generateQuestion('note-reading', 'basic', rngB))
      expect(interval).toEqual(generateQuestion('interval-id', 'advanced', rngB))
    }
  })
})

describe('generateRound 组卷', () => {
  it('各模块各难度多轮组卷长度为 10、模块与难度一致且 key 唯一', () => {
    let seed = 3000
    for (const moduleId of ['note-reading', 'interval-id'] as const) {
      for (const difficulty of DIFFICULTIES) {
        const rng = mulberry32(seed++)
        for (let roundIndex = 0; roundIndex < 50; roundIndex++) {
          const round = generateRound(moduleId, difficulty, undefined, rng)
          expect(round).toHaveLength(10)
          const keys = round.map(questionKey)
          expect(new Set(keys).size).toBe(10)
          for (const q of round) {
            expect(q.module).toBe(moduleId)
            expect(q.difficulty).toBe(difficulty)
          }
        }
      }
    }
  })

  it('count 参数控制题目数量', () => {
    const rng = mulberry32(4000)
    expect(generateRound('note-reading', 'basic', 5, rng)).toHaveLength(5)
    expect(generateRound('interval-id', 'advanced', 3, rng)).toHaveLength(3)
    expect(generateRound('note-reading', 'intermediate', 1, rng)).toHaveLength(1)
    expect(generateRound('interval-id', 'basic', 0, rng)).toHaveLength(0)
  })

  it('相同种子可复现相同组卷结果', () => {
    const a = generateRound('interval-id', 'advanced', 10, mulberry32(555))
    const b = generateRound('interval-id', 'advanced', 10, mulberry32(555))
    expect(a).toEqual(b)
  })
})

// 构造一批 key 唯一的错题，用于错题重练测试
function makeMistakes(count: number): MistakeItem[] {
  const questions = generateRound('note-reading', 'intermediate', count, mulberry32(5000))
  return questions.map((question, index) => ({
    questionKey: questionKey(question),
    moduleId: 'note-reading' as const,
    difficulty: 'intermediate' as const,
    question,
    wrongCount: index + 1,
    firstWrongAt: 1000 + index,
    lastWrongAt: 2000 + index,
  }))
}

describe('generateMistakeRound 错题重练组卷', () => {
  it('默认最多取 10 题，返回副本且不修改原数组', () => {
    const mistakes = makeMistakes(12)
    const snapshot = mistakes.map((m) => ({ ...m, question: { ...m.question } }))
    const round = generateMistakeRound(mistakes, undefined, mulberry32(6000))

    expect(round).toHaveLength(10)
    // 原数组内容与顺序保持不变
    expect(mistakes).toEqual(snapshot)
    // 返回的题目为副本，不是原错题中的对象引用
    for (const q of round) {
      expect(mistakes.some((m) => m.question === q)).toBe(false)
    }
  })

  it('题目均来自错题、互不重复且数量不超过 count', () => {
    const mistakes = makeMistakes(12)
    const validKeys = new Set(mistakes.map((m) => questionKey(m.question)))

    const round = generateMistakeRound(mistakes, 5, mulberry32(6001))
    expect(round).toHaveLength(5)
    for (const q of round) {
      expect(validKeys.has(questionKey(q))).toBe(true)
    }
    expect(new Set(round.map(questionKey)).size).toBe(5)

    // count 大于错题数时返回全部错题
    const all = generateMistakeRound(mistakes, 20, mulberry32(6002))
    expect(all).toHaveLength(12)
    expect(new Set(all.map(questionKey))).toEqual(validKeys)
  })

  it('打乱顺序、同种子可复现，空错题返回空数组', () => {
    const mistakes = makeMistakes(12)
    const originalKeys = mistakes.map((m) => m.questionKey)
    const roundA = generateMistakeRound(mistakes, 10, mulberry32(7000))
    const roundB = generateMistakeRound(mistakes, 10, mulberry32(7000))

    expect(roundA.map(questionKey)).toEqual(roundB.map(questionKey))
    // 打乱后的顺序不应恰好等于原顺序前 10 个
    expect(roundA.map(questionKey)).not.toEqual(originalKeys.slice(0, 10))
    expect(generateMistakeRound([], 10, mulberry32(1))).toEqual([])
  })
})

describe('questionKey 题目标识', () => {
  it('音符题 key 格式正确、稳定且可区分不同题', () => {
    const question: NoteReadingQuestion = {
      module: 'note-reading',
      difficulty: 'basic',
      clef: 'treble',
      pitch: { letter: 'E', accidental: 0, octave: 4 },
      options: [...NATURAL_PITCH_CLASSES],
      correctAnswer: 'E',
    }
    expect(questionKey(question)).toBe('note-reading|basic|treble|E4')
    // 同题 key 稳定
    expect(questionKey({ ...question })).toBe(questionKey(question))

    // 变化音 key
    expect(
      questionKey({
        ...question,
        difficulty: 'advanced',
        pitch: { letter: 'F', accidental: 1, octave: 4 },
        correctAnswer: 'F#',
      }),
    ).toBe('note-reading|advanced|treble|F#4')

    // 不同音高、谱号、难度 key 不同
    expect(
      questionKey({ ...question, pitch: { letter: 'F', accidental: 0, octave: 4 } }),
    ).not.toBe(questionKey(question))
    expect(questionKey({ ...question, clef: 'bass' })).not.toBe(questionKey(question))
    expect(questionKey({ ...question, difficulty: 'intermediate' })).not.toBe(
      questionKey(question),
    )
  })

  it('音程题 key 格式正确（五线谱与键盘）', () => {
    const base: IntervalQuestion = {
      module: 'interval-id',
      difficulty: 'basic',
      mode: 'staff',
      clef: 'treble',
      lower: { letter: 'C', accidental: 0, octave: 4 },
      upper: { letter: 'E', accidental: 0, octave: 4 },
      options: [...INTERVAL_POOLS.basic],
      correctAnswer: 'M3',
    }
    expect(questionKey(base)).toBe('interval-id|basic|staff|treble|C4-E4')

    // 键盘题无谱号，用 none 占位
    const keyboard: IntervalQuestion = {
      ...base,
      difficulty: 'intermediate',
      mode: 'keyboard',
      clef: null,
    }
    expect(questionKey(keyboard)).toBe('interval-id|intermediate|keyboard|none|C4-E4')

    // 不同音高、难度、题型 key 不同
    expect(
      questionKey({
        ...base,
        upper: { letter: 'F', accidental: 1, octave: 4 },
        correctAnswer: 'A4',
      }),
    ).not.toBe(questionKey(base))
    expect(
      questionKey({ ...base, lower: { letter: 'C', accidental: 0, octave: 3 } }),
    ).not.toBe(questionKey(base))
    expect(questionKey({ ...base, difficulty: 'intermediate' })).not.toBe(questionKey(base))
    expect(questionKey({ ...base, clef: 'bass' })).not.toBe(questionKey(base))
  })
})
