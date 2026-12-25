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
} from './types'
import {
  ALLOWED_PITCH_CLASSES,
  NATURAL_PITCH_CLASSES,
  parsePitchClassId,
  pitchClassId,
  pitchToMidi,
} from './notes'
import { staffPosition } from './staff'
import { INTERVAL_POOLS, buildIntervalPitch, identifyInterval } from './intervals'
import {
  CHORDS,
  CHORD_QUALITY_POOLS,
  SEVENTH_INVERSIONS,
  TRIAD_INVERSIONS,
  buildChordPitches,
} from './chords'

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
  const notesKey = question.notes
    .map((pitch) => `${pitchClassId(pitch)}${pitch.octave}`)
    .join('-')
  return `chord-id|${question.difficulty}|${question.mode}|${question.clef ?? 'none'}|${question.quality}|${question.inversion}|${notesKey}`
}

/** 枚举指定难度与谱号音域内的全部合法音高 */
function enumerateNotePitches(difficulty: Difficulty, clef: Clef): Pitch[] {
  const [minMidi, maxMidi] = NOTE_RANGES[difficulty][clef]
  // 入门与进阶仅自然音；挑战允许全部 17 个常见音名
  const pitchClasses = difficulty === 'advanced' ? ALLOWED_PITCH_CLASSES : NATURAL_PITCH_CLASSES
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

/** 生成 7 个互不相同的音名选项，必含正确答案 */
function buildNoteOptions(
  difficulty: Difficulty,
  correctAnswer: PitchClassId,
  rng: () => number,
): PitchClassId[] {
  if (difficulty !== 'advanced') {
    // 入门与进阶：7 个自然音名全部出现，随机排序
    return shuffle(NATURAL_PITCH_CLASSES, rng)
  }
  // 挑战：正确答案 + 从全部允许音名中随机抽取的 6 个不重复干扰项
  const distractors = shuffle(
    ALLOWED_PITCH_CLASSES.filter((id) => id !== correctAnswer),
    rng,
  ).slice(0, 6)
  return shuffle([correctAnswer, ...distractors], rng)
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
    options: buildNoteOptions(difficulty, correctAnswer, rng),
    correctAnswer,
  }
}

/** 音程题候选项 */
interface IntervalCandidate {
  lower: Pitch
  upper: Pitch
  intervalId: IntervalId
  clef: Clef | null
}

/** 枚举指定难度、题型与谱号下的全部合法音程组合 */
function enumerateIntervalCandidates(
  difficulty: Difficulty,
  mode: 'staff' | 'keyboard',
  clef: Clef | null,
): IntervalCandidate[] {
  const pool = INTERVAL_POOLS[difficulty]
  const isAdvanced = difficulty === 'advanced'
  // 入门与进阶两音都必须为自然音；挑战两音音名需在允许集合内
  const allowedPitchClasses = isAdvanced ? ALLOWED_PITCH_CLASS_SET : NATURAL_PITCH_CLASS_SET
  const rootPitchClasses = isAdvanced ? ALLOWED_PITCH_CLASSES : NATURAL_PITCH_CLASSES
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

        candidates.push({ lower, upper, intervalId, clef })
      }
    }
  }

  return candidates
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
    options: shuffle(INTERVAL_POOLS[difficulty], rng),
    correctAnswer: candidate.intervalId,
  }
}

/** 和弦题候选项 */
interface ChordCandidate {
  notes: Pitch[]
  quality: ChordQualityId
  inversion: ChordInversion
  clef: Clef | null
}

/** 枚举指定难度、题型与谱号下的全部合法和弦组合 */
function enumerateChordCandidates(
  difficulty: Difficulty,
  mode: 'staff' | 'keyboard',
  clef: Clef | null,
): ChordCandidate[] {
  const qualities = CHORD_QUALITY_POOLS[difficulty]
  // 入门与进阶仅自然音根音；挑战允许全部常见音名
  const rootPitchClasses = difficulty === 'advanced' ? ALLOWED_PITCH_CLASSES : NATURAL_PITCH_CLASSES
  // 五线谱题根音八度取 3 或 4；键盘题根音固定第 4 八度
  const rootOctaves = mode === 'keyboard' ? [4] : [3, 4]
  const candidates: ChordCandidate[] = []

  for (const quality of qualities) {
    const inversions = CHORDS[quality].isSeventh
      ? SEVENTH_INVERSIONS[difficulty]
      : TRIAD_INVERSIONS[difficulty]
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

          candidates.push({ notes, quality, inversion, clef })
        }
      }
    }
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
    options: shuffle(CHORD_QUALITY_POOLS[difficulty], rng),
    correctAnswer: candidate.quality,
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
  return generateChordQuestion(difficulty, rng)
}

/** 组一轮题：默认 10 题，同轮尽量不重复（按 questionKey 去重）且不连续重复 */
export function generateRound(
  moduleId: ModuleId,
  difficulty: Difficulty,
  count = 10,
  rng: () => number = Math.random,
): Question[] {
  const questions: Question[] = []
  const usedKeys = new Set<string>()

  for (let index = 0; index < count; index++) {
    const previousKey = index > 0 ? questionKey(questions[index - 1]) : null
    let chosen: Question | null = null

    // 优先保证同轮内不重复（上一题 key 已在集合中，也自然避免连续重复）
    for (let attempt = 0; attempt < ROUND_MAX_ATTEMPTS; attempt++) {
      const candidate = generateQuestion(moduleId, difficulty, rng)
      if (usedKeys.has(questionKey(candidate))) continue
      chosen = candidate
      break
    }

    // 极端情况下候选集合被穷尽，放宽同轮去重，但仍避免连续重复
    if (chosen === null) {
      for (let attempt = 0; attempt < ROUND_MAX_ATTEMPTS; attempt++) {
        const candidate = generateQuestion(moduleId, difficulty, rng)
        if (questionKey(candidate) === previousKey) continue
        chosen = candidate
        break
      }
    }

    // 理论上不会到达这里，作为最后兜底直接生成一题
    if (chosen === null) {
      chosen = generateQuestion(moduleId, difficulty, rng)
    }

    questions.push(chosen)
    usedKeys.add(questionKey(chosen))
  }

  return questions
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
