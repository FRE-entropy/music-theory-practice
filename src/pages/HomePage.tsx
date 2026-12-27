// 首页：品牌区、今日进度、看谱/听音模式开关、练习模块入口与错题本入口
import { useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Difficulty, ModuleId } from '../core/types'
import { getStats } from '../data/progress'
import { useTodayTimestamp } from '../hooks/useTodayTimestamp'
import { useAuth } from '../state/AuthProvider'
import { usePractice } from '../state/PracticeProvider'
import './HomePage.css'

/** 练习模式：看谱 / 听音 */
type PracticeMode = 'visual' | 'ear'

/** 首页模式偏好的本地存储键 */
const PRACTICE_MODE_STORAGE_KEY = 'mtp:practice-mode'

/** 读取上次选择的练习模式，默认看谱 */
function loadPracticeMode(): PracticeMode {
  try {
    return globalThis.localStorage?.getItem(PRACTICE_MODE_STORAGE_KEY) === 'ear' ? 'ear' : 'visual'
  } catch {
    return 'visual'
  }
}

/** 保存练习模式，便于从练习页返回后保持选择 */
function savePracticeMode(mode: PracticeMode): void {
  try {
    globalThis.localStorage?.setItem(PRACTICE_MODE_STORAGE_KEY, mode)
  } catch {
    // 存储不可用时忽略，仅本次会话内生效
  }
}

/** 今日进度圆环半径与周长 */
const RING_RADIUS = 38
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

/** 首页难度入口配置 */
interface DifficultyEntry {
  difficulty: Difficulty
  name: string
  desc: string
}

/** 单个模式下的模块文案与难度说明 */
interface ModeContent {
  desc: string
  entries: DifficultyEntry[]
}

/** 首页模块卡片配置 */
interface ModuleCardConfig {
  moduleId: ModuleId
  title: string
  icon: ReactNode
  tone: 'indigo' | 'amber' | 'teal' | 'violet'
  visual: ModeContent
  ear: ModeContent
}

/** 品牌标识（线性音符） */
function BrandMark(): ReactElement {
  return (
    <span className="home-brandmark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 18V5l10-2v13" />
        <ellipse cx="6.5" cy="18" rx="2.5" ry="2" />
        <ellipse cx="16.5" cy="16" rx="2.5" ry="2" />
      </svg>
    </span>
  )
}

/** 音符认读图标（线性音符） */
function NoteIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5l10-2v13" />
      <ellipse cx="6.5" cy="18" rx="2.5" ry="2" />
      <ellipse cx="16.5" cy="16" rx="2.5" ry="2" />
    </svg>
  )
}

/** 音程识别图标（线性双音/谱线） */
function IntervalIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="7" cy="16" r="2.6" />
      <circle cx="17" cy="7" r="2.6" />
      <path d="M4 20h16" />
      <path d="M9.6 16 14.4 7" strokeDasharray="2 2.4" />
    </svg>
  )
}

/** 和弦识别图标（三个叠放的和弦音） */
function ChordIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="17" r="2.4" />
      <circle cx="12" cy="13" r="2.4" />
      <circle cx="16" cy="9" r="2.4" />
      <path d="M8 14.6V6M12 10.6V3M16 6.6V2" />
    </svg>
  )
}

/** 音阶与调式图标（阶梯式上行的音阶） */
function ScaleIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19h16" />
      <path d="M5 16h2M8.5 14h2M12 12h2M15.5 10h2M19 8h1" />
      <path d="M6 13V9M9.5 11V7M13 9V5M16.5 7V3" />
    </svg>
  )
}

/** 错题本图标（线性书本 + 书签） */
function MistakesIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 4.5h11a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2V4.5Z" />
      <path d="M5 17.5a2 2 0 0 1 2-2h11" />
      <path d="M9.5 4.5v6l2-1.4 2 1.4v-6" />
    </svg>
  )
}

/** 火焰图标（连续打卡） */
function FlameIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-1.4.5-2.4 1.2-3.3C9.8 9.5 11 8 12 3Z" />
      <path d="M12 21a6 6 0 0 0 6-6" />
    </svg>
  )
}

/** 看谱模式图标（谱线与音符） */
function StaffIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 6h16M4 10h16M4 14h16M4 18h16" />
      <ellipse cx="10.5" cy="14" rx="2.2" ry="1.7" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** 听音模式图标（扬声器） */
function SpeakerIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
      <path d="M18 6.5a7.6 7.6 0 0 1 0 11" />
    </svg>
  )
}

/** 四个练习模块的配置（分别提供看谱与听音两种文案） */
const MODULE_CARDS: readonly ModuleCardConfig[] = [
  {
    moduleId: 'note-reading',
    title: '音符认读',
    icon: <NoteIcon />,
    tone: 'indigo',
    visual: {
      desc: '看五线谱，快速认出音名与唱名',
      entries: [
        { difficulty: 'basic', name: '入门', desc: '五线内自然音（高音/低音谱号）' },
        { difficulty: 'intermediate', name: '进阶', desc: '加线与更宽音域' },
        { difficulty: 'advanced', name: '挑战', desc: '常见变化音（♯/♭）' },
      ],
    },
    ear: {
      desc: '听一个音，快速判断音名与唱名',
      entries: [
        { difficulty: 'basic', name: '入门', desc: '自然音听辨（7 个基本音级）' },
        { difficulty: 'intermediate', name: '进阶', desc: '自然音听辨，音域更宽' },
        { difficulty: 'advanced', name: '挑战', desc: '含变化音的单音听辨' },
      ],
    },
  },
  {
    moduleId: 'interval-id',
    title: '音程识别',
    icon: <IntervalIcon />,
    tone: 'amber',
    visual: {
      desc: '看谱面或键盘，判断两音之间的音程',
      entries: [
        { difficulty: 'basic', name: '入门', desc: '二/三/四/五/八度 · 自然音 · 谱面' },
        { difficulty: 'intermediate', name: '进阶', desc: '加入六/七度 · 谱面与键盘' },
        { difficulty: 'advanced', name: '挑战', desc: '增四/减五 · 变化音 · 谱面与键盘' },
      ],
    },
    ear: {
      desc: '听两个音，判断它们之间的音程',
      entries: [
        { difficulty: 'basic', name: '入门', desc: '二/三/四/五/八度 · 自然音' },
        { difficulty: 'intermediate', name: '进阶', desc: '加入六/七度 · 自然音' },
        { difficulty: 'advanced', name: '挑战', desc: '增四/减五 · 变化音' },
      ],
    },
  },
  {
    moduleId: 'chord-id',
    title: '和弦识别',
    icon: <ChordIcon />,
    tone: 'teal',
    visual: {
      desc: '看谱面或键盘，判断和弦的类型与转位',
      entries: [
        { difficulty: 'basic', name: '入门', desc: '大三/小三和弦 · 原位 · 谱面' },
        { difficulty: 'intermediate', name: '进阶', desc: '加入减三/增三 · 含第一转位' },
        { difficulty: 'advanced', name: '挑战', desc: '加入常见七和弦 · 含转位 · 谱面与键盘' },
      ],
    },
    ear: {
      desc: '听和弦音响，判断和弦的类型',
      entries: [
        { difficulty: 'basic', name: '入门', desc: '大三/小三和弦 · 原位' },
        { difficulty: 'intermediate', name: '进阶', desc: '加入减三/增三 · 含第一转位' },
        { difficulty: 'advanced', name: '挑战', desc: '加入常见七和弦 · 含转位' },
      ],
    },
  },
  {
    moduleId: 'scale-id',
    title: '音阶与调式',
    icon: <ScaleIcon />,
    tone: 'violet',
    visual: {
      desc: '看谱面音阶，判断大小调、中古调式与五声音阶',
      entries: [
        { difficulty: 'basic', name: '入门', desc: '大调/自然小调/和声小调/小调五声' },
        { difficulty: 'intermediate', name: '进阶', desc: '加入大调五声/旋律小调/多利亚/混合利底亚' },
        { difficulty: 'advanced', name: '挑战', desc: '中古调式 · 布鲁斯 · 全音阶/半音阶 · 日本音阶' },
      ],
    },
    ear: {
      desc: '听一段上行的音阶，判断它属于什么音阶或调式',
      entries: [
        { difficulty: 'basic', name: '入门', desc: '大调/自然小调/和声小调/小调五声' },
        { difficulty: 'intermediate', name: '进阶', desc: '加入大调五声/旋律小调/多利亚/混合利底亚' },
        { difficulty: 'advanced', name: '挑战', desc: '中古调式 · 布鲁斯 · 全音阶/半音阶 · 日本音阶' },
      ],
    },
  },
]

/** 模块卡片 */
function ModuleCard({
  config,
  mode,
  answered,
  accuracy,
}: {
  config: ModuleCardConfig
  mode: PracticeMode
  answered: number
  accuracy: number
}): ReactElement {
  const content = mode === 'ear' ? config.ear : config.visual
  const hasPracticed = answered > 0
  const statText = hasPracticed
    ? `已练 ${answered} 题 · 正确率 ${Math.round(accuracy * 100)}%`
    : '尚未开始 · 从入门练起'

  return (
    <section className={`home-module home-module--${config.tone}`}>
      <header className="home-module__head">
        <span className="home-module__icon" aria-hidden="true">
          {config.icon}
        </span>
        <div className="home-module__titles">
          <h2>{config.title}</h2>
          <p className="muted">{content.desc}</p>
          <p className={`home-module__stat${hasPracticed ? '' : ' is-empty'}`}>{statText}</p>
        </div>
      </header>

      <div className="home-module__entries">
        {content.entries.map((entry) => (
          <Link
            key={entry.difficulty}
            to={`/practice?module=${config.moduleId}&difficulty=${entry.difficulty}${mode === 'ear' ? '&mode=ear' : ''}`}
            className="home-entry"
          >
            <span className="home-entry__name">{entry.name}</span>
            <span className="home-entry__desc">{entry.desc}</span>
            <svg className="home-entry__arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </Link>
        ))}
        <Link
          to={`/custom?module=${config.moduleId}${mode === 'ear' ? '&mode=ear' : ''}`}
          className="home-entry home-entry--custom"
        >
          <span className="home-entry__name">自定义</span>
          <span className="home-entry__desc">
            {mode === 'ear' ? '自选题型，定制听音练习' : '自选题型，定制看谱练习'}
          </span>
          <svg className="home-entry__arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </Link>
      </div>
    </section>
  )
}

export default function HomePage(): ReactElement {
  const { state } = usePractice()
  const { initializing, user } = useAuth()
  const now = useTodayTimestamp()
  const stats = getStats(state, now)
  const accountLabel = user ? (user.email ?? '已登录') : initializing ? '加载中' : '未登录'
  const accountAriaLabel = user
    ? `已登录 ${user.email ?? ''}，点击管理账号`
    : '未登录，点击登录'
  const [mode, setMode] = useState<PracticeMode>(() => loadPracticeMode())
  const goalReached = stats.todayAnswered >= stats.dailyGoal
  const mistakeCount = state.mistakes.length
  const accuracyPercent = Math.round(stats.accuracy * 100)
  const goalRatio = stats.dailyGoal > 0 ? Math.min(1, stats.todayAnswered / stats.dailyGoal) : 0
  const ringOffset = RING_CIRCUMFERENCE * (1 - goalRatio)
  const remaining = Math.max(0, stats.dailyGoal - stats.todayAnswered)

  const handleModeChange = (next: PracticeMode) => {
    setMode(next)
    savePracticeMode(next)
  }

  return (
    <div className="page home-page">
      {/* 品牌区 */}
      <header className="home-hero">
        <div className="home-hero__brand">
          <BrandMark />
          <div className="home-hero__text">
            <h1>乐理练习</h1>
            <p className="muted">每天一点，把乐理练成直觉</p>
          </div>
        </div>
        <div className="home-hero__side">
          <Link
            to="/account"
            className={`home-account${user ? ' is-signed-in' : ''}`}
            aria-label={accountAriaLabel}
          >
            <span className="home-account__dot" aria-hidden="true" />
            <span className="home-account__text">{accountLabel}</span>
          </Link>
          <div className="home-streak" aria-label={`连续打卡 ${stats.streakDays} 天`}>
            <span className="home-streak__icon" aria-hidden="true">
              <FlameIcon />
            </span>
            <span className="home-streak__text">
              {stats.streakDays > 0 ? `连续 ${stats.streakDays} 天` : '今天开始打卡'}
            </span>
          </div>
        </div>
      </header>

      {/* 今日进度卡：圆环进度 + 累计指标 */}
      <section className="card home-today" aria-label="今日进度">
        <div className="home-today__main">
          <div className="home-today__ring" aria-hidden="true">
            <svg className="home-ring" viewBox="0 0 96 96">
              <circle className="home-ring__track" cx="48" cy="48" r={RING_RADIUS} />
              <circle
                className={`home-ring__value${goalReached ? ' is-done' : ''}`}
                cx="48"
                cy="48"
                r={RING_RADIUS}
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 48 48)"
              />
            </svg>
            <div className="home-ring__text">
              <strong>{stats.todayAnswered}</strong>
              <span>/ {stats.dailyGoal} 题</span>
            </div>
          </div>

          <div className="home-today__info">
            <div className="home-today__row">
              <h2 className="home-today__title">今日进度</h2>
              {goalReached && <span className="home-today__done">已达成</span>}
            </div>
            <p className="home-today__hint">
              {goalReached
                ? '今日目标已完成，手感正热，继续保持这份节奏吧！'
                : `再练 ${remaining} 题即可完成今日目标`}
            </p>
          </div>
        </div>

        <dl className="home-today__metrics">
          <div>
            <dt>累计题数</dt>
            <dd>{stats.totalAnswered}</dd>
          </div>
          <div>
            <dt>累计正确率</dt>
            <dd>{stats.totalAnswered > 0 ? `${accuracyPercent}%` : '—'}</dd>
          </div>
          <div>
            <dt>待复习错题</dt>
            <dd>{mistakeCount}</dd>
          </div>
        </dl>
      </section>

      {/* 练习模式开关：看谱 / 听音 */}
      <section className="home-mode" aria-label="练习模式">
        <div className="home-mode__switch" role="group" aria-label="选择练习模式">
          <button
            type="button"
            className={`home-mode__btn${mode === 'visual' ? ' is-active' : ''}`}
            aria-pressed={mode === 'visual'}
            onClick={() => handleModeChange('visual')}
          >
            <StaffIcon />
            看谱
          </button>
          <button
            type="button"
            className={`home-mode__btn${mode === 'ear' ? ' is-active' : ''}`}
            aria-pressed={mode === 'ear'}
            onClick={() => handleModeChange('ear')}
          >
            <SpeakerIcon />
            听音
          </button>
        </div>
        <p className="home-mode__hint muted">
          {mode === 'visual'
            ? '看谱面或键盘作答，适合识谱练习'
            : '只凭声音判断，不看谱面，适合听辨练习'}
        </p>
      </section>

      {/* 四个练习模块：按当前模式进入对应练习 */}
      <div className="home-modules">
        {MODULE_CARDS.map((config) => {
          const moduleStat = stats.byModule[config.moduleId]
          return (
            <ModuleCard
              key={config.moduleId}
              config={config}
              mode={mode}
              answered={moduleStat.answered}
              accuracy={moduleStat.accuracy}
            />
          )
        })}
      </div>

      {/* 错题本入口 */}
      <Link to="/mistakes" className={`card home-mistakes${mistakeCount > 0 ? ' has-mistakes' : ''}`}>
        <span className="home-mistakes__icon" aria-hidden="true">
          <MistakesIcon />
        </span>
        <div className="home-mistakes__main">
          <div className="home-mistakes__title">
            <h2>错题本</h2>
            <span className={`home-mistakes__count${mistakeCount > 0 ? ' has-mistakes' : ''}`}>
              {mistakeCount > 0 ? `${mistakeCount} 道待复习` : '暂无错题'}
            </span>
          </div>
          <p className="home-mistakes__desc muted">把做错的题收进来，重练答对就能移出</p>
        </div>
        <span className="home-mistakes__arrow" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </span>
      </Link>
    </div>
  )
}
