// Supabase 客户端：从环境变量读取配置；未配置时返回 null，应用自动降级为纯本地模式
import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()

/** 是否已配置云端同步所需的环境变量 */
export const isSupabaseConfigured = supabaseUrl.length > 0 && supabaseAnonKey.length > 0

let client: SupabaseClient | null = null

/** 获取 Supabase 客户端单例；未配置时返回 null */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  }
  return client
}
