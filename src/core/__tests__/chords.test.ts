import { describe, expect, it } from 'vitest'
import type { ChordQuestion, Difficulty } from '../types'
import { pitchToMidi } from '../notes'
import { staffPosition } from '../staff'
import {
  CHORDS,
  CHORD_QUALITY_POOLS,
  buildChordPitches,
  getChordInversionLabel,
} from '../chords'
import {
  generateChordQuestion,
  generateRound,
  questionKey,
} from '../generator'
import {
  checkAnswer,
  getChordFeedback,
  getCorrectAnswerLabel,
  getOptionLabel,
  getQuestionPrompt,
} from '../grading'
import { getEarOptionLabel, getEarOptions } from '../ear'
import { createInitialState } from '../../data/repository'
import { recordAnswer } from '../../data/progress'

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

const DIFFICULTIES: readonly Difficulty[] = ['basic', 'intermediate', 'advanced']

describe('和弦构造与命名', () => {
  it('大三和弦原位与第一转位音高正确', () => {
    expect(buildChordPitches({ letter: 'C', accidental: 0, octave: 4 }, 'major', 0)).toEqual([
      { letter: 'C', accidental: 0, octave: 4 },
      { letter: 'E', accidental: 0, octave: 4 },
      { letter: 'G', accidental: 0, octave: 4 },
    ])
    expect(buildChordPitches({ letter: 'C', accidental: 0, octave: 4 }, 'major', 1)).toEqual([
      { letter: 'E', accidental: 0, octave: 4 },
      { letter: 'G', accidental: 0, octave: 4 },
      { letter: 'C', accidental: 0, octave: 5 },
    ])
  })

  it('小七和弦与减七和弦拼写正确', () => {
    expect(buildChordPitches({ letter: 'A', accidental: 0, octave: 3 }, 'min7', 0)).toEqual([
      { letter: 'A', accidental: 0, octave: 3 },
      { letter: 'C', accidental: 0, octave: 4 },
      { letter: 'E', accidental: 0, octave: 4 },
      { letter: 'G', accidental: 0, octave: 4 },
    ])
    // B 为根音的减七和弦可以全部用单升降号拼写
    expect(buildChordPitches({ letter: 'B', accidental: 0, octave: 3 }, 'dim7', 0)).toEqual([
      { letter: 'B', accidental: 0, octave: 3 },
      { letter: 'D', accidental: 0, octave: 4 },
      { letter: 'F', accidental: 0, octave: 4 },
      { letter: 'A', accidental: -1, octave: 4 },
    ])
  })

  it('需要重升/重降时抛出错误', () => {
    // C 减七和弦的七音为 B𝄫，超出单升降号范围
    expect(() =>
      buildChordPitches({ letter: 'C', accidental: 0, octave: 4 }, 'dim7', 0),
    ).toThrow()
    expect(() =>
      buildChordPitches({ letter: 'C', accidental: 0, octave: 4 }, 'major', 3 as never),
    ).toThrow()
  })

  it('转位名称包含数字低音名称', () => {
    expect(getChordInversionLabel('major', 0)).toBe('原位')
    expect(getChordInversionLabel('major', 1)).toBe('第一转位（六和弦）')
    expect(getChordInversionLabel('major', 2)).toBe('第二转位（四六和弦）')
    expect(getChordInversionLabel('dom7', 1)).toBe('第一转位（五六和弦）')
    expect(getChordInversionLabel('dom7', 3)).toBe('第三转位（二和弦）')
  })
})

describe('和弦识别题生成', () => {
  it.each(DIFFICULTIES)('%s 难度满足和弦、范围、选项与转位规则', (difficulty) => {
    const rng = mulberry32(2000 + DIFFICULTIES.indexOf(difficulty))
    const pool = CHORD_QUALITY_POOLS[difficulty]
    const seenQualities = new Set<string>()
    const seenModes = new Set<string>()

    for (let i = 0; i < 200; i++) {
      const q = generateChordQuestion(difficulty, rng)
      expect(q.module).toBe('chord-id')
      expect(q.difficulty).toBe(difficulty)
      expect(pool).toContain(q.correctAnswer)
      expect(q.quality).toBe(q.correctAnswer)
      expect(q.options).toHaveLength(pool.length)
      expect(new Set(q.options).size).toBe(pool.length)
      expect(q.options).toContain(q.correctAnswer)
      seenQualities.add(q.quality)
      seenModes.add(q.mode)

      const def = CHORDS[q.quality]
      expect(q.notes).toHaveLength(def.semitones.length)
      expect(q.inversion).toBeGreaterThanOrEqual(0)
      expect(q.inversion).toBeLessThan(def.semitones.length)
      if (difficulty === 'basic') {
        expect(q.mode).toBe('staff')
        expect(q.inversion).toBe(0)
        expect(['major', 'minor']).toContain(q.quality)
      }
      if (def.isSeventh) {
        expect(difficulty).toBe('advanced')
      }

      // 音符由低到高排列
      for (let j = 1; j < q.notes.length; j++) {
        expect(pitchToMidi(q.notes[j])).toBeGreaterThan(pitchToMidi(q.notes[j - 1]))
      }

      if (q.mode === 'staff') {
        expect(q.clef).not.toBeNull()
        for (const note of q.notes) {
          const position = staffPosition(q.clef!, note)
          expect(position).toBeGreaterThanOrEqual(-4)
          expect(position).toBeLessThanOrEqual(12)
        }
      } else {
        expect(q.clef).toBeNull()
        for (const note of q.notes) {
          const midi = pitchToMidi(note)
          expect(midi).toBeGreaterThanOrEqual(60)
          expect(midi).toBeLessThanOrEqual(84)
        }
      }

      // 同一题重复计算 questionKey 稳定
      expect(questionKey(q)).toBe(questionKey(q))
    }

    // 各难度都会出现全部性质；进阶与挑战同时出现谱面与键盘题
    expect(seenQualities.size).toBeGreaterThanOrEqual(Math.min(pool.length, 2))
    if (difficulty !== 'basic') {
      expect(seenModes).toEqual(new Set(['staff', 'keyboard']))
    } else {
      expect(seenModes).toEqual(new Set(['staff']))
    }
  })

  it('generateRound 可为和弦模块生成 10 道不重复的题', () => {
    const rng = mulberry32(99)
    const round = generateRound('chord-id', 'basic', 10, rng)
    expect(round).toHaveLength(10)
    expect(round.every((q) => q.module === 'chord-id')).toBe(true)
    expect(new Set(round.map(questionKey)).size).toBe(10)
  })
})

describe('和弦题判分与反馈', () => {
  const question: ChordQuestion = {
    module: 'chord-id',
    difficulty: 'basic',
    mode: 'staff',
    clef: 'treble',
    notes: [
      { letter: 'C', accidental: 0, octave: 4 },
      { letter: 'E', accidental: 0, octave: 4 },
      { letter: 'G', accidental: 0, octave: 4 },
    ],
    quality: 'major',
    inversion: 0,
    options: ['major', 'minor'],
    correctAnswer: 'major',
  }

  it('答案严格等于和弦性质才判对', () => {
    expect(checkAnswer(question, 'major')).toBe(true)
    expect(checkAnswer(question, 'minor')).toBe(false)
    expect(checkAnswer(question, '大三和弦')).toBe(false)
  })

  it('反馈包含和弦音、性质与转位', () => {
    expect(getChordFeedback(question)).toEqual({
      quality: 'major',
      name: '大三和弦',
      inversion: 0,
      inversionLabel: '原位',
      notes: question.notes,
      noteLabels: ['C4', 'E4', 'G4'],
      summary: 'C4–E4–G4，大三和弦，原位',
    })
  })

  it('选项、正确答案与题干文案', () => {
    expect(getOptionLabel(question, 'major', 'letter')).toBe('大三和弦')
    expect(getOptionLabel(question, 'minor', 'both')).toBe('小三和弦')
    expect(getCorrectAnswerLabel(question, 'both')).toBe('大三和弦')
    expect(getQuestionPrompt(question)).toBe('这个和弦是什么类型？')
  })

  it('听音模式选项保持原样并返回和弦名称', () => {
    expect(getEarOptions(question)).toEqual(['major', 'minor'])
    expect(getEarOptionLabel(question, 'major', 'both')).toBe('大三和弦')
    expect(getEarOptionLabel(question, 'minor', 'both')).toBe('小三和弦')
  })
})

describe('和弦题计入学习统计', () => {
  it('记录作答后按 chord-id 模块累计并写入错题本', () => {
    const question: ChordQuestion = {
      module: 'chord-id',
      difficulty: 'intermediate',
      mode: 'keyboard',
      clef: null,
      notes: [
        { letter: 'E', accidental: 0, octave: 4 },
        { letter: 'G', accidental: 0, octave: 4 },
        { letter: 'C', accidental: 0, octave: 5 },
      ],
      quality: 'major',
      inversion: 1,
      options: ['major', 'minor', 'diminished', 'augmented'],
      correctAnswer: 'major',
    }
    const initial = createInitialState(1000)
    const wrong = recordAnswer(initial, {
      question,
      answer: 'minor',
      responseMs: 800,
      source: 'practice',
      now: 2000,
    })
    expect(wrong.totals.byModule['chord-id']).toEqual({ answered: 1, correct: 0 })
    expect(wrong.totals.byModule['note-reading']).toEqual({ answered: 0, correct: 0 })
    expect(wrong.mistakes).toHaveLength(1)
    expect(wrong.mistakes[0].moduleId).toBe('chord-id')
    expect(wrong.mistakes[0].question).toEqual(question)

    const right = recordAnswer(wrong, {
      question,
      answer: 'major',
      responseMs: 700,
      source: 'mistake-review',
      now: 3000,
    })
    expect(right.totals.byModule['chord-id']).toEqual({ answered: 2, correct: 1 })
    expect(right.mistakes).toEqual([])
  })
})
