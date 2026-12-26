// 判分与答题反馈：答案校验、音符/音程反馈信息与选项文案（纯逻辑）
import type {
  ChordInversion,
  ChordQuestion,
  ChordQualityId,
  DisplayMode,
  IntervalId,
  IntervalQuestion,
  NoteReadingQuestion,
  Pitch,
  PitchClassId,
  Question,
  ScaleId,
  ScaleQuestion,
} from './types'
import { formatPitch, formatPitchClass, pitchClassId } from './notes'
import { INTERVALS } from './intervals'
import { CHORDS, getChordInversionLabel } from './chords'
import { SCALES } from './scales'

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

/** 和弦题反馈信息 */
export interface ChordFeedback {
  quality: ChordQualityId
  name: string // 如 大三和弦
  inversion: ChordInversion
  inversionLabel: string // 如 原位、第一转位（六和弦）
  notes: Pitch[]
  noteLabels: string[] // 如 ['C4', 'E4', 'G4']
  summary: string // 如 C4–E4–G4，大三和弦，原位
}

/** 生成和弦题反馈信息 */
export function getChordFeedback(question: ChordQuestion): ChordFeedback {
  const def = CHORDS[question.quality]
  const inversionLabel = getChordInversionLabel(question.quality, question.inversion)
  const noteLabels = question.notes.map(formatPitch)

  return {
    quality: question.quality,
    name: def.name,
    inversion: question.inversion,
    inversionLabel,
    notes: question.notes,
    noteLabels,
    summary: `${noteLabels.join('–')}，${def.name}，${inversionLabel}`,
  }
}

/** 音阶题反馈信息 */
export interface ScaleFeedback {
  scaleId: ScaleId
  name: string // 如 和声小调
  tonic: Pitch
  tonicLabel: string // 如 C4
  notes: Pitch[]
  noteLabels: string[] // 如 ['C4', 'D4', ...]
  summary: string // 如 和声小调（主音 C4）
}

/** 生成音阶题反馈信息 */
export function getScaleFeedback(question: ScaleQuestion): ScaleFeedback {
  const def = SCALES[question.scaleId]
  const tonicLabel = formatPitch(question.tonic)
  const noteLabels = question.notes.map(formatPitch)

  return {
    scaleId: question.scaleId,
    name: def.name,
    tonic: question.tonic,
    tonicLabel,
    notes: question.notes,
    noteLabels,
    summary: `${def.name}（主音 ${tonicLabel}）`,
  }
}

/** 选项显示文本：音符题按显示模式格式化音名；音程题、和弦题与音阶题返回中文名称 */
export function getOptionLabel(question: Question, optionId: string, displayMode: DisplayMode): string {
  if (question.module === 'note-reading') {
    return formatPitchClass(optionId, displayMode)
  }
  if (question.module === 'interval-id') {
    return INTERVALS[optionId as IntervalId].name
  }
  if (question.module === 'scale-id') {
    return SCALES[optionId as ScaleId].name
  }
  return CHORDS[optionId as ChordQualityId].name
}

/** 正确答案的显示文本（不含八度，用于反馈/错题本） */
export function getCorrectAnswerLabel(question: Question, displayMode: DisplayMode): string {
  if (question.module === 'note-reading') {
    return formatPitchClass(question.correctAnswer, displayMode)
  }
  if (question.module === 'interval-id') {
    return INTERVALS[question.correctAnswer].name
  }
  if (question.module === 'scale-id') {
    return SCALES[question.correctAnswer].name
  }
  return CHORDS[question.correctAnswer].name
}

/** 题干文案 */
export function getQuestionPrompt(question: Question): string {
  if (question.module === 'note-reading') return '这个音的音名是？'
  if (question.module === 'interval-id') return '这两个音构成什么音程？'
  if (question.module === 'chord-id') return '这个和弦是什么类型？'
  return '这个音阶属于什么类型？'
}
