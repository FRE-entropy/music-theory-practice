// 基于 localStorage 的练习仓库实现（未来替换为云端同步实现的接入点）
import type { PracticeState } from '../core/types'
import type { PracticeRepository } from './repository'
import { STORAGE_KEY, createInitialState, normalizeState } from './repository'

/** 创建内存 Storage，用于 localStorage 不可用时的降级 */
function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length(): number {
      return store.size
    },
    clear(): void {
      store.clear()
    },
    getItem(key: string): string | null {
      return store.has(key) ? store.get(key) ?? null : null
    },
    key(index: number): string | null {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string): void {
      store.delete(key)
    },
    setItem(key: string, value: string): void {
      store.set(key, String(value))
    },
  }
}

/** 解析可用的 Storage：优先传入对象，其次 globalThis.localStorage，不可用时降级为内存存储 */
function resolveStorage(storage?: Storage): Storage {
  if (storage) return storage
  try {
    const candidate = globalThis.localStorage
    if (candidate) return candidate
  } catch {
    // 访问 localStorage 可能抛错（如隐私模式），降级为内存存储
  }
  return createMemoryStorage()
}

/**
 * 创建基于 localStorage 的练习数据仓库。
 * 调用方只依赖 PracticeRepository 接口，未来接入云端同步时替换此实现即可。
 */
export function createLocalStorageRepository(storage?: Storage): PracticeRepository {
  const target = resolveStorage(storage)
  return {
    load(): PracticeState {
      try {
        const raw = target.getItem(STORAGE_KEY)
        if (!raw) return createInitialState()
        const parsed: unknown = JSON.parse(raw)
        return normalizeState(parsed)
      } catch {
        // JSON 损坏或存储不可用时回退为初始状态
        return createInitialState()
      }
    },
    save(state: PracticeState): void {
      try {
        target.setItem(STORAGE_KEY, JSON.stringify(state))
      } catch (error) {
        // 配额不足或存储不可用时不影响应用继续运行
        console.warn('保存练习进度失败：', error)
      }
    },
  }
}
