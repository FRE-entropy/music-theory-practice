// 听音模式选项整理测试：等音与三全音合并、合并项判分与文案
import { describe, expect, it } from 'vitest'
import type { IntervalQuestion, NoteReadingQuestion } from '../types'
import { checkAnswer } from '../grading'
import {
  getEarIntervalLabel,
  getEarIntervalOptions,
  getEarIntervalSummary,
  getEarNoteOptions,
  getEarOptionLabel,
  getEarOptions,
  getEarPitchClassLabel,
  isTritone,
} from '../ear'

const intervalBase: IntervalQuestion = {
  module: 'interval-id',
  difficulty: 'advanced',
  mode: 'staff',
  clef: 'treble',
  lower: { letter: 'F', accidental: 0, octave: 4 },
  upper: { letter: 'B', accidental: 0, octave: 4 },
  options: ['A4', 'd5', 'P5', 'M3'],
  correctAnswer: 'A4',
}

const noteBase: NoteReadingQuestion = {
  module: 'note-reading',
  difficulty: 'advanced',
  clef: 'treble',
  pitch: { letter: 'F', accidental: 1, octave: 4 },
  options: ['F#', 'Gb', 'C', 'D'],
  correctAnswer: 'F#',
}

describe('听音模式音程选项', () => {
  it('增四度与减五度合并为一个选项，并保留正确选项的判定', () => {
    const options = getEarOptions(intervalBase)
    expect(options).toEqual(['A4', 'P5', 'M3'])
    expect(checkAnswer(intervalBase, options[0])).toBe(true)
    expect(getEarOptionLabel(intervalBase, 'A4', 'both')).toBe('增四度/减五度')
    expect(getEarOptionLabel(intervalBase, 'd5', 'both')).toBe('增四度/减五度')
    expect(getEarOptionLabel(intervalBase, 'P5', 'both')).toBe('纯五度')
  })

  it('正确答案为减五度时，合并选项的值随正确答案变化，选中判对', () => {
    const question: IntervalQuestion = {
      ...intervalBase,
      correctAnswer: 'd5',
      options: ['A4', 'd5', 'P5'],
    }
    const options = getEarOptions(question)
    expect(options).toEqual(['d5', 'P5'])
    expect(checkAnswer(question, options[0])).toBe(true)
    expect(getEarOptionLabel(question, options[0], 'letter')).toBe('增四度/减五度')
  })

  it('正确答案不是三全音时，合并项作为干扰项只出现一次且判错', () => {
    const question: IntervalQuestion = {
      ...intervalBase,
      correctAnswer: 'P5',
      options: ['A4', 'd5', 'P5', 'M3'],
    }
    const options = getEarOptions(question)
    expect(options).toEqual(['A4', 'P5', 'M3'])
    expect(options.filter((id) => isTritone(id))).toHaveLength(1)
    expect(checkAnswer(question, 'A4')).toBe(false)
  })

  it('三全音反馈解析使用合并名称', () => {
    expect(getEarIntervalSummary(intervalBase)).toBe('F4–B4，增四度/减五度，6 个半音')
    expect(getEarIntervalLabel('A4')).toBe('增四度/减五度')
    expect(getEarIntervalLabel('d5')).toBe('增四度/减五度')
    expect(getEarIntervalLabel('P5')).toBe('纯五度')
  })

  it('getEarIntervalOptions 保持非三全音选项的原有顺序', () => {
    const question: IntervalQuestion = {
      ...intervalBase,
      correctAnswer: 'P5',
      options: ['P5', 'm3', 'd5', 'M7', 'A4'],
    }
    expect(getEarIntervalOptions(question)).toEqual(['P5', 'm3', 'd5', 'M7'])
  })
})

describe('听音模式音名选项', () => {
  it('等音（如 F# 与 Gb）合并为一个选项，并保留正确选项的判定', () => {
    const options = getEarOptions(noteBase)
    expect(options).toEqual(['F#', 'C', 'D'])
    expect(checkAnswer(noteBase, options[0])).toBe(true)
    expect(getEarOptionLabel(noteBase, 'F#', 'letter')).toBe('F♯/G♭')
    expect(getEarOptionLabel(noteBase, 'Gb', 'letter')).toBe('F♯/G♭')
    expect(getEarOptionLabel(noteBase, 'F#', 'solfege')).toBe('升fa/降sol')
    expect(getEarOptionLabel(noteBase, 'F#', 'both')).toBe('F♯/G♭（升fa/降sol）')
  })

  it('正确答案为降号拼写时，合并选项的值随正确答案变化，选中判对', () => {
    const question: NoteReadingQuestion = {
      ...noteBase,
      pitch: { letter: 'G', accidental: -1, octave: 4 },
      correctAnswer: 'Gb',
      options: ['F#', 'Gb', 'C'],
    }
    const options = getEarOptions(question)
    expect(options).toEqual(['Gb', 'C'])
    expect(checkAnswer(question, options[0])).toBe(true)
  })

  it('自然音选项保持原样，等音干扰项只出现一次', () => {
    const question: NoteReadingQuestion = {
      ...noteBase,
      pitch: { letter: 'C', accidental: 0, octave: 4 },
      correctAnswer: 'C',
      options: ['C#', 'Db', 'C', 'E'],
    }
    const options = getEarOptions(question)
    expect(options).toEqual(['C#', 'C', 'E'])
    expect(checkAnswer(question, options[1])).toBe(true)
    expect(checkAnswer(question, options[0])).toBe(false)
    expect(getEarOptionLabel(question, 'C', 'letter')).toBe('C')
    expect(getEarOptionLabel(question, 'C', 'solfege')).toBe('do')
    expect(getEarOptionLabel(question, 'C', 'both')).toBe('C（do）')
  })

  it('getEarNoteOptions 仅按音级去重，不改变选项数量之外的内容', () => {
    expect(getEarNoteOptions(noteBase)).toEqual(['F#', 'C', 'D'])
    expect(getEarPitchClassLabel('Db', 'letter')).toBe('C♯/D♭')
    expect(getEarPitchClassLabel('A#', 'solfege')).toBe('升la/降si')
  })
})
