// 内存版练习仓库：用于测试与本地临时状态
import type { PracticeState } from '../core/types'
import type { PracticeRepository } from './repository'
import { createInitialState } from './repository'

/** 创建内存仓库：load 返回当前状态，save 替换当前状态 */
export function createMemoryRepository(initial?: PracticeState): PracticeRepository {
  let current: PracticeState = initial ?? createInitialState()
  return {
    load(): PracticeState {
      return current
    },
    save(state: PracticeState): void {
      current = state
    },
  }
}
