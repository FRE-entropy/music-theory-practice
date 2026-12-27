// 练习状态 Provider：统一加载、持久化练习数据，并负责登录后的云端双向同步
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { ReactElement, ReactNode } from 'react'
import type {
  AnswerSource,
  PracticeState,
  Question,
  Settings,
} from '../core/types'
import { createLocalStorageRepository } from '../data/localStorageRepository'
import { createInitialState, normalizeState } from '../data/repository'
import { mergeStates } from '../data/merge'
import {
  recordAnswer as recordAnswerInState,
  removeMistake as removeMistakeInState,
  updateSettings as updateSettingsInState,
} from '../data/progress'
import { fetchCloudState, subscribeCloudState, upsertCloudState } from '../sync/cloud'
import type { SyncStatus } from '../sync/types'
import { useAuth } from './AuthProvider'

/** 模块级单例仓库：整个应用共用同一份 localStorage 读写入口 */
const repository = createLocalStorageRepository()

/** 本地变更后延迟上传的时间（毫秒），避免每次作答都立即请求云端 */
const SYNC_DEBOUNCE_MS = 1200

/** 记录上次登录的账号 id，用于切换账号时清空本机旧账号数据 */
const LAST_USER_KEY = 'mtp:last-user'

/** 将状态序列化为字符串，用于比较本地与已同步内容是否一致 */
function serialize(state: PracticeState): string {
  return JSON.stringify(state)
}

/** 练习上下文契约：Task 7/8 的页面直接依赖此接口 */
export interface PracticeContextValue {
  state: PracticeState
  recordAnswer: (input: {
    question: Question
    answer: string
    responseMs: number
    source: AnswerSource
  }) => void
  removeMistake: (questionKey: string) => void
  updateSettings: (patch: Partial<Settings>) => void
  /** 云端同步状态 */
  syncStatus: SyncStatus
  /** 立即拉取云端并合并上传（账号页「立即同步」使用） */
  syncNow: () => Promise<void>
}

const PracticeContext = createContext<PracticeContextValue | null>(null)

/** 练习状态 Provider：初始化时读取本地数据，状态变化时自动持久化并同步云端 */
export function PracticeProvider({ children }: { children: ReactNode }): ReactElement {
  const { configured, initializing, user } = useAuth()
  const userId = user?.id ?? null

  const [state, setState] = useState<PracticeState>(() => repository.load())
  const stateRef = useRef(state)
  const userRef = useRef<string | null>(null)
  // 最近一次与云端保持一致的状态序列化结果
  const lastSyncedRef = useRef<string | null>(null)
  // 云端请求互斥标记，避免拉取与上传并发导致旧数据覆盖新数据
  const syncInFlightRef = useRef(false)
  const uploadTimerRef = useRef<number | null>(null)
  const scheduleUploadRef = useRef<() => void>(() => {})

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => ({
    phase: configured ? 'signed-out' : 'disabled',
    lastSyncedAt: null,
    error: null,
  }))

  // 保持 ref 与最新状态一致（用于异步同步回调读取）
  useEffect(() => {
    stateRef.current = state
  }, [state])

  // 状态变化后写入 localStorage（异常在仓库内部已处理）
  useEffect(() => {
    repository.save(state)
  }, [state])

  // 上传一份状态快照，成功后记录已同步内容
  const pushSnapshot = useCallback(
    async (snapshot: PracticeState, targetUserId: string): Promise<boolean> => {
      const { error } = await upsertCloudState(targetUserId, snapshot)
      // 上传期间已退出登录或切换账号时，不再回写本地同步状态
      if (userRef.current !== targetUserId) return false
      if (error) {
        setSyncStatus((prev) => ({ ...prev, phase: 'error', error: `上传云端失败：${error}` }))
        return false
      }
      lastSyncedRef.current = serialize(snapshot)
      setSyncStatus({ phase: 'synced', lastSyncedAt: Date.now(), error: null })
      return true
    },
    [],
  )

  // 上传本地最新状态（防抖结束后调用）
  const performUpload = useCallback(async (): Promise<void> => {
    if (!configured) return
    const targetUserId = userRef.current
    if (!targetUserId || syncInFlightRef.current) return
    const snapshot = stateRef.current
    if (serialize(snapshot) === lastSyncedRef.current) return

    syncInFlightRef.current = true
    setSyncStatus((prev) => ({ ...prev, phase: 'syncing', error: null }))
    let ok = false
    try {
      ok = await pushSnapshot(snapshot, targetUserId)
    } finally {
      syncInFlightRef.current = false
    }
    // 上传期间已退出登录或切换账号时不再继续调度
    if (userRef.current !== targetUserId) return
    // 上传期间本地又有新变更时，继续安排下一次上传
    if (ok && serialize(stateRef.current) !== lastSyncedRef.current) {
      scheduleUploadRef.current()
    }
  }, [configured, pushSnapshot])

  // 拉取云端记录，与本地合并后再上传合并结果
  const syncFromCloud = useCallback(async (): Promise<void> => {
    if (!configured) return
    const targetUserId = userRef.current
    if (!targetUserId || syncInFlightRef.current) return

    syncInFlightRef.current = true
    setSyncStatus((prev) => ({ ...prev, phase: 'syncing', error: null }))
    let shouldReschedule = false
    try {
      const { data, error } = await fetchCloudState(targetUserId)
      // 拉取期间已退出登录或切换账号时丢弃本次结果，避免把旧账号记录写回本机
      if (userRef.current !== targetUserId) return
      if (error) {
        setSyncStatus((prev) => ({ ...prev, phase: 'error', error: `拉取云端记录失败：${error}` }))
        return
      }
      const remote = data === null ? null : normalizeState(data)
      const local = stateRef.current
      const merged = remote ? mergeStates(local, remote) : local

      if (remote && serialize(merged) !== serialize(local)) {
        stateRef.current = merged
        setState(merged)
      }

      const needPush = !remote || serialize(merged) !== serialize(remote)
      if (needPush) {
        const ok = await pushSnapshot(merged, targetUserId)
        if (ok) shouldReschedule = serialize(stateRef.current) !== lastSyncedRef.current
      } else {
        lastSyncedRef.current = serialize(merged)
        setSyncStatus({ phase: 'synced', lastSyncedAt: Date.now(), error: null })
      }
    } finally {
      syncInFlightRef.current = false
    }
    if (shouldReschedule) scheduleUploadRef.current()
  }, [configured, pushSnapshot])

  // 安排一次防抖上传：连续作答时只在停顿后上传一次
  const scheduleUpload = useCallback((): void => {
    if (!configured || !userRef.current) return
    if (uploadTimerRef.current !== null) {
      window.clearTimeout(uploadTimerRef.current)
    }
    uploadTimerRef.current = window.setTimeout(() => {
      uploadTimerRef.current = null
      void performUpload()
    }, SYNC_DEBOUNCE_MS)
  }, [configured, performUpload])

  useEffect(() => {
    scheduleUploadRef.current = scheduleUpload
  }, [scheduleUpload])

  // 登录状态变化：登录后拉取合并，退出后清空本机练习记录并重置同步状态
  useEffect(() => {
    const previousUserId = userRef.current
    userRef.current = userId
    if (!configured) {
      setSyncStatus({ phase: 'disabled', lastSyncedAt: null, error: null })
      return
    }
    if (initializing) {
      setSyncStatus({ phase: 'syncing', lastSyncedAt: null, error: null })
      return
    }
    if (!userId) {
      // 从已登录变为未登录：清除本机练习记录，云端数据保持不变
      if (previousUserId) {
        if (uploadTimerRef.current !== null) {
          window.clearTimeout(uploadTimerRef.current)
          uploadTimerRef.current = null
        }
        const fresh = createInitialState()
        stateRef.current = fresh
        setState(fresh)
        repository.save(fresh)
        try {
          globalThis.localStorage?.removeItem(LAST_USER_KEY)
        } catch {
          // localStorage 不可用时忽略
        }
      }
      lastSyncedRef.current = null
      setSyncStatus({ phase: 'signed-out', lastSyncedAt: null, error: null })
      return
    }

    // 切换账号时清空本机上一个账号的数据，避免混入新账号
    try {
      const previous = globalThis.localStorage?.getItem(LAST_USER_KEY)
      if (previous && previous !== userId) {
        const fresh = createInitialState()
        stateRef.current = fresh
        setState(fresh)
      }
      globalThis.localStorage?.setItem(LAST_USER_KEY, userId)
    } catch {
      // localStorage 不可用时忽略，仍可正常同步
    }

    lastSyncedRef.current = null
    void syncFromCloud()
  }, [configured, initializing, userId, syncFromCloud])

  // 本地状态变化后安排上传（云端同步引起的状态变化由 syncFromCloud 自行处理）
  useEffect(() => {
    if (!configured || !userId) return
    if (syncInFlightRef.current) return
    if (serialize(state) === lastSyncedRef.current) return
    setSyncStatus((prev) =>
      prev.phase === 'syncing' ? prev : { ...prev, phase: 'pending', error: null },
    )
    scheduleUpload()
  }, [state, configured, userId, scheduleUpload])

  // 切回页面时拉取一次云端，保证多端数据及时一致
  useEffect(() => {
    if (!configured || !userId) return
    const handleFocus = (): void => {
      if (document.visibilityState !== 'visible') return
      if (syncInFlightRef.current) return
      void syncFromCloud()
    }
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleFocus)
    return () => {
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleFocus)
    }
  }, [configured, userId, syncFromCloud])

  // 订阅其他设备的云端更新，实时合并到本地
  useEffect(() => {
    if (!configured || !userId) return
    const unsubscribe = subscribeCloudState(userId, (payload) => {
      const remote = normalizeState(payload)
      const local = stateRef.current
      const merged = mergeStates(local, remote)
      if (serialize(merged) !== serialize(local)) {
        stateRef.current = merged
        setState(merged)
      }
      if (serialize(merged) === serialize(remote)) {
        lastSyncedRef.current = serialize(merged)
        setSyncStatus({ phase: 'synced', lastSyncedAt: Date.now(), error: null })
      } else {
        // 本地还有未上传的变更，稍后上传合并结果
        scheduleUploadRef.current()
      }
    })
    return unsubscribe
  }, [configured, userId])

  // 记录一次作答：基于最新状态做不可变更新
  const recordAnswer = useCallback<PracticeContextValue['recordAnswer']>((input) => {
    setState((prev) => {
      const next = recordAnswerInState(prev, {
        question: input.question,
        answer: input.answer,
        responseMs: input.responseMs,
        source: input.source,
      })
      stateRef.current = next
      return next
    })
  }, [])

  // 移除单条错题
  const removeMistake = useCallback<PracticeContextValue['removeMistake']>((questionKey) => {
    setState((prev) => {
      const next = removeMistakeInState(prev, questionKey)
      stateRef.current = next
      return next
    })
  }, [])

  // 合并更新设置
  const updateSettings = useCallback<PracticeContextValue['updateSettings']>((patch) => {
    setState((prev) => {
      const next = updateSettingsInState(prev, patch)
      stateRef.current = next
      return next
    })
  }, [])

  // 手动触发一次完整的云端同步
  const syncNow = useCallback(async (): Promise<void> => {
    await syncFromCloud()
  }, [syncFromCloud])

  const value = useMemo<PracticeContextValue>(
    () => ({ state, recordAnswer, removeMistake, updateSettings, syncStatus, syncNow }),
    [state, recordAnswer, removeMistake, updateSettings, syncStatus, syncNow],
  )

  return <PracticeContext.Provider value={value}>{children}</PracticeContext.Provider>
}

/** 读取练习上下文；在 Provider 外调用时抛出明确错误 */
export function usePractice(): PracticeContextValue {
  const context = useContext(PracticeContext)
  if (!context) {
    throw new Error('usePractice 必须在 <PracticeProvider> 内部使用')
  }
  return context
}
