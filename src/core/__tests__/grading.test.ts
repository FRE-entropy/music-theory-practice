import { describe, expect, it } from 'vitest'
import type { IntervalQuestion, NoteReadingQuestion } from '../types'
import { pitchClassId } from '../notes'
import { INTERVAL_POOLS } from '../intervals'
import {
  checkAnswer,
  getCorrectAnswerLabel,
  getIntervalFeedback,
  getNoteFeedback,
  getOptionLabel,
  getQuestionPrompt,
} from '../grading'

// 构造音符题测试夹具
function makeNoteQuestion(
  pitch: NoteReadingQuestion['pitch'],
  options: string[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
): NoteReadingQuestion {
  return {
    module: 'note-reading',
    difficulty: 'basic',
    clef: 'treble',
    pitch,
    options,
    correctAnswer: pitchClassId(pitch),
  }
}

// 构造音程题测试夹具
function makeIntervalQuestion(
  intervalId: IntervalQuestion['correctAnswer'],
  lower: IntervalQuestion['lower'],
  upper: IntervalQuestion['upper'],
  options: IntervalQuestion['options'] = [...INTERVAL_POOLS.advanced],
): IntervalQuestion {
  return {
    module: 'interval-id',
    difficulty: 'advanced',
    mode: 'staff',
    clef: 'treble',
    lower,
    upper,
    options,
    correctAnswer: intervalId,
  }
}

describe('checkAnswer 判分', () => {
  it('音符题：答案严格等于正确答案才判对', () => {
    const q = makeNoteQuestion({ letter: 'F', accidental: 1, octave: 4 })
    expect(q.correctAnswer).toBe('F#')
    expect(checkAnswer(q, 'F#')).toBe(true)
    expect(checkAnswer(q, 'F')).toBe(false)
    expect(checkAnswer(q, 'Gb')).toBe(false)
    expect(checkAnswer(q, 'f#')).toBe(false)
    expect(checkAnswer(q, '')).toBe(false)
  })

  it('音程题：答案严格等于正确答案才判对', () => {
    const q = makeIntervalQuestion(
      'M3',
      { letter: 'C', accidental: 0, octave: 4 },
      { letter: 'E', accidental: 0, octave: 4 },
      [...INTERVAL_POOLS.basic],
    )
    expect(checkAnswer(q, 'M3')).toBe(true)
    expect(checkAnswer(q, 'm3')).toBe(false)
    expect(checkAnswer(q, '大三度')).toBe(false)
  })
})

describe('getNoteFeedback 音符反馈', () => {
  it('自然音反馈', () => {
    const q = makeNoteQuestion({ letter: 'E', accidental: 0, octave: 4 })
    expect(getNoteFeedback(q)).toEqual({
      pitch: { letter: 'E', accidental: 0, octave: 4 },
      pitchClass: 'E',
      letterLabel: 'E',
      solfegeLabel: 'mi',
      fullLabel: 'E（mi）',
      pitchLabel: 'E4',
      summary: 'E4（mi）',
    })
  })

  it('升号音反馈', () => {
    const q = makeNoteQuestion({ letter: 'F', accidental: 1, octave: 4 })
    expect(getNoteFeedback(q)).toEqual({
      pitch: { letter: 'F', accidental: 1, octave: 4 },
      pitchClass: 'F#',
      letterLabel: 'F♯',
      solfegeLabel: '升fa',
      fullLabel: 'F♯（升fa）',
      pitchLabel: 'F♯4',
      summary: 'F♯4（升fa）',
    })
  })

  it('降号音反馈', () => {
    const q = makeNoteQuestion({ letter: 'B', accidental: -1, octave: 3 })
    const feedback = getNoteFeedback(q)
    expect(feedback.pitchClass).toBe('Bb')
    expect(feedback.letterLabel).toBe('B♭')
    expect(feedback.solfegeLabel).toBe('降si')
    expect(feedback.fullLabel).toBe('B♭（降si）')
    expect(feedback.pitchLabel).toBe('B♭3')
    expect(feedback.summary).toBe('B♭3（降si）')
  })
})

describe('getIntervalFeedback 音程反馈', () => {
  it('自然音大三度', () => {
    const q = makeIntervalQuestion(
      'M3',
      { letter: 'C', accidental: 0, octave: 4 },
      { letter: 'E', accidental: 0, octave: 4 },
    )
    expect(getIntervalFeedback(q)).toEqual({
      intervalId: 'M3',
      name: '大三度',
      semitones: 4,
      degree: 3,
      lower: { letter: 'C', accidental: 0, octave: 4 },
      upper: { letter: 'E', accidental: 0, octave: 4 },
      lowerLabel: 'C4',
      upperLabel: 'E4',
      summary: 'C4–E4，大三度，4 个半音',
    })
  })

  it('含变化音的纯五度', () => {
    const q = makeIntervalQuestion(
      'P5',
      { letter: 'F', accidental: 1, octave: 4 },
      { letter: 'C', accidental: 1, octave: 5 },
    )
    const feedback = getIntervalFeedback(q)
    expect(feedback.intervalId).toBe('P5')
    expect(feedback.name).toBe('纯五度')
    expect(feedback.semitones).toBe(7)
    expect(feedback.degree).toBe(5)
    expect(feedback.lowerLabel).toBe('F♯4')
    expect(feedback.upperLabel).toBe('C♯5')
    expect(feedback.summary).toBe('F♯4–C♯5，纯五度，7 个半音')
  })

  it('增四度与减五度名称不同但半音数相同', () => {
    const a4 = getIntervalFeedback(
      makeIntervalQuestion(
        'A4',
        { letter: 'C', accidental: 0, octave: 4 },
        { letter: 'F', accidental: 1, octave: 4 },
      ),
    )
    expect(a4.name).toBe('增四度')
    expect(a4.semitones).toBe(6)
    expect(a4.degree).toBe(4)
    expect(a4.summary).toBe('C4–F♯4，增四度，6 个半音')

    const d5 = getIntervalFeedback(
      makeIntervalQuestion(
        'd5',
        { letter: 'B', accidental: 0, octave: 3 },
        { letter: 'F', accidental: 0, octave: 4 },
      ),
    )
    expect(d5.name).toBe('减五度')
    expect(d5.semitones).toBe(6)
    expect(d5.degree).toBe(5)
    expect(d5.summary).toBe('B3–F4，减五度，6 个半音')
  })
})

describe('getOptionLabel 选项文案', () => {
  it('音符题按三种显示模式格式化音名', () => {
    const q = makeNoteQuestion({ letter: 'F', accidental: 1, octave: 4 }, [
      'C',
      'D',
      'E',
      'F',
      'F#',
      'G',
      'A',
    ])
    expect(getOptionLabel(q, 'F#', 'letter')).toBe('F♯')
    expect(getOptionLabel(q, 'F#', 'solfege')).toBe('升fa')
    expect(getOptionLabel(q, 'F#', 'both')).toBe('F♯（升fa）')
    expect(getOptionLabel(q, 'C', 'letter')).toBe('C')
    expect(getOptionLabel(q, 'C', 'solfege')).toBe('do')
    expect(getOptionLabel(q, 'C', 'both')).toBe('C（do）')
  })

  it('音程题返回音程中文名（与显示模式无关）', () => {
    const q = makeIntervalQuestion(
      'M3',
      { letter: 'C', accidental: 0, octave: 4 },
      { letter: 'E', accidental: 0, octave: 4 },
    )
    expect(getOptionLabel(q, 'M3', 'letter')).toBe('大三度')
    expect(getOptionLabel(q, 'M3', 'solfege')).toBe('大三度')
    expect(getOptionLabel(q, 'M3', 'both')).toBe('大三度')
    expect(getOptionLabel(q, 'P8', 'both')).toBe('纯八度')
  })
})

describe('getCorrectAnswerLabel 正确答案文案', () => {
  it('音符题按显示模式格式化，不含八度', () => {
    const q = makeNoteQuestion({ letter: 'F', accidental: 1, octave: 4 })
    expect(getCorrectAnswerLabel(q, 'letter')).toBe('F♯')
    expect(getCorrectAnswerLabel(q, 'solfege')).toBe('升fa')
    expect(getCorrectAnswerLabel(q, 'both')).toBe('F♯（升fa）')

    const natural = makeNoteQuestion({ letter: 'E', accidental: 0, octave: 4 })
    expect(getCorrectAnswerLabel(natural, 'letter')).toBe('E')
    expect(getCorrectAnswerLabel(natural, 'solfege')).toBe('mi')
    expect(getCorrectAnswerLabel(natural, 'both')).toBe('E（mi）')
  })

  it('音程题返回音程中文名（与显示模式无关）', () => {
    const q = makeIntervalQuestion(
      'm6',
      { letter: 'E', accidental: 0, octave: 4 },
      { letter: 'C', accidental: 0, octave: 5 },
    )
    expect(getCorrectAnswerLabel(q, 'letter')).toBe('小六度')
    expect(getCorrectAnswerLabel(q, 'solfege')).toBe('小六度')
    expect(getCorrectAnswerLabel(q, 'both')).toBe('小六度')
  })
})

describe('getQuestionPrompt 题干文案', () => {
  it('音符题与音程题题干文案固定', () => {
    const note = makeNoteQuestion({ letter: 'E', accidental: 0, octave: 4 })
    const interval = makeIntervalQuestion(
      'M3',
      { letter: 'C', accidental: 0, octave: 4 },
      { letter: 'E', accidental: 0, octave: 4 },
    )
    expect(getQuestionPrompt(note)).toBe('这个音的音名是？')
    expect(getQuestionPrompt(interval)).toBe('这两个音构成什么音程？')
  })
})
