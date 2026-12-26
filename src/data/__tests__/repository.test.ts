import { describe, expect, it, vi } from 'vitest'
import type { AnswerRecord, ChordQuestion, MistakeItem, NoteReadingQuestion } from '../../core/types'
import { questionKey } from '../../core/generator'
import { createInitialState, DEFAULT_SETTINGS, normalizeState, STORAGE_KEY } from '../repository'
import { createLocalStorageRepository } from '../localStorageRepository'
import { createMemoryRepository } from '../memoryRepository'
import { recordAnswer } from '../progress'

/** 固定本地时间戳（2026-12-22 10:00:00） */
const FIXED_NOW = new Date(2026, 11, 22, 10, 0, 0).getTime()

/** 音符题夹具 */
const question: NoteReadingQuestion = {
  module: 'note-reading',
  difficulty: 'basic',
  clef: 'treble',
  pitch: { letter: 'C', accidental: 0, octave: 4 },
  options: ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
  correctAnswer: 'C',
}

/** 构造合法答题记录 */
function makeRecord(index: number): AnswerRecord {
  return {
    id: `r${index}`,
    moduleId: 'note-reading',
    difficulty: 'basic',
    questionKey: questionKey(question),
    answer: 'C',
    correct: true,
    answeredAt: FIXED_NOW + index,
    responseMs: 500,
    source: 'practice',
  }
}

/** 和弦题夹具 */
const chordQuestion: ChordQuestion = {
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

/** 构造合法错题条目 */
function makeMistake(): MistakeItem {
  return {
    questionKey: questionKey(question),
    moduleId: 'note-reading',
    difficulty: 'basic',
    question,
    wrongCount: 2,
    firstWrongAt: FIXED_NOW - 2000,
    lastWrongAt: FIXED_NOW - 1000,
  }
}

/** 基于 Map 的 Storage 假对象 */
interface FakeStorage extends Storage {
  readonly data: Map<string, string>
}

function createFakeStorage(initial?: Record<string, string>): FakeStorage {
  const data = new Map<string, string>(Object.entries(initial ?? {}))
  return {
    data,
    get length(): number {
      return data.size
    },
    clear(): void {
      data.clear()
    },
    getItem(key: string): string | null {
      return data.has(key) ? data.get(key) ?? null : null
    },
    key(index: number): string | null {
      return Array.from(data.keys())[index] ?? null
    },
    removeItem(key: string): void {
      data.delete(key)
    },
    setItem(key: string, value: string): void {
      data.set(key, value)
    },
  }
}

describe('createInitialState 初始状态', () => {
  it('默认值正确', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      displayMode: 'both',
      soundEnabled: true,
      dailyGoal: 20,
      intervalPlayback: 'sequential',
      autoPlayReferenceTone: false,
    })

    const state = createInitialState(FIXED_NOW)
    expect(state).toEqual({
      schemaVersion: 3,
      updatedAt: FIXED_NOW,
      settings: {
        displayMode: 'both',
        soundEnabled: true,
        dailyGoal: 20,
        intervalPlayback: 'sequential',
        autoPlayReferenceTone: false,
      },
      mistakes: [],
      history: [],
      totals: {
        answered: 0,
        correct: 0,
        byModule: {
          'note-reading': { answered: 0, correct: 0 },
          'interval-id': { answered: 0, correct: 0 },
          'chord-id': { answered: 0, correct: 0 },
          'scale-id': { answered: 0, correct: 0 },
        },
        daily: {},
      },
    })
    expect(state.settings).not.toBe(DEFAULT_SETTINGS)
    expect(state.totals.byModule['note-reading']).not.toBe(state.totals.byModule['interval-id'])
  })

  it('未传 now 时使用当前时间', () => {
    const before = Date.now()
    const state = createInitialState()
    const after = Date.now()
    expect(state.updatedAt).toBeGreaterThanOrEqual(before)
    expect(state.updatedAt).toBeLessThanOrEqual(after)
  })

  it('两次调用返回互不共享引用的对象', () => {
    const first = createInitialState(FIXED_NOW)
    const second = createInitialState(FIXED_NOW)

    expect(first).not.toBe(second)
    expect(first.settings).not.toBe(second.settings)
    expect(first.mistakes).not.toBe(second.mistakes)
    expect(first.history).not.toBe(second.history)
    expect(first.totals).not.toBe(second.totals)
    expect(first.totals.byModule).not.toBe(second.totals.byModule)
    expect(first.totals.byModule['note-reading']).not.toBe(second.totals.byModule['note-reading'])
    expect(first.totals.byModule['interval-id']).not.toBe(second.totals.byModule['interval-id'])
    expect(first.totals.daily).not.toBe(second.totals.daily)

    // 深度修改第一个状态不影响第二个
    first.settings.dailyGoal = 99
    first.settings.displayMode = 'letter'
    first.mistakes.push(makeMistake())
    first.history.push(makeRecord(1))
    first.totals.answered = 10
    first.totals.byModule['note-reading'].answered = 5
    first.totals.daily['2026-12-22'] = { answered: 1, correct: 1 }

    expect(second).toEqual(createInitialState(FIXED_NOW))
  })
})

describe('normalizeState 规范化', () => {
  it('非对象输入回退初始状态', () => {
    for (const raw of [null, undefined, 'text', 123, true, []]) {
      expect(normalizeState(raw, FIXED_NOW)).toEqual(createInitialState(FIXED_NOW))
    }
  })

  it('schemaVersion 不匹配回退初始状态', () => {
    expect(normalizeState({ schemaVersion: 4 }, FIXED_NOW)).toEqual(createInitialState(FIXED_NOW))
    expect(normalizeState({ schemaVersion: '1' }, FIXED_NOW)).toEqual(createInitialState(FIXED_NOW))
    expect(normalizeState({ schemaVersion: 0 }, FIXED_NOW)).toEqual(createInitialState(FIXED_NOW))
    expect(normalizeState({}, FIXED_NOW)).toEqual(createInitialState(FIXED_NOW))
  })

  it('最小合法对象补全全部默认值', () => {
    expect(normalizeState({ schemaVersion: 1 }, FIXED_NOW)).toEqual(createInitialState(FIXED_NOW))
    expect(normalizeState({ schemaVersion: 2 }, FIXED_NOW)).toEqual(createInitialState(FIXED_NOW))
    expect(normalizeState({ schemaVersion: 3 }, FIXED_NOW)).toEqual(createInitialState(FIXED_NOW))
  })

  it('保留合法字段并补全缺失的模块统计', () => {
    const raw = {
      schemaVersion: 3,
      updatedAt: FIXED_NOW - 500,
      settings: {
        displayMode: 'letter',
        soundEnabled: false,
        dailyGoal: 30,
        intervalPlayback: 'together',
        autoPlayReferenceTone: false,
      },
      mistakes: [makeMistake()],
      history: [makeRecord(1), makeRecord(2)],
      totals: {
        answered: 2,
        correct: 1,
        byModule: { 'note-reading': { answered: 2, correct: 1 } },
        daily: { '2026-12-22': { answered: 2, correct: 1 } },
      },
    }

    const normalized = normalizeState(raw, FIXED_NOW)
    expect(normalized).toEqual({
      schemaVersion: 3,
      updatedAt: FIXED_NOW - 500,
      settings: {
        displayMode: 'letter',
        soundEnabled: false,
        dailyGoal: 30,
        intervalPlayback: 'together',
        autoPlayReferenceTone: false,
      },
      mistakes: [makeMistake()],
      history: [makeRecord(1), makeRecord(2)],
      totals: {
        answered: 2,
        correct: 1,
        byModule: {
          'note-reading': { answered: 2, correct: 1 },
          'interval-id': { answered: 0, correct: 0 },
          'chord-id': { answered: 0, correct: 0 },
          'scale-id': { answered: 0, correct: 0 },
        },
        daily: { '2026-12-22': { answered: 2, correct: 1 } },
      },
    })
  })

  it('旧版 schemaVersion 1 按历史重建被膨胀的统计并升级到 3', () => {
    const raw = {
      schemaVersion: 1,
      updatedAt: FIXED_NOW,
      settings: DEFAULT_SETTINGS,
      mistakes: [],
      history: [
        makeRecord(1),
        makeRecord(2),
        { ...makeRecord(3), correct: false },
      ],
      totals: {
        answered: 50000,
        correct: 40000,
        byModule: { 'note-reading': { answered: 50000, correct: 40000 } },
        daily: { '2026-12-22': { answered: 50000, correct: 40000 } },
      },
    }

    const normalized = normalizeState(raw, FIXED_NOW)
    expect(normalized.schemaVersion).toBe(3)
    expect(normalized.totals).toEqual({
      answered: 3,
      correct: 2,
      byModule: {
        'note-reading': { answered: 3, correct: 2 },
        'interval-id': { answered: 0, correct: 0 },
        'chord-id': { answered: 0, correct: 0 },
        'scale-id': { answered: 0, correct: 0 },
      },
      daily: { '2026-12-22': { answered: 3, correct: 2 } },
    })
  })

  it('旧版 schemaVersion 2 按历史重建被膨胀的统计并升级到 3', () => {
    const raw = {
      schemaVersion: 2,
      updatedAt: FIXED_NOW,
      settings: DEFAULT_SETTINGS,
      mistakes: [],
      history: [makeRecord(1), makeRecord(2)],
      totals: {
        answered: 30000,
        correct: 20000,
        byModule: { 'note-reading': { answered: 30000, correct: 20000 } },
        daily: { '2026-12-22': { answered: 30000, correct: 20000 } },
      },
    }

    const normalized = normalizeState(raw, FIXED_NOW)
    expect(normalized.schemaVersion).toBe(3)
    expect(normalized.totals.answered).toBe(2)
    expect(normalized.totals.daily['2026-12-22']).toEqual({ answered: 2, correct: 2 })
  })

  it('保留和弦模块的历史记录与错题，不因规范化丢失', () => {
    const chordKey = questionKey(chordQuestion)
    const chordRecord: AnswerRecord = {
      ...makeRecord(1),
      id: 'chord-1',
      moduleId: 'chord-id',
      questionKey: chordKey,
    }
    const chordMistake: MistakeItem = {
      questionKey: chordKey,
      moduleId: 'chord-id',
      difficulty: 'basic',
      question: chordQuestion,
      wrongCount: 1,
      firstWrongAt: FIXED_NOW,
      lastWrongAt: FIXED_NOW,
    }
    const normalized = normalizeState(
      {
        schemaVersion: 3,
        updatedAt: FIXED_NOW,
        settings: DEFAULT_SETTINGS,
        mistakes: [chordMistake],
        history: [chordRecord],
        totals: {
          answered: 1,
          correct: 1,
          byModule: { 'chord-id': { answered: 1, correct: 1 } },
          daily: { '2026-12-22': { answered: 1, correct: 1 } },
        },
      },
      FIXED_NOW,
    )

    expect(normalized.history).toHaveLength(1)
    expect(normalized.mistakes).toHaveLength(1)
    expect(normalized.totals.byModule['chord-id']).toEqual({ answered: 1, correct: 1 })
  })

  it('字段类型错误时回退默认值', () => {
    const normalized = normalizeState(
      {
        schemaVersion: 3,
        updatedAt: 'yesterday',
        settings: {
          displayMode: 'weird',
          soundEnabled: 'yes',
          dailyGoal: 'many',
          intervalPlayback: 'random',
        },
        mistakes: 'oops',
        history: { not: 'array' },
        totals: { answered: 'x', correct: null, byModule: 'bad', daily: [] },
      },
      FIXED_NOW,
    )
    expect(normalized).toEqual(createInitialState(FIXED_NOW))
  })

  it('部分字段缺失或非法时局部补全，并过滤非法条目', () => {
    const normalized = normalizeState(
      {
        schemaVersion: 3,
        settings: { dailyGoal: 0 },
        mistakes: [makeMistake(), { questionKey: 1 }, null],
        history: [makeRecord(1), null, { id: 'bad' }, makeRecord(2)],
        totals: {
          answered: 3,
          correct: 2,
          byModule: { 'interval-id': { answered: 3, correct: 2 } },
          daily: { '2026-12-22': { answered: 3, correct: 2 }, '2026-12-21': 'bad' },
        },
      },
      FIXED_NOW,
    )

    expect(normalized.updatedAt).toBe(FIXED_NOW)
    expect(normalized.settings).toEqual({
      displayMode: 'both',
      soundEnabled: true,
      dailyGoal: 1,
      intervalPlayback: 'sequential',
      autoPlayReferenceTone: false,
    })
    expect(normalized.mistakes).toEqual([makeMistake()])
    expect(normalized.history).toEqual([makeRecord(1), makeRecord(2)])
    expect(normalized.totals).toEqual({
      answered: 3,
      correct: 2,
      byModule: {
        'note-reading': { answered: 0, correct: 0 },
        'interval-id': { answered: 3, correct: 2 },
        'chord-id': { answered: 0, correct: 0 },
        'scale-id': { answered: 0, correct: 0 },
      },
      daily: { '2026-12-22': { answered: 3, correct: 2 } },
    })
  })

  it('history 超过 1000 条时截断并保留最近记录', () => {
    const history = Array.from({ length: 1005 }, (_, index) => makeRecord(index))
    const normalized = normalizeState({ schemaVersion: 1, history }, FIXED_NOW)

    expect(normalized.history).toHaveLength(1000)
    expect(normalized.history[0].id).toBe('r5')
    expect(normalized.history[999].id).toBe('r1004')
  })

  it('不修改传入的原始数据', () => {
    const raw = {
      schemaVersion: 1,
      updatedAt: FIXED_NOW,
      settings: { displayMode: 'letter', soundEnabled: false, dailyGoal: 10 },
      mistakes: [],
      history: [],
      totals: { answered: 0, correct: 0, byModule: {}, daily: {} },
    }
    const snapshot = JSON.parse(JSON.stringify(raw))
    normalizeState(raw, FIXED_NOW)
    expect(raw).toEqual(snapshot)
  })
})

describe('createMemoryRepository 内存仓库', () => {
  it('默认加载初始状态', () => {
    const repo = createMemoryRepository()
    const loaded = repo.load()
    expect(loaded.schemaVersion).toBe(3)
    expect(loaded.settings).toEqual(DEFAULT_SETTINGS)
    expect(loaded.totals.answered).toBe(0)
    expect(loaded.mistakes).toEqual([])
    expect(loaded.history).toEqual([])
  })

  it('使用自定义初始状态', () => {
    const initial = createInitialState(FIXED_NOW)
    const repo = createMemoryRepository(initial)
    expect(repo.load()).toEqual(initial)
  })

  it('save 后 load 返回新状态', () => {
    const repo = createMemoryRepository()
    const next = recordAnswer(repo.load(), {
      question,
      answer: 'C',
      responseMs: 600,
      source: 'practice',
      now: FIXED_NOW,
    })

    repo.save(next)
    expect(repo.load()).toEqual(next)
    expect(repo.load().totals.answered).toBe(1)

    const another = createInitialState(FIXED_NOW + 1000)
    repo.save(another)
    expect(repo.load()).toEqual(another)
    expect(repo.load().totals.answered).toBe(0)
  })
})

describe('createLocalStorageRepository 本地存储仓库', () => {
  it('存储为空时返回初始状态', () => {
    const storage = createFakeStorage()
    const repo = createLocalStorageRepository(storage)
    const loaded = repo.load()

    expect(loaded).toEqual(createInitialState(loaded.updatedAt))
    expect(loaded.settings).toEqual(DEFAULT_SETTINGS)
    expect(loaded.totals.answered).toBe(0)
    expect(loaded.totals.byModule['note-reading']).toEqual({ answered: 0, correct: 0 })
    expect(loaded.totals.byModule['interval-id']).toEqual({ answered: 0, correct: 0 })
    expect(storage.data.has(STORAGE_KEY)).toBe(false)
  })

  it('save 与 load 往返一致', () => {
    const storage = createFakeStorage()
    const repo = createLocalStorageRepository(storage)
    const state = recordAnswer(createInitialState(FIXED_NOW - 5000), {
      question,
      answer: 'C',
      responseMs: 800,
      source: 'practice',
      now: FIXED_NOW,
    })

    repo.save(state)
    expect(storage.data.has(STORAGE_KEY)).toBe(true)
    expect(JSON.parse(storage.data.get(STORAGE_KEY) ?? 'null')).toEqual(state)

    const reloaded = createLocalStorageRepository(storage).load()
    expect(reloaded).toEqual(state)
  })

  it('JSON 损坏时回退初始状态', () => {
    const storage = createFakeStorage({ [STORAGE_KEY]: '{not valid json' })
    const loaded = createLocalStorageRepository(storage).load()
    expect(loaded).toEqual(createInitialState(loaded.updatedAt))
  })

  it('schemaVersion 不匹配时回退初始状态', () => {
    const storage = createFakeStorage({
      [STORAGE_KEY]: JSON.stringify({ schemaVersion: 4, settings: { dailyGoal: 99 } }),
    })
    const loaded = createLocalStorageRepository(storage).load()
    expect(loaded).toEqual(createInitialState(loaded.updatedAt))
    expect(loaded.settings).toEqual(DEFAULT_SETTINGS)
  })

  it('合法但缺字段的数据经规范化补全', () => {
    const storage = createFakeStorage({
      [STORAGE_KEY]: JSON.stringify({
        schemaVersion: 1,
        updatedAt: FIXED_NOW,
        settings: { displayMode: 'solfege' },
      }),
    })
    const loaded = createLocalStorageRepository(storage).load()
    expect(loaded.updatedAt).toBe(FIXED_NOW)
    expect(loaded.settings).toEqual({
      displayMode: 'solfege',
      soundEnabled: true,
      dailyGoal: 20,
      intervalPlayback: 'sequential',
      autoPlayReferenceTone: false,
    })
    expect(loaded.totals.byModule['interval-id']).toEqual({ answered: 0, correct: 0 })
    expect(loaded.history).toEqual([])
    expect(loaded.mistakes).toEqual([])
  })

  it('getItem 抛错时安全回退初始状态', () => {
    const storage = createFakeStorage()
    storage.getItem = () => {
      throw new Error('storage unavailable')
    }
    const repo = createLocalStorageRepository(storage)
    const loaded = repo.load()
    expect(loaded).toEqual(createInitialState(loaded.updatedAt))
  })

  it('setItem 抛错（配额不足）时不抛出并给出警告', () => {
    const storage = createFakeStorage()
    storage.setItem = () => {
      throw new Error('quota exceeded')
    }
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const repo = createLocalStorageRepository(storage)
      expect(() => repo.save(createInitialState(FIXED_NOW))).not.toThrow()
      expect(warnSpy).toHaveBeenCalled()
    } finally {
      warnSpy.mockRestore()
    }
  })

  it('localStorage 访问抛错时降级为内存存储', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('localStorage denied')
      },
    })
    try {
      const repo = createLocalStorageRepository()
      const state = recordAnswer(createInitialState(FIXED_NOW - 1000), {
        question,
        answer: 'D',
        responseMs: 500,
        source: 'practice',
        now: FIXED_NOW,
      })
      expect(() => repo.save(state)).not.toThrow()
      expect(repo.load()).toEqual(state)
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(globalThis, 'localStorage', originalDescriptor)
      } else {
        delete (globalThis as { localStorage?: unknown }).localStorage
      }
    }
  })
})
