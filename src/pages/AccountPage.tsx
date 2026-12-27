// 账号页：邮箱密码登录 / 注册、云端同步状态与手动同步
import { useState } from 'react'
import type { FormEvent, ReactElement } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthProvider'
import { usePractice } from '../state/PracticeProvider'
import { describeSyncPhase, formatSyncTime } from '../sync/types'
import './AccountPage.css'

/** 表单模式：登录 / 注册 */
type AuthMode = 'signin' | 'signup'

/** 简单的邮箱格式校验 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function AccountPage(): ReactElement {
  const navigate = useNavigate()
  const location = useLocation()
  const { configured, initializing, user, signIn, signUp, signOut } = useAuth()
  const { syncStatus, syncNow } = usePractice()

  const [mode, setMode] = useState<AuthMode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  /** 切换登录 / 注册并清空提示 */
  const switchMode = (next: AuthMode): void => {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  /** 提交登录或注册表单 */
  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (submitting) return
    setError(null)
    setNotice(null)

    const trimmedEmail = email.trim()
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('请输入正确的邮箱地址')
      return
    }
    if (password.length < 6) {
      setError('密码长度至少为 6 位')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'signin') {
        const result = await signIn(trimmedEmail, password)
        if (result.error) {
          setError(result.error)
          return
        }
        setPassword('')
        return
      }

      const result = await signUp(trimmedEmail, password)
      if (result.error) {
        setError(result.error)
        return
      }
      if (result.needsEmailConfirm) {
        // 开启邮箱验证时，注册后需先验证邮箱再登录
        setMode('signin')
        setNotice(result.info ?? '注册成功，请前往邮箱完成验证后再登录')
        setPassword('')
        return
      }
      setPassword('')
    } finally {
      setSubmitting(false)
    }
  }

  /** 退出登录：清除本机练习记录，云端记录保持不变 */
  const handleSignOut = async (): Promise<void> => {
    if (signingOut) return
    setSigningOut(true)
    setError(null)
    setNotice(null)
    try {
      const result = await signOut()
      if (result.error) setError(result.error)
    } finally {
      setSigningOut(false)
    }
  }

  /** 立即拉取云端并合并上传 */
  const handleSyncNow = async (): Promise<void> => {
    if (syncing) return
    setSyncing(true)
    try {
      await syncNow()
    } finally {
      setSyncing(false)
    }
  }

  const syncBusy = syncing || syncStatus.phase === 'syncing'

  /** 返回上一页；直接打开本页没有历史记录时回到设置页 */
  const handleBack = (): void => {
    if (location.key === 'default') {
      navigate('/settings', { replace: true })
    } else {
      navigate(-1)
    }
  }

  return (
    <div className="page account-page">
      <header className="account-head">
        <button type="button" className="account-back" onClick={handleBack}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
          返回
        </button>
        <div className="account-head__title">
          <h1>账号与同步</h1>
          <p className="muted">登录后学习记录会在多台设备间自动同步</p>
        </div>
      </header>

      {/* 未配置云端服务：给出配置说明，应用仍可纯本地使用 */}
      {!configured && (
        <section className="card account-card" aria-label="云端同步未配置">
          <h2 className="settings-card__title">云端同步尚未配置</h2>
          <p className="account-hint muted">
            当前应用运行在纯本地模式，练习记录只保存在本机浏览器。启用账号登录与多端同步需要完成以下配置：
          </p>
          <ol className="account-setup muted">
            <li>
              在 Supabase 控制台创建项目，复制 Project URL 与 anon public key，填入项目根目录的{' '}
              <code>.env</code>（参考 <code>.env.example</code>）：
              <code>VITE_SUPABASE_URL</code>、<code>VITE_SUPABASE_ANON_KEY</code>。
            </li>
            <li>
              在 Supabase 的 SQL Editor 中执行 <code>supabase/schema.sql</code>，创建练习记录表与访问策略。
            </li>
            <li>重新构建并部署应用，刷新后即可在此页注册或登录账号。</li>
          </ol>
        </section>
      )}

      {/* 正在恢复登录会话 */}
      {configured && initializing && (
        <section className="card account-card" aria-label="正在加载账号信息">
          <p className="account-loading muted">正在恢复登录状态…</p>
        </section>
      )}

      {/* 已登录：账号信息与同步控制 */}
      {configured && !initializing && user && (
        <section className="card account-card" aria-label="账号信息">
          <div className="account-profile">
            <span className="account-avatar" aria-hidden="true">
              {(user.email ?? '?').slice(0, 1).toUpperCase()}
            </span>
            <div className="account-profile__info">
              <span className="account-profile__label muted">当前账号</span>
              <strong className="account-profile__email">{user.email ?? '已登录'}</strong>
            </div>
          </div>

          <div className="account-sync">
            <div className="account-sync__row">
              <span className={`account-sync__pill is-${syncStatus.phase}`}>
                {describeSyncPhase(syncStatus.phase)}
              </span>
              {syncStatus.lastSyncedAt !== null && (
                <span className="account-sync__time muted">
                  上次同步 {formatSyncTime(syncStatus.lastSyncedAt)}
                </span>
              )}
            </div>
            {syncStatus.phase === 'error' && syncStatus.error && (
              <p className="account-alert is-error" role="alert">
                {syncStatus.error}
              </p>
            )}
            <p className="account-hint muted">
              练习记录、错题本与设置会自动双向同步；其他设备登录同一账号后，切回页面即可看到最新进度。
            </p>
          </div>

          {error && (
            <p className="account-alert is-error" role="alert">
              {error}
            </p>
          )}

          <div className="account-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSyncNow}
              disabled={syncBusy}
            >
              {syncBusy ? '同步中…' : '立即同步'}
            </button>
            <button type="button" className="btn" onClick={handleSignOut} disabled={signingOut}>
              {signingOut ? '正在退出…' : '退出登录'}
            </button>
          </div>
        </section>
      )}

      {/* 未登录：邮箱密码登录 / 注册 */}
      {configured && !initializing && !user && (
        <section className="card account-card" aria-label="登录或注册">
          <div className="account-tabs" role="tablist" aria-label="账号操作">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`account-tab${mode === 'signin' ? ' is-active' : ''}`}
              onClick={() => switchMode('signin')}
            >
              登录
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`account-tab${mode === 'signup' ? ' is-active' : ''}`}
              onClick={() => switchMode('signup')}
            >
              注册
            </button>
          </div>

          <form className="account-form" onSubmit={handleSubmit} noValidate>
            <label className="account-field">
              <span className="account-field__label">邮箱</span>
              <input
                className="account-input"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label className="account-field">
              <span className="account-field__label">密码</span>
              <input
                className="account-input"
                type="password"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                placeholder="至少 6 位"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={6}
                required
              />
            </label>

            {error && (
              <p className="account-alert is-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="account-alert is-info" role="status">
                {notice}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting
                ? mode === 'signin'
                  ? '正在登录…'
                  : '正在注册…'
                : mode === 'signin'
                  ? '登录'
                  : '注册并登录'}
            </button>
          </form>

          <p className="account-hint muted">
            首次登录会自动合并本机与云端的练习记录；之后每次作答与设置变更都会自动同步到云端。
          </p>
        </section>
      )}
    </div>
  )
}
