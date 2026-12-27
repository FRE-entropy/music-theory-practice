import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ScaleCustomConfig } from '../../core/custom'
import {
  DEFAULT_PRACTICE_PATH,
  getLastPracticePath,
  loadLastPracticeConfig,
  saveLastPracticeConfig,
} from '../lastPractice'

/** 内存版 localStorage 模拟 */
function createMemoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => Array.from(data.keys())[index] ?? null,
    removeItem: (key) => {
      data.delete(key)
    },
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
  })
})

afterEach(() => {
  if (originalDescriptor) {
    Object.defineProperty(globalThis, 'localStorage', originalDescriptor)
  } else {
    delete (globalThis as { localStorage?: unknown }).localStorage
  }
})

describe('上次练习配置', () => {
  it('保存普通难度与听音模式后可还原', () => {
    saveLastPracticeConfig({
      moduleId: 'chord-id',
      difficulty: 'advanced',
      earMode: true,
    })
    expect(loadLastPracticeConfig()).toEqual({
      moduleId: 'chord-id',
      difficulty: 'advanced',
      earMode: true,
    })
    expect(getLastPracticePath()).toBe('/practice?module=chord-id&difficulty=advanced&mode=ear')
  })

  it('保存自定义配置后「再练一组」路径保留原选项', () => {
    const customConfig: ScaleCustomConfig = {
      module: 'scale-id',
      scales: ['major', 'dorian', 'harmonic-minor'],
      clefs: ['treble'],
      includeAccidentals: true,
    }
    saveLastPracticeConfig({
      moduleId: 'scale-id',
      difficulty: 'custom',
      earMode: false,
      customConfig,
    })
    expect(loadLastPracticeConfig()).toEqual({
      moduleId: 'scale-id',
      difficulty: 'custom',
      earMode: false,
      customConfig,
    })

    const path = getLastPracticePath()
    expect(path.startsWith('/practice?')).toBe(true)
    const params = new URLSearchParams(path.slice('/practice?'.length))
    expect(params.get('module')).toBe('scale-id')
    expect(params.get('difficulty')).toBe('custom')
    expect(params.get('mode')).toBeNull()
    expect(JSON.parse(params.get('types') ?? 'null')).toEqual(customConfig)
  })

  it('自定义配置非法时回退默认路径', () => {
    saveLastPracticeConfig({
      moduleId: 'scale-id',
      difficulty: 'custom',
      earMode: false,
      customConfig: {
        module: 'scale-id',
        scales: ['major'],
        clefs: ['treble'],
        includeAccidentals: false,
      },
    })
    expect(loadLastPracticeConfig()).toBeNull()
    expect(getLastPracticePath()).toBe(DEFAULT_PRACTICE_PATH)
  })

  it('损坏的 JSON 或未知模块时回退默认路径', () => {
    globalThis.localStorage.setItem('mtp:last-practice', '{bad json')
    expect(loadLastPracticeConfig()).toBeNull()
    expect(getLastPracticePath()).toBe(DEFAULT_PRACTICE_PATH)

    globalThis.localStorage.setItem(
      'mtp:last-practice',
      JSON.stringify({ moduleId: 'unknown', difficulty: 'basic', earMode: false }),
    )
    expect(loadLastPracticeConfig()).toBeNull()
    expect(getLastPracticePath()).toBe(DEFAULT_PRACTICE_PATH)
  })
})
