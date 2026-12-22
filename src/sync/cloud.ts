// 云端练习记录的读写与实时订阅
import type { PracticeState } from '../core/types'
import { getSupabaseClient } from './supabase'

/** Supabase 中的练习记录表名（建表 SQL 见 supabase/schema.sql） */
export const CLOUD_TABLE = 'practice_states'

/** 提取 Supabase 错误信息，缺失时使用兜底文案 */
function formatError(error: { message?: string } | null, fallback: string): string {
  return error?.message?.trim() || fallback
}

/** 拉取当前用户的云端练习状态；尚无记录时 data 为 null */
export async function fetchCloudState(
  userId: string,
): Promise<{ data: unknown | null; error: string | null }> {
  const client = getSupabaseClient()
  if (!client) return { data: null, error: '未配置云端服务' }
  const { data, error } = await client
    .from(CLOUD_TABLE)
    .select('state')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) return { data: null, error: formatError(error, '读取云端记录失败') }
  return { data: data?.state ?? null, error: null }
}

/** 上传（插入或更新）当前用户的练习状态 */
export async function upsertCloudState(
  userId: string,
  state: PracticeState,
): Promise<{ error: string | null }> {
  const client = getSupabaseClient()
  if (!client) return { error: '未配置云端服务' }
  const { error } = await client.from(CLOUD_TABLE).upsert(
    {
      user_id: userId,
      state,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  )
  if (error) return { error: formatError(error, '写入云端记录失败') }
  return { error: null }
}

/** 订阅当前用户云端记录的变化（其他设备上传时触发），返回取消订阅函数 */
export function subscribeCloudState(
  userId: string,
  onChange: (state: unknown) => void,
): () => void {
  const client = getSupabaseClient()
  if (!client) return () => {}
  const channel = client
    .channel(`practice-state-${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: CLOUD_TABLE, filter: `user_id=eq.${userId}` },
      (payload) => {
        const next = (payload.new as { state?: unknown } | null)?.state
        if (next !== undefined) onChange(next)
      },
    )
    .subscribe()
  return () => {
    void client.removeChannel(channel)
  }
}
