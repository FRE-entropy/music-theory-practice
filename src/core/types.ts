// 乐理练习核心类型定义：仅包含纯数据类型，不依赖任何运行环境

/** 练习模块标识 */
export type ModuleId = 'note-reading' | 'interval-id' | 'chord-id' | 'scale-id'

/** 难度等级：入门 / 进阶 / 挑战 */
export type Difficulty = 'basic' | 'intermediate' | 'advanced'

/** 谱号：高音谱号 / 低音谱号 */
export type Clef = 'treble' | 'bass'

/** 音名（不含升降号） */
export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B'

/** 升降号：-1 降号、0 还原、1 升号 */
export type Accidental = -1 | 0 | 1

/** 音名标识，如 'C'、'F#'、'Bb' */
export type PitchClassId = string

/** 音程标识 */
export type IntervalId =
  | 'm2'
  | 'M2'
  | 'm3'
  | 'M3'
  | 'P4'
  | 'A4'
  | 'd5'
  | 'P5'
  | 'm6'
  | 'M6'
  | 'm7'
  | 'M7'
  | 'P8'

/** 音名显示模式：仅音名 / 仅唱名 / 两者同时显示 */
export type DisplayMode = 'letter' | 'solfege' | 'both'

/** 音程默认播放方式：先后播放 / 同时播放 */
export type IntervalPlayback = 'sequential' | 'together'

/** 作答来源：常规练习 / 错题重练 */
export type AnswerSource = 'practice' | 'mistake-review'

/** 具体音高（科学音高记法，C4 为中央 C） */
export interface Pitch {
  letter: Letter
  accidental: Accidental
  octave: number
}

/** 音符认读题 */
export interface NoteReadingQuestion {
  module: 'note-reading'
  difficulty: Difficulty
  clef: Clef
  pitch: Pitch
  options: PitchClassId[] // 7 个选项，含正确答案
  correctAnswer: PitchClassId
}

/** 音程识别题 */
export interface IntervalQuestion {
  module: 'interval-id'
  difficulty: Difficulty
  mode: 'staff' | 'keyboard'
  clef: Clef | null // 键盘题为 null
  lower: Pitch
  upper: Pitch
  options: IntervalId[] // 该难度音程池，已打乱
  correctAnswer: IntervalId
}

/** 和弦性质标识 */
export type ChordQualityId =
  | 'major'
  | 'minor'
  | 'diminished'
  | 'augmented'
  | 'dom7'
  | 'maj7'
  | 'min7'
  | 'halfDim7'
  | 'dim7'

/** 和弦转位：0 原位、1 第一转位、2 第二转位、3 第三转位 */
export type ChordInversion = 0 | 1 | 2 | 3

/** 和弦识别题 */
export interface ChordQuestion {
  module: 'chord-id'
  difficulty: Difficulty
  mode: 'staff' | 'keyboard'
  clef: Clef | null // 键盘题为 null
  notes: Pitch[] // 由低到高排列的和弦音（已包含转位）
  quality: ChordQualityId
  inversion: ChordInversion
  options: ChordQualityId[] // 该难度和弦性质池，已打乱
  correctAnswer: ChordQualityId
}

/** 音阶与调式标识 */
export type ScaleId =
  | 'major'
  | 'natural-minor'
  | 'harmonic-minor'
  | 'melodic-minor'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'locrian'
  | 'harmonic-major'
  | 'pentatonic-major'
  | 'pentatonic-minor'
  | 'blues'
  | 'whole-tone'
  | 'chromatic'
  | 'japanese-in'
  | 'japanese-yo'

/** 音阶与调式识别题 */
export interface ScaleQuestion {
  module: 'scale-id'
  difficulty: Difficulty
  clef: Clef
  /** 主音 */
  tonic: Pitch
  /** 由主音上行一个八度的音阶音（含结束主音） */
  notes: Pitch[]
  scaleId: ScaleId
  options: ScaleId[] // 该难度音阶池，固定顺序
  correctAnswer: ScaleId
}

/** 练习题联合类型 */
export type Question = NoteReadingQuestion | IntervalQuestion | ChordQuestion | ScaleQuestion

/** 错题本条目 */
export interface MistakeItem {
  questionKey: string
  moduleId: ModuleId
  difficulty: Difficulty
  question: Question
  wrongCount: number
  firstWrongAt: number
  lastWrongAt: number
}

/** 单次答题记录 */
export interface AnswerRecord {
  id: string
  moduleId: ModuleId
  difficulty: Difficulty
  questionKey: string
  answer: string
  correct: boolean
  answeredAt: number
  responseMs: number
  source: AnswerSource
}

/** 用户设置 */
export interface Settings {
  displayMode: DisplayMode
  soundEnabled: boolean
  dailyGoal: number
  intervalPlayback: IntervalPlayback
  /** 听音题开始时是否自动播放标准音 A4 */
  autoPlayReferenceTone: boolean
}

/** 单模块累计统计 */
export interface ModuleTotals {
  answered: number
  correct: number
}

/** 单日累计统计 */
export interface DailyTotals {
  answered: number
  correct: number
}

/** 本地持久化的练习状态 */
export interface PracticeState {
  schemaVersion: 3
  updatedAt: number
  settings: Settings
  mistakes: MistakeItem[]
  history: AnswerRecord[] // 保留最近 1000 条
  totals: {
    answered: number
    correct: number
    byModule: Record<ModuleId, ModuleTotals>
    daily: Record<string, DailyTotals> // key 为本地日期 YYYY-MM-DD
  }
}
