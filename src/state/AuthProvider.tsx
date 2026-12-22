// 账号认证 Provider：基于 Supabase Auth 提供邮箱密码注册、登录、退出与会话监听
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { getSupabaseClient, isSupabaseConfigured } from '../sync/supabase'

/** 认证操作结果 */
export interface AuthActionResult {
  error: string | null
  info?: string
}

/** 注册结果：needsEmailConfirm 为 true 时需要用户先到邮箱完成验证 */
export interface SignUpResult extends AuthActionResult {
  needsEmailConfirm?: boolean
}

/** 认证上下文契约 */
export interface AuthContextValue {
  configured: boolean
  initializing: boolean
  user: User | null
  signIn: (email: string, password: string) => Promise<AuthActionResult>
  signUp: (email: string, password: string) => Promise<SignUpResult>
  signOut: () => Promise<AuthActionResult>
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** 将 Supabase 返回的英文错误转换为易懂的中文提示 */
function translateAuthError(message: string): string {
  const lower = message.toLowerCase()
  if (lower.includes('invalid login credentials')) return '邮箱或密码不正确'
  if (lower.includes('email not confirmed')) return '邮箱尚未验证，请先到邮箱点击验证链接'
  if (lower.includes('already registered') || lower.includes('already been registered')) {
    return '该邮箱已注册，请直接登录'
  }
  if (lower.includes('password should be at least') || lower.includes('password is too short')) {
    return '密码长度至少为 6 位'
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return '邮箱格式不正确'
  }
  if (lower.includes('rate limit') || lower.includes('too many')) return '操作过于频繁，请稍后再试'
  if (lower.includes('network') || lower.includes('fetch')) return '网络连接失败，请检查网络后重试'
  return `操作失败：${message}`
}

/** 认证 Provider：维护当前登录用户，并在会话变化时通知下层 */
export function AuthProvider({ children }: { children: ReactNode }): ReactElement {
  const [user, setUser] = useState<User | null>(null)
  const [initializing, setInitializing] = useState<boolean>(isSupabaseConfigured)

  useEffect(() => {
    const client = getSupabaseClient()
    if (!client) {
      setInitializing(false)
      return
    }
    let active = true
    // 读取已持久化的会话
    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        setUser(data.session?.user ?? null)
        setInitializing(false)
      })
      .catch(() => {
        if (active) setInitializing(false)
      })
    // 监听登录、退出与 token 刷新
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      setUser(session?.user ?? null)
      setInitializing(false)
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    const client = getSupabaseClient()
    if (!client) return { error: '云端同步未配置，无法登录' }
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
    return error ? { error: translateAuthError(error.message) } : { error: null }
  }, [])

  const signUp = useCallback(async (email: string, password: string): Promise<SignUpResult> => {
    const client = getSupabaseClient()
    if (!client) return { error: '云端同步未配置，无法注册' }
    const { data, error } = await client.auth.signUp({ email: email.trim(), password })
    if (error) return { error: translateAuthError(error.message) }
    // 开启邮箱验证时不会立即返回会话
    if (!data.session) {
      return {
        error: null,
        info: '注册成功，请前往邮箱点击验证链接后再登录',
        needsEmailConfirm: true,
      }
    }
    return { error: null }
  }, [])

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    const client = getSupabaseClient()
    if (!client) return { error: null }
    const { error } = await client.auth.signOut()
    return error ? { error: translateAuthError(error.message) } : { error: null }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ configured: isSupabaseConfigured, initializing, user, signIn, signUp, signOut }),
    [initializing, user, signIn, signUp, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/** 读取认证上下文；在 Provider 外调用时抛出明确错误 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth 必须在 <AuthProvider> 内部使用')
  }
  return context
}
