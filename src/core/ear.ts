// 听音模式选项整理：合并听感相同的三全音与等音，避免出现两个听感相同但只能选其一的选项
import type {
  ChordQualityId,
  DisplayMode,
  IntervalId,
  IntervalQuestion,
  NoteReadingQuestion,
  PitchClassId,
  Question,
  ScaleId,
} from './types'
import {
  ALLOWED_PITCH_CLASSES,
  formatPitch,
  formatPitchClass,
  parsePitchClassId,
  pitchToMidi,
} from './notes'
import { INTERVALS } from './intervals'
import { CHORDS } from './chords'
import { SCALES } from './scales'

/** 判断是否为三全音（增四度或减五度） */
export function isTritone(intervalId: string): boolean {
  return intervalId === 'A4' || intervalId === 'd5'
}

/** 听音模式下的音程名称：增四度与减五度听感相同，合并显示 */
export function getEarIntervalLabel(intervalId: string): string {
  return isTritone(intervalId) ? '增四度/减五度' : INTERVALS[intervalId as IntervalId].name
}

/** 音名对应的十二平均律音级（0..11） */
function pitchClassSemitone(id: PitchClassId): number {
  const { letter, accidental } = parsePitchClassId(id)
  return pitchToMidi({ letter, accidental, octave: 4 }) % 12
}

/** 同一音级的全部允许拼写（如 C# 与 Db），按 ALLOWED_PITCH_CLASSES 顺序排列 */
const ENHARMONIC_GROUPS: ReadonlyMap<number, readonly PitchClassId[]> = (() => {
  const groups = new Map<number, PitchClassId[]>()
  for (const id of ALLOWED_PITCH_CLASSES) {
    const semitone = pitchClassSemitone(id)
    const group = groups.get(semitone)
    if (group) {
      group.push(id)
    } else {
      groups.set(semitone, [id])
    }
  }
  return groups
})()

/** 听音模式下的音名显示：等音合并显示，如 C♯/D♭、升do/降re */
export function getEarPitchClassLabel(id: PitchClassId, mode: DisplayMode): string {
  const spellings = ENHARMONIC_GROUPS.get(pitchClassSemitone(id)) ?? [id]
  if (spellings.length <= 1) return formatPitchClass(id, mode)
  if (mode === 'both') {
    const letterText = spellings.map((spelling) => formatPitchClass(spelling, 'letter')).join('/')
    const solfegeText = spellings.map((spelling) => formatPitchClass(spelling, 'solfege')).join('/')
    return `${letterText}（${solfegeText}）`
  }
  return spellings.map((spelling) => formatPitchClass(spelling, mode)).join('/')
}

/** 听音模式音符题选项：按音级去重，等音只保留一个选项；正确音级使用题目答案作为值确保判对 */
export function getEarNoteOptions(question: NoteReadingQuestion): string[] {
  const correctSemitone = pitchClassSemitone(question.correctAnswer)
  const seen = new Set<number>()
  const options: string[] = []

  for (const id of question.options) {
    const semitone = pitchClassSemitone(id)
    if (seen.has(semitone)) continue
    seen.add(semitone)
    options.push(semitone === correctSemitone ? question.correctAnswer : id)
  }

  return options
}

/** 听音模式音程题选项：增四度与减五度合并为一个选项；正确为三全音时使用题目答案作为值确保判对 */
export function getEarIntervalOptions(question: IntervalQuestion): string[] {
  const correctIsTritone = isTritone(question.correctAnswer)
  const options: string[] = []
  let tritoneAdded = false

  for (const id of question.options) {
    if (isTritone(id)) {
      if (tritoneAdded) continue
      tritoneAdded = true
      options.push(correctIsTritone ? question.correctAnswer : id)
    } else {
      options.push(id)
    }
  }

  return options
}

/** 听音模式下的选项列表：和弦题与音阶题各类型听感不同，无需合并 */
export function getEarOptions(question: Question): string[] {
  if (question.module === 'note-reading') return getEarNoteOptions(question)
  if (question.module === 'interval-id') return getEarIntervalOptions(question)
  return question.options
}

/** 听音模式下的选项文案 */
export function getEarOptionLabel(
  question: Question,
  optionId: string,
  displayMode: DisplayMode,
): string {
  if (question.module === 'note-reading') {
    return getEarPitchClassLabel(optionId, displayMode)
  }
  if (question.module === 'interval-id') {
    return getEarIntervalLabel(optionId)
  }
  if (question.module === 'scale-id') {
    return SCALES[optionId as ScaleId].name
  }
  return CHORDS[optionId as ChordQualityId].name
}

/** 听音模式下的音程反馈解析：三全音使用合并名称 */
export function getEarIntervalSummary(question: IntervalQuestion): string {
  const def = INTERVALS[question.correctAnswer]
  return `${formatPitch(question.lower)}–${formatPitch(question.upper)}，${getEarIntervalLabel(question.correctAnswer)}，${def.semitones} 个半音`
}
