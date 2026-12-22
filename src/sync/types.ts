// 云端同步状态类型与展示辅助
/** 云端同步状态阶段 */
export type SyncPhase = 'disabled' | 'signed-out' | 'syncing' | 'synced' | 'pending' | 'error'

/** 云端同步状态 */
export interface SyncStatus {
  phase: SyncPhase
  lastSyncedAt: number | null
  error: string | null
}

/** 同步阶段的中文标签 */
export function describeSyncPhase(phase: SyncPhase): string {
  switch (phase) {
    case 'disabled':
      return '未配置云端同步'
    case 'signed-out':
      return '未登录'
    case 'syncing':
      return '同步中…'
    case 'synced':
      return '已同步'
    case 'pending':
      return '等待同步…'
    case 'error':
      return '同步失败'
  }
}

/** 将时间戳格式化为 HH:mm */
export function formatSyncTime(timestamp: number): string {
  const date = new Date(timestamp)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}
