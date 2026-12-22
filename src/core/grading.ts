// 判分与答题反馈：答案校验、音符/音程反馈信息与选项文案（纯逻辑）
import type {
  DisplayMode,
  IntervalId,
  IntervalQuestion,
  NoteReadingQuestion,
  Pitch,
  PitchClassId,
  Question,
} from './types'
import { formatPitch, formatPitchClass, pitchClassId } from './notes'
import { INTERVALS } from './intervals'

/** 判断答案是否正确：与正确答案严格相等 */
export function checkAnswer(question: Question, answer: string): boolean {
  return answer === question.correctAnswer
}

/** 音符题反馈信息 */
export interface NoteFeedback {
  pitch: Pitch
  pitchClass: PitchClassId
  letterLabel: string // 如 F♯
  solfegeLabel: string // 如 升fa
  fullLabel: string // 如 F♯（升fa）
  pitchLabel: string // 如 F♯4
  summary: string // 如 F♯4（升fa）
}

/** 生成音符题反馈信息 */
export function getNoteFeedback(question: NoteReadingQuestion): NoteFeedback {
  const { pitch } = question
  const pitchClass = pitchClassId(pitch)
  const letterLabel = formatPitchClass(pitchClass, 'letter')
  const solfegeLabel = formatPitchClass(pitchClass, 'solfege')
  const fullLabel = formatPitchClass(pitchClass, 'both')
  const pitchLabel = formatPitch(pitch)

  return {
    pitch,
    pitchClass,
    letterLabel,
    solfegeLabel,
    fullLabel,
    pitchLabel,
    summary: `${pitchLabel}（${solfegeLabel}）`,
  }
}

/** 音程题反馈信息 */
export interface IntervalFeedback {
  intervalId: IntervalId
  name: string // 如 大三度
  semitones: number // 如 4
  degree: number // 如 3
  lower: Pitch
  upper: Pitch
  lowerLabel: string // 如 C4
  upperLabel: string // 如 E4
  summary: string // 如 C4–E4，大三度，4 个半音
}

/** 生成音程题反馈信息 */
export function getIntervalFeedback(question: IntervalQuestion): IntervalFeedback {
  const intervalId = question.correctAnswer
  const def = INTERVALS[intervalId]
  const lowerLabel = formatPitch(question.lower)
  const upperLabel = formatPitch(question.upper)

  return {
    intervalId,
    name: def.name,
    semitones: def.semitones,
    degree: def.degree,
    lower: question.lower,
    upper: question.upper,
    lowerLabel,
    upperLabel,
    summary: `${lowerLabel}–${upperLabel}，${def.name}，${def.semitones} 个半音`,
  }
}

/** 选项显示文本：音符题按显示模式格式化音名；音程题返回音程中文名 */
export function getOptionLabel(question: Question, optionId: string, displayMode: DisplayMode): string {
  if (question.module === 'note-reading') {
    return formatPitchClass(optionId, displayMode)
  }
  return INTERVALS[optionId as IntervalId].name
}

/** 正确答案的显示文本（不含八度，用于反馈/错题本） */
export function getCorrectAnswerLabel(question: Question, displayMode: DisplayMode): string {
  if (question.module === 'note-reading') {
    return formatPitchClass(question.correctAnswer, displayMode)
  }
  return INTERVALS[question.correctAnswer].name
}

/** 题干文案 */
export function getQuestionPrompt(question: Question): string {
  return question.module === 'note-reading' ? '这个音的音名是？' : '这两个音构成什么音程？'
}
