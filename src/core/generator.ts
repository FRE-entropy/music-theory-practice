// 题目生成器：按模块与难度生成随机题目、组卷与错题重练组卷（纯逻辑，不依赖 DOM/React）
import type {
  ChordInversion,
  ChordQuestion,
  ChordQualityId,
  Clef,
  Difficulty,
  IntervalId,
  IntervalQuestion,
  MistakeItem,
  ModuleId,
  NoteReadingQuestion,
  Pitch,
  PitchClassId,
  Question,
  ScaleId,
  ScaleQuestion,
} from './types'
import {
  ALLOWED_PITCH_CLASSES,
  NATURAL_PITCH_CLASSES,
  PITCH_CLASS_OPTION_ORDER,
  parsePitchClassId,
  pitchClassId,
  pitchToMidi,
} from './notes'
import { staffPosition } from './staff'
import { INTERVAL_IDS, INTERVAL_POOLS, buildIntervalPitch, identifyInterval } from './intervals'
import {
  CHORDS,
  CHORD_QUALITIES,
  CHORD_QUALITY_POOLS,
  SEVENTH_INVERSIONS,
  TRIAD_INVERSIONS,
  buildChordPitches,
} from './chords'
import { SCALE_IDS, SCALE_POOLS, buildScalePitches } from './scales'
import type {
  ChordCustomConfig,
  CustomConfig,
  IntervalCustomConfig,
  NoteCustomConfig,
  ScaleCustomConfig,
} from './custom'
import { getCustomQuestionDifficulty } from './custom'

/** 可选谱号列表 */
const CLEFS: readonly Clef[] = ['treble', 'bass']

/** 可选音程题型列表 */
const INTERVAL_MODES: readonly ('staff' | 'keyboard')[] = ['staff', 'keyboard']

/** 自然音名集合（入门/进阶仅使用自然音） */
const NATURAL_PITCH_CLASS_SET: ReadonlySet<PitchClassId> = new Set(NATURAL_PITCH_CLASSES)

/** 全部允许音名集合（挑战难度使用） */
const ALLOWED_PITCH_CLASS_SET: ReadonlySet<PitchClassId> = new Set(ALLOWED_PITCH_CLASSES)

/** 音符题音域（MIDI 闭区间）：basic 高音 E4–F5 / 低音 G2–A3；intermediate 与 advanced 高音 C4–C6 / 低音 E2–C4 */
const NOTE_RANGES: Record<Difficulty, Record<Clef, readonly [number, number]>> = {
  basic: { treble: [64, 77], bass: [43, 57] },
  intermediate: { treble: [60, 84], bass: [40, 60] },
  advanced: { treble: [60, 84], bass: [40, 60] },
}

/** 五线谱题两音允许的位置范围（最多上下两条加线） */
const STAFF_MIN_POSITION = -4
const STAFF_MAX_POSITION = 12

/** 键盘题两音允许的 MIDI 范围（C4–C6） */
const KEYBOARD_MIN_MIDI = 60
const KEYBOARD_MAX_MIDI = 84

/** 组卷时单题用于去重的最大尝试次数 */
const ROUND_MAX_ATTEMPTS = 200

/** Fisher–Yates 洗牌，返回新数组且不修改原数组 */
export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)))
    const temp = result[i]
    result[i] = result[j]
    result[j] = temp
  }
  return result
}

/** 从非空数组中按随机数取出一项 */
function pickOne<T>(items: readonly T[], rng: () => number): T {
  const index = Math.min(items.length - 1, Math.floor(rng() * items.length))
  return items[index]
}

/** 题目标识签名，用于错题本去重与同轮去重 */
export function questionKey(question: Question): string {
  if (question.module === 'note-reading') {
    return `note-reading|${question.difficulty}|${question.clef}|${pitchClassId(question.pitch)}${question.pitch.octave}`
  }
  if (question.module === 'interval-id') {
    return `interval-id|${question.difficulty}|${question.mode}|${question.clef ?? 'none'}|${pitchClassId(question.lower)}${question.lower.octave}-${pitchClassId(question.upper)}${question.upper.octave}`
  }
  if (question.module === 'scale-id') {
    return `scale-id|${question.difficulty}|${question.clef}|${question.scaleId}|${pitchClassId(question.tonic)}${question.tonic.octave}`
  }
  const notesKey = question.notes
    .map((pitch) => `${pitchClassId(pitch)}${pitch.octave}`)
    .join('-')
  return `chord-id|${question.difficulty}|${question.mode}|${question.clef ?? 'none'}|${question.quality}|${question.inversion}|${notesKey}`
}

/** 枚举指定谱号、MIDI 音域与音名集合内的全部合法音高 */
function enumerateNotePitchesInRange(
  minMidi: number,
  maxMidi: number,
  pitchClasses: readonly PitchClassId[],
): Pitch[] {
  const pitches: Pitch[] = []

  for (const id of pitchClasses) {
    const { letter, accidental } = parsePitchClassId(id)
    // 遍历足够宽的八度范围，用 MIDI 判断是否落在音域内
    for (let octave = 0; octave <= 8; octave++) {
      const pitch: Pitch = { letter, accidental, octave }
      const midi = pitchToMidi(pitch)
      if (midi >= minMidi && midi <= maxMidi) {
        pitches.push(pitch)
      }
    }
  }

  return pitches
}

/** 枚举指定难度与谱号音域内的全部合法音高 */
function enumerateNotePitches(difficulty: Difficulty, clef: Clef): Pitch[] {
  const [minMidi, maxMidi] = NOTE_RANGES[difficulty][clef]
  // 入门与进阶仅自然音；挑战允许全部 17 个常见音名
  const pitchClasses = difficulty === 'advanced' ? ALLOWED_PITCH_CLASSES : NATURAL_PITCH_CLASSES
  return enumerateNotePitchesInRange(minMidi, maxMidi, pitchClasses)
}

/** 生成固定顺序的音名选项：自然音 7 项或含变化音的 17 项 */
function buildNoteOptions(includeAccidentals: boolean): PitchClassId[] {
  return includeAccidentals ? [...PITCH_CLASS_OPTION_ORDER] : [...NATURAL_PITCH_CLASSES]
}

/** 生成一道音符认读题 */
export function generateNoteQuestion(
  difficulty: Difficulty,
  rng: () => number = Math.random,
): NoteReadingQuestion {
  const clef = pickOne(CLEFS, rng)
  // 先枚举合法候选再随机选取，避免盲目重试
  const candidates = enumerateNotePitches(difficulty, clef)
  const pitch = pickOne(candidates, rng)
  const correctAnswer = pitchClassId(pitch)

  return {
    module: 'note-reading',
    difficulty,
    clef,
    pitch,
    options: buildNoteOptions(difficulty === 'advanced'),
    correctAnswer,
  }
}

/** 音程题候选项 */
interface IntervalCandidate {
  lower: Pitch
  upper: Pitch
  intervalId: IntervalId
  mode: 'staff' | 'keyboard'
  clef: Clef | null
}

/** 枚举指定音程池、变音范围、题型与谱号下的全部合法音程组合 */
function enumerateIntervalCandidatesFor(
  pool: readonly IntervalId[],
  includeAccidentals: boolean,
  mode: 'staff' | 'keyboard',
  clef: Clef | null,
): IntervalCandidate[] {
  // 不含变化音时两音都必须为自然音；含变化音时两音音名需在允许集合内
  const allowedPitchClasses = includeAccidentals
    ? ALLOWED_PITCH_CLASS_SET
    : NATURAL_PITCH_CLASS_SET
  const rootPitchClasses = includeAccidentals ? ALLOWED_PITCH_CLASSES : NATURAL_PITCH_CLASSES
  // 五线谱题根音八度取 3 或 4；键盘题根音固定第 4 八度
  const rootOctaves = mode === 'keyboard' ? [4] : [3, 4]
  const candidates: IntervalCandidate[] = []

  for (const intervalId of pool) {
    for (const rootId of rootPitchClasses) {
      const { letter, accidental } = parsePitchClassId(rootId)
      for (const octave of rootOctaves) {
        const lower: Pitch = { letter, accidental, octave }
        let upper: Pitch
        try {
          upper = buildIntervalPitch(lower, intervalId)
        } catch {
          // 所需升降号超出范围，跳过该组合
          continue
        }
        // 目标音名必须在允许集合内
        if (!allowedPitchClasses.has(pitchClassId(upper))) continue
        // 保证构造结果可被识别为同一音程
        if (identifyInterval(lower, upper) !== intervalId) continue

        if (mode === 'keyboard') {
          // 键盘题两音 MIDI 都在 C4–C6 内
          const lowerMidi = pitchToMidi(lower)
          const upperMidi = pitchToMidi(upper)
          if (lowerMidi < KEYBOARD_MIN_MIDI || lowerMidi > KEYBOARD_MAX_MIDI) continue
          if (upperMidi < KEYBOARD_MIN_MIDI || upperMidi > KEYBOARD_MAX_MIDI) continue
        } else if (clef !== null) {
          // 五线谱题两音位置都在 [-4, 12] 内
          const lowerPosition = staffPosition(clef, lower)
          const upperPosition = staffPosition(clef, upper)
          if (lowerPosition < STAFF_MIN_POSITION || lowerPosition > STAFF_MAX_POSITION) continue
          if (upperPosition < STAFF_MIN_POSITION || upperPosition > STAFF_MAX_POSITION) continue
        }

        candidates.push({ lower, upper, intervalId, mode, clef })
      }
    }
  }

  return candidates
}

/** 枚举指定难度、题型与谱号下的全部合法音程组合 */
function enumerateIntervalCandidates(
  difficulty: Difficulty,
  mode: 'staff' | 'keyboard',
  clef: Clef | null,
): IntervalCandidate[] {
  return enumerateIntervalCandidatesFor(
    INTERVAL_POOLS[difficulty],
    difficulty === 'advanced',
    mode,
    clef,
  )
}

/** 生成一道音程识别题 */
export function generateIntervalQuestion(
  difficulty: Difficulty,
  rng: () => number = Math.random,
): IntervalQuestion {
  // 入门仅五线谱；进阶与挑战在五线谱与键盘间各 50% 随机
  const mode = difficulty === 'basic' ? 'staff' : pickOne(INTERVAL_MODES, rng)
  const clef = mode === 'staff' ? pickOne(CLEFS, rng) : null
  // 先枚举合法候选组合再随机选取，避免盲目重试
  const candidates = enumerateIntervalCandidates(difficulty, mode, clef)
  const candidate = pickOne(candidates, rng)

  return {
    module: 'interval-id',
    difficulty,
    mode,
    clef: candidate.clef,
    lower: candidate.lower,
    upper: candidate.upper,
    options: [...INTERVAL_POOLS[difficulty]],
    correctAnswer: candidate.intervalId,
  }
}

/** 和弦题候选项 */
interface ChordCandidate {
  notes: Pitch[]
  quality: ChordQualityId
  inversion: ChordInversion
  mode: 'staff' | 'keyboard'
  clef: Clef | null
}

/** 枚举指定和弦性质、转位、变音范围、题型与谱号下的全部合法和弦组合 */
function enumerateChordCandidatesFor(
  qualities: readonly ChordQualityId[],
  inversions: readonly ChordInversion[],
  includeAccidentals: boolean,
  mode: 'staff' | 'keyboard',
  clef: Clef | null,
): ChordCandidate[] {
  // 不含变化音时仅自然音根音；含变化音时允许全部常见音名
  const rootPitchClasses = includeAccidentals ? ALLOWED_PITCH_CLASSES : NATURAL_PITCH_CLASSES
  // 五线谱题根音八度取 3 或 4；键盘题根音固定第 4 八度
  const rootOctaves = mode === 'keyboard' ? [4] : [3, 4]
  const candidates: ChordCandidate[] = []

  for (const quality of qualities) {
    for (const rootId of rootPitchClasses) {
      const { letter, accidental } = parsePitchClassId(rootId)
      for (const octave of rootOctaves) {
        const root: Pitch = { letter, accidental, octave }
        for (const inversion of inversions) {
          let notes: Pitch[]
          try {
            notes = buildChordPitches(root, quality, inversion)
          } catch {
            // 拼写超出变化音范围或转位非法，跳过该组合
            continue
          }

          if (mode === 'keyboard') {
            const inRange = notes.every((pitch) => {
              const midi = pitchToMidi(pitch)
              return midi >= KEYBOARD_MIN_MIDI && midi <= KEYBOARD_MAX_MIDI
            })
            if (!inRange) continue
          } else if (clef !== null) {
            const inRange = notes.every((pitch) => {
              const position = staffPosition(clef, pitch)
              return position >= STAFF_MIN_POSITION && position <= STAFF_MAX_POSITION
            })
            if (!inRange) continue
          }

          candidates.push({ notes, quality, inversion, mode, clef })
        }
      }
    }
  }

  return candidates
}

/** 枚举指定难度、题型与谱号下的全部合法和弦组合 */
function enumerateChordCandidates(
  difficulty: Difficulty,
  mode: 'staff' | 'keyboard',
  clef: Clef | null,
): ChordCandidate[] {
  const qualities = CHORD_QUALITY_POOLS[difficulty]
  const candidates: ChordCandidate[] = []
  for (const quality of qualities) {
    const inversions = CHORDS[quality].isSeventh
      ? SEVENTH_INVERSIONS[difficulty]
      : TRIAD_INVERSIONS[difficulty]
    candidates.push(
      ...enumerateChordCandidatesFor(
        [quality],
        inversions,
        difficulty === 'advanced',
        mode,
        clef,
      ),
    )
  }
  return candidates
}

/** 生成一道和弦识别题 */
export function generateChordQuestion(
  difficulty: Difficulty,
  rng: () => number = Math.random,
): ChordQuestion {
  // 入门仅五线谱；进阶与挑战在五线谱与键盘间各 50% 随机
  const mode = difficulty === 'basic' ? 'staff' : pickOne(INTERVAL_MODES, rng)
  const clef = mode === 'staff' ? pickOne(CLEFS, rng) : null
  const candidates = enumerateChordCandidates(difficulty, mode, clef)
  const candidate = pickOne(candidates, rng)

  return {
    module: 'chord-id',
    difficulty,
    mode,
    clef: candidate.clef,
    notes: candidate.notes,
    quality: candidate.quality,
    inversion: candidate.inversion,
    options: [...CHORD_QUALITY_POOLS[difficulty]],
    correctAnswer: candidate.quality,
  }
}

/** 音阶题候选项 */
interface ScaleCandidate {
  tonic: Pitch
  notes: Pitch[]
  scaleId: ScaleId
  clef: Clef
}

/** 枚举指定音阶池、谱号与变音范围下的全部合法音阶题候选 */
function enumerateScaleCandidatesFor(
  scales: readonly ScaleId[],
  clefs: readonly Clef[],
  includeAccidentals: boolean,
): ScaleCandidate[] {
  const tonicPitchClasses = includeAccidentals ? ALLOWED_PITCH_CLASSES : NATURAL_PITCH_CLASSES
  // 主音只取第 2–4 八度，再由谱表位置范围筛选，避免过高或过低
  const tonicOctaves = [2, 3, 4]
  const candidates: ScaleCandidate[] = []

  for (const scaleId of scales) {
    for (const tonicId of tonicPitchClasses) {
      const { letter, accidental } = parsePitchClassId(tonicId)
      for (const octave of tonicOctaves) {
        const tonic: Pitch = { letter, accidental, octave }
        let notes: Pitch[]
        try {
          notes = buildScalePitches(tonic, scaleId)
        } catch {
          // 拼写超出变化音范围，跳过该主音
          continue
        }
        for (const clef of clefs) {
          const inRange = notes.every((pitch) => {
            const position = staffPosition(clef, pitch)
            return position >= STAFF_MIN_POSITION && position <= STAFF_MAX_POSITION
          })
          if (!inRange) continue
          candidates.push({ tonic, notes, scaleId, clef })
        }
      }
    }
  }

  return candidates
}

/** 枚举指定难度与谱号下的全部合法音阶题候选 */
function enumerateScaleCandidates(difficulty: Difficulty, clef: Clef): ScaleCandidate[] {
  return enumerateScaleCandidatesFor(
    SCALE_POOLS[difficulty],
    [clef],
    difficulty === 'advanced',
  )
}

/** 生成一道音阶与调式识别题 */
export function generateScaleQuestion(
  difficulty: Difficulty,
  rng: () => number = Math.random,
): ScaleQuestion {
  const clef = pickOne(CLEFS, rng)
  const candidates = enumerateScaleCandidates(difficulty, clef)
  const candidate = pickOne(candidates, rng)

  return {
    module: 'scale-id',
    difficulty,
    clef,
    tonic: candidate.tonic,
    notes: candidate.notes,
    scaleId: candidate.scaleId,
    options: [...SCALE_POOLS[difficulty]],
    correctAnswer: candidate.scaleId,
  }
}

/** 生成一道自定义音符认读题 */
function generateCustomNoteQuestion(
  config: NoteCustomConfig,
  rng: () => number,
): NoteReadingQuestion {
  const difficulty = getCustomQuestionDifficulty(config)
  const clef = pickOne(config.clefs, rng)
  const range = config.range === 'basic' ? NOTE_RANGES.basic : NOTE_RANGES.intermediate
  const [minMidi, maxMidi] = range[clef]
  const pitchClasses = config.includeAccidentals ? ALLOWED_PITCH_CLASSES : NATURAL_PITCH_CLASSES
  const candidates = enumerateNotePitchesInRange(minMidi, maxMidi, pitchClasses)
  const pitch = pickOne(candidates, rng)
  const correctAnswer = pitchClassId(pitch)

  return {
    module: 'note-reading',
    difficulty,
    clef,
    pitch,
    options: buildNoteOptions(config.includeAccidentals),
    correctAnswer,
  }
}

/** 枚举自定义音程配置在所选题型、谱号下的全部合法候选 */
function enumerateCustomIntervalCandidates(config: IntervalCustomConfig): IntervalCandidate[] {
  const candidates: IntervalCandidate[] = []
  for (const mode of config.modes) {
    const clefs: readonly (Clef | null)[] = mode === 'staff' ? config.clefs : [null]
    for (const clef of clefs) {
      candidates.push(
        ...enumerateIntervalCandidatesFor(
          config.intervals,
          config.includeAccidentals,
          mode,
          clef,
        ),
      )
    }
  }
  return candidates
}

/** 生成一道自定义音程识别题 */
function generateCustomIntervalQuestion(
  config: IntervalCustomConfig,
  rng: () => number,
): IntervalQuestion {
  const difficulty = getCustomQuestionDifficulty(config)
  const candidate = pickOne(enumerateCustomIntervalCandidates(config), rng)

  return {
    module: 'interval-id',
    difficulty,
    mode: candidate.mode,
    clef: candidate.clef,
    lower: candidate.lower,
    upper: candidate.upper,
    options: INTERVAL_IDS.filter((id) => config.intervals.includes(id)),
    correctAnswer: candidate.intervalId,
  }
}

/** 枚举自定义和弦配置在所选题型、谱号下的全部合法候选 */
function enumerateCustomChordCandidates(config: ChordCustomConfig): ChordCandidate[] {
  const candidates: ChordCandidate[] = []
  for (const mode of config.modes) {
    const clefs: readonly (Clef | null)[] = mode === 'staff' ? config.clefs : [null]
    for (const clef of clefs) {
      candidates.push(
        ...enumerateChordCandidatesFor(
          config.qualities,
          config.inversions,
          config.includeAccidentals,
          mode,
          clef,
        ),
      )
    }
  }
  return candidates
}

/** 生成一道自定义和弦识别题 */
function generateCustomChordQuestion(
  config: ChordCustomConfig,
  rng: () => number,
): ChordQuestion {
  const difficulty = getCustomQuestionDifficulty(config)
  const candidate = pickOne(enumerateCustomChordCandidates(config), rng)

  return {
    module: 'chord-id',
    difficulty,
    mode: candidate.mode,
    clef: candidate.clef,
    notes: candidate.notes,
    quality: candidate.quality,
    inversion: candidate.inversion,
    options: CHORD_QUALITIES.filter((quality) => config.qualities.includes(quality)),
    correctAnswer: candidate.quality,
  }
}

/** 生成一道自定义音阶与调式识别题 */
function generateCustomScaleQuestion(
  config: ScaleCustomConfig,
  rng: () => number,
): ScaleQuestion {
  const difficulty = getCustomQuestionDifficulty(config)
  const candidate = pickOne(
    enumerateScaleCandidatesFor(config.scales, config.clefs, config.includeAccidentals),
    rng,
  )

  return {
    module: 'scale-id',
    difficulty,
    clef: candidate.clef,
    tonic: candidate.tonic,
    notes: candidate.notes,
    scaleId: candidate.scaleId,
    options: SCALE_IDS.filter((id) => config.scales.includes(id)),
    correctAnswer: candidate.scaleId,
  }
}

/** 按模块与难度生成一道题 */
export function generateQuestion(
  moduleId: ModuleId,
  difficulty: Difficulty,
  rng: () => number = Math.random,
): Question {
  if (moduleId === 'note-reading') return generateNoteQuestion(difficulty, rng)
  if (moduleId === 'interval-id') return generateIntervalQuestion(difficulty, rng)
  if (moduleId === 'chord-id') return generateChordQuestion(difficulty, rng)
  return generateScaleQuestion(difficulty, rng)
}

/** 按自定义配置生成一道题 */
export function generateCustomQuestion(
  config: CustomConfig,
  rng: () => number = Math.random,
): Question {
  if (config.module === 'note-reading') return generateCustomNoteQuestion(config, rng)
  if (config.module === 'interval-id') return generateCustomIntervalQuestion(config, rng)
  if (config.module === 'chord-id') return generateCustomChordQuestion(config, rng)
  return generateCustomScaleQuestion(config, rng)
}

/** 通用组卷：按 questionKey 尽量去重且避免连续重复 */
function buildRound(generate: () => Question, count: number): Question[] {
  const questions: Question[] = []
  const usedKeys = new Set<string>()

  for (let index = 0; index < count; index++) {
    const previousKey = index > 0 ? questionKey(questions[index - 1]) : null
    let chosen: Question | null = null

    // 优先保证同轮内不重复（上一题 key 已在集合中，也自然避免连续重复）
    for (let attempt = 0; attempt < ROUND_MAX_ATTEMPTS; attempt++) {
      const candidate = generate()
      if (usedKeys.has(questionKey(candidate))) continue
      chosen = candidate
      break
    }

    // 极端情况下候选集合被穷尽，放宽同轮去重，但仍避免连续重复
    if (chosen === null) {
      for (let attempt = 0; attempt < ROUND_MAX_ATTEMPTS; attempt++) {
        const candidate = generate()
        if (questionKey(candidate) === previousKey) continue
        chosen = candidate
        break
      }
    }

    // 理论上不会到达这里，作为最后兜底直接生成一题
    if (chosen === null) {
      chosen = generate()
    }

    questions.push(chosen)
    usedKeys.add(questionKey(chosen))
  }

  return questions
}

/** 组一轮题：默认 10 题，同轮尽量不重复（按 questionKey 去重）且不连续重复 */
export function generateRound(
  moduleId: ModuleId,
  difficulty: Difficulty,
  count = 10,
  rng: () => number = Math.random,
): Question[] {
  return buildRound(() => generateQuestion(moduleId, difficulty, rng), count)
}

/** 按自定义配置组一轮题 */
export function generateCustomRound(
  config: CustomConfig,
  count = 10,
  rng: () => number = Math.random,
): Question[] {
  return buildRound(() => generateCustomQuestion(config, rng), count)
}

/** 错题重练组卷：打乱错题后取最多 count（默认 10）题，返回其 question 副本 */
export function generateMistakeRound(
  mistakes: readonly MistakeItem[],
  count = 10,
  rng: () => number = Math.random,
): Question[] {
  const limit = Math.max(0, Math.min(count, mistakes.length))
  return shuffle(mistakes, rng)
    .slice(0, limit)
    .map((item) => ({ ...item.question }))
}
