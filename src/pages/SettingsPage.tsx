// 设置页：账号与同步入口、显示方式、音效、每日目标与学习数据说明
import type { ReactElement } from 'react'
import { Link } from 'react-router-dom'
import type { DisplayMode, IntervalPlayback } from '../core/types'
import { formatPitchClass } from '../core/notes'
import { playPitches } from '../audio/player'
import { getStats } from '../data/progress'
import { useAuth } from '../state/AuthProvider'
import { usePractice } from '../state/PracticeProvider'
import { describeSyncPhase, formatSyncTime } from '../sync/types'
import './SettingsPage.css'

/** 显示方式选项 */
const DISPLAY_MODE_OPTIONS: readonly { value: DisplayMode; label: string }[] = [
  { value: 'letter', label: '音名' },
  { value: 'solfege', label: '唱名' },
  { value: 'both', label: '音名+唱名' },
]

/** 音程默认播放方式选项 */
const INTERVAL_PLAYBACK_OPTIONS: readonly { value: IntervalPlayback; label: string }[] = [
  { value: 'sequential', label: '先后播放' },
  { value: 'together', label: '同时播放' },
]

/** 每日目标选项 */
const DAILY_GOAL_OPTIONS = [10, 20, 30, 50] as const

export default function SettingsPage(): ReactElement {
  const { configured, user } = useAuth()
  const { state, updateSettings, syncStatus } = usePractice()
  const { settings } = state
  const stats = getStats(state)
  // 用 F♯ 作为示例，直观展示当前显示方式下的效果
  const previewText = formatPitchClass('F#', settings.displayMode)

  // 试听：按当前默认音程播放方式播放 C4–E4，便于确认音量与音色
  const handlePreviewSound = () => {
    playPitches(
      [
        { letter: 'C', accidental: 0, octave: 4 },
        { letter: 'E', accidental: 0, octave: 4 },
      ],
      settings.intervalPlayback,
    )
  }

  return (
    <div className="page settings-page">
      <header className="settings-head">
        <h1>设置</h1>
        <p className="muted">按自己的习惯调整练习体验</p>
      </header>

      {/* 账号与同步 */}
      <section className="card settings-card" aria-label="账号与同步">
        <div className="settings-account">
          <div className="settings-account__info">
            <h2 className="settings-card__title">账号与同步</h2>
            <p className="settings-note muted">
              {!configured
                ? '云端同步未配置，当前学习记录仅保存在本机浏览器'
                : user
                  ? `已登录 ${user.email ?? ''}，学习记录会自动同步到云端`
                  : '登录账号后，可在多台设备间自动同步学习记录'}
            </p>
          </div>
          <Link to="/account" className="btn settings-account__btn">
            {user ? '账号管理' : configured ? '登录 / 注册' : '查看说明'}
          </Link>
        </div>
        {configured && user && (
          <div className="settings-account__status">
            <span className={`settings-sync-pill is-${syncStatus.phase}`}>
              {describeSyncPhase(syncStatus.phase)}
            </span>
            {syncStatus.lastSyncedAt !== null && (
              <span className="muted">上次同步 {formatSyncTime(syncStatus.lastSyncedAt)}</span>
            )}
          </div>
        )}
      </section>

      {/* 练习偏好 */}
      <section className="card settings-card" aria-label="练习偏好">
        <h2 className="settings-card__title">练习偏好</h2>

        <div className="settings-item">
          <div className="settings-item__label">
            <span className="settings-item__name">显示方式</span>
            <span className="settings-item__hint muted">选项与解析中的音名展示形式</span>
          </div>
          <div className="settings-item__control">
            <div className="settings-segmented" role="group" aria-label="显示方式">
              {DISPLAY_MODE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`settings-segmented__btn${settings.displayMode === option.value ? ' is-active' : ''}`}
                  aria-pressed={settings.displayMode === option.value}
                  onClick={() => updateSettings({ displayMode: option.value })}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="settings-preview">
              <span className="settings-preview__label">示例</span>
              <span className="settings-preview__value">{previewText}</span>
            </div>
          </div>
        </div>

        <div className="settings-item">
          <div className="settings-item__label">
            <span className="settings-item__name">音效</span>
            <span className="settings-item__hint muted">作答后自动播放音高，关闭后仍可手动试听</span>
          </div>
          <div className="settings-item__control">
            <div className="settings-segmented" role="group" aria-label="音效">
              <button
                type="button"
                className={`settings-segmented__btn${settings.soundEnabled ? ' is-active' : ''}`}
                aria-pressed={settings.soundEnabled}
                onClick={() => updateSettings({ soundEnabled: true })}
              >
                开启
              </button>
              <button
                type="button"
                className={`settings-segmented__btn${!settings.soundEnabled ? ' is-active' : ''}`}
                aria-pressed={!settings.soundEnabled}
                onClick={() => updateSettings({ soundEnabled: false })}
              >
                关闭
              </button>
            </div>
            <button type="button" className="btn btn-ghost settings-sound-test" onClick={handlePreviewSound}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" />
                <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
                <path d="M18 6.5a7.6 7.6 0 0 1 0 11" />
              </svg>
              试听一下
            </button>
          </div>
        </div>

        <div className="settings-item">
          <div className="settings-item__label">
            <span className="settings-item__name">自动播放标准音</span>
            <span className="settings-item__hint muted">
              听音题开始时先播放标准音 A4，默认关闭；关闭后仍可点击题目中的「标准音」按钮
            </span>
          </div>
          <div className="settings-item__control">
            <div className="settings-segmented" role="group" aria-label="自动播放标准音">
              <button
                type="button"
                className={`settings-segmented__btn${settings.autoPlayReferenceTone ? ' is-active' : ''}`}
                aria-pressed={settings.autoPlayReferenceTone}
                onClick={() => updateSettings({ autoPlayReferenceTone: true })}
              >
                开启
              </button>
              <button
                type="button"
                className={`settings-segmented__btn${!settings.autoPlayReferenceTone ? ' is-active' : ''}`}
                aria-pressed={!settings.autoPlayReferenceTone}
                onClick={() => updateSettings({ autoPlayReferenceTone: false })}
              >
                关闭
              </button>
            </div>
          </div>
        </div>

        <div className="settings-item">
          <div className="settings-item__label">
            <span className="settings-item__name">音程默认播放</span>
            <span className="settings-item__hint muted">
              听音题目与作答反馈中，自动播放音程时使用的方式
            </span>
          </div>
          <div className="settings-item__control">
            <div className="settings-segmented" role="group" aria-label="音程默认播放">
              {INTERVAL_PLAYBACK_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`settings-segmented__btn${settings.intervalPlayback === option.value ? ' is-active' : ''}`}
                  aria-pressed={settings.intervalPlayback === option.value}
                  onClick={() => updateSettings({ intervalPlayback: option.value })}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="settings-item">
          <div className="settings-item__label">
            <span className="settings-item__name">每日目标</span>
            <span className="settings-item__hint muted">每天计划练习的题数，当前目标 {settings.dailyGoal} 题</span>
          </div>
          <div className="settings-item__control">
            <div className="settings-segmented" role="group" aria-label="每日目标">
              {DAILY_GOAL_OPTIONS.map((goal) => (
                <button
                  key={goal}
                  type="button"
                  className={`settings-segmented__btn${settings.dailyGoal === goal ? ' is-active' : ''}`}
                  aria-pressed={settings.dailyGoal === goal}
                  onClick={() => updateSettings({ dailyGoal: goal })}
                >
                  {goal} 题
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 学习数据 */}
      <section className="card settings-card" aria-label="学习数据">
        <h2 className="settings-card__title">学习数据</h2>
        <dl className="settings-data">
          <div>
            <dt>累计答题</dt>
            <dd>{stats.totalAnswered} 题</dd>
          </div>
          <div>
            <dt>待复习错题</dt>
            <dd>{state.mistakes.length} 道</dd>
          </div>
          <div>
            <dt>连续打卡</dt>
            <dd>{stats.streakDays} 天</dd>
          </div>
        </dl>
        <p className="settings-note muted">
          练习记录、错题本与设置默认保存在当前浏览器本地；登录账号后会自动与云端双向同步。
        </p>
      </section>

      {/* 关于 */}
      <section className="card settings-card" aria-label="关于">
        <h2 className="settings-card__title">关于</h2>
        <p className="settings-about">乐理练习 Web 版</p>
        <p className="settings-note muted">
          当前包含「音符认读」「音程识别」「和弦识别」三个练习模块。钢琴音色来自 Salamander Grand
          Piano（Alexander Holm，CC BY 3.0）。
        </p>
        <div className="settings-links">
          <a
            className="settings-link"
            href="https://github.com/FRE-entropy/music-theory-practice"
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
              <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.56 9.56 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
            </svg>
            GitHub 仓库
            <span aria-hidden="true">↗</span>
          </a>
          <span className="settings-link settings-link--static">反馈 QQ：2655998023</span>
        </div>
      </section>

      {/* 赞助与支持 */}
      <section className="card settings-card" aria-label="赞助与支持">
        <h2 className="settings-card__title">赞助与支持</h2>
        <p className="settings-note muted">
          如果这个工具对你有帮助，欢迎请作者喝杯咖啡，或推荐给身边正在学乐理的朋友。
        </p>
        <div className="settings-sponsor">
          <img
            className="settings-sponsor__qr"
            src="/sponsor.jpg"
            alt="赞助收款码"
            width={180}
            height={246}
            loading="lazy"
          />
          <div className="settings-sponsor__info">
            <p className="settings-sponsor__title">扫码即可赞助</p>
            <p className="muted">反馈 / 交流 QQ：2655998023</p>
          </div>
        </div>
      </section>
    </div>
  )
}
