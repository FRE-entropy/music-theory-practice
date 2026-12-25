// 今日时间戳 Hook：在本地午夜或页面重新可见时刷新，驱动「今日」统计跨天更新
import { useEffect, useState } from 'react'

/** 返回当前时间戳，并在跨过本地零点或页面重新可见时更新 */
export function useTodayTimestamp(): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    let timer: number | null = null

    const refresh = () => setNow(Date.now())

    const scheduleMidnight = () => {
      const current = new Date()
      const nextMidnight = new Date(
        current.getFullYear(),
        current.getMonth(),
        current.getDate() + 1,
        0,
        0,
        0,
        50,
      )
      timer = window.setTimeout(() => {
        refresh()
        scheduleMidnight()
      }, Math.max(1000, nextMidnight.getTime() - current.getTime()))
    }

    scheduleMidnight()

    const handleVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', handleVisible)
    window.addEventListener('focus', handleVisible)

    return () => {
      if (timer !== null) window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', handleVisible)
      window.removeEventListener('focus', handleVisible)
    }
  }, [])

  return now
}
