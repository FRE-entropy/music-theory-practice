// 学习统计页：总览指标、分模块正确率、近 7 天练习量柱状图与练习引导
import type { ReactElement, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ProgressBar } from '../components'
import type { ModuleId } from '../core/types'
import { getStats } from '../data/progress'
import { getLastPracticePath } from '../data/lastPractice'
import { useTodayTimestamp } from '../hooks/useTodayTimestamp'
import { usePractice } from '../state/PracticeProvider'
import './StatsPage.css'

/** 分模块统计的展示配置 */
interface ModuleStatConfig {
  moduleId: ModuleId
  title: string
  icon: ReactNode
  /** 卡片与图标色调 */
  tone: 'indigo' | 'amber' | 'teal' | 'violet'
  /** 进度条色调 */
  barTone: 'primary' | 'accent' | 'success'
}

/** 音符认读图标（线性音符，与首页呼应） */
function NoteIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5l10-2v13" />
      <ellipse cx="6.5" cy="18" rx="2.5" ry="2" />
      <ellipse cx="16.5" cy="16" rx="2.5" ry="2" />
    </svg>
  )
}

/** 音程识别图标（线性双音） */
function IntervalIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19h16" />
      <path d="M5 16h2M8.5 14h2M12 12h2M15.5 10h2M19 8h1" />
      <path d="M6 13V9M9.5 11V7M13 9V5M16.5 7V3" />
    </svg>
  )
}

/** 累计答题图标（对勾圆环） */
function TotalIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="m8.4 12.4 2.4 2.4 4.8-5.2" />
    </svg>
  )
}

/** 总正确率图标（靶心） */
function AccuracyIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** 连续打卡图标（火焰） */
function FlameIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-1.4.5-2.4 1.2-3.3C9.8 9.5 11 8 12 3Z" />
      <path d="M12 21a6 6 0 0 0 6-6" />
    </svg>
  )
}

/** 今日进度图标（日历） */
function TodayIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="5.5" width="16" height="14" rx="2.5" />
      <path d="M8 3.5v4M16 3.5v4M4 10h16" />
    </svg>
  )
}

/** 空状态引导图标（唱片/音符） */
function SparkNoteIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18V5l10-2v13" />
      <ellipse cx="6.5" cy="18" rx="2.5" ry="2" />
      <ellipse cx="16.5" cy="16" rx="2.5" ry="2" />
      <path d="M5 3.5 5.7 5.3 7.5 6 5.7 6.7 5 8.5 4.3 6.7 2.5 6 4.3 5.3Z" />
    </svg>
  )
}

/** 按钮内箭头图标 */
function ArrowIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 6 6 6-6 6" />
    </svg>
  )
}

/** 四个练习模块的统计展示配置 */
const MODULE_STATS: readonly ModuleStatConfig[] = [
  {
    moduleId: 'note-reading',
    title: '音符认读',
    icon: <NoteIcon />,
    tone: 'indigo',
    barTone: 'primary',
  },
  {
    moduleId: 'interval-id',
    title: '音程识别',
    icon: <IntervalIcon />,
    tone: 'amber',
    barTone: 'accent',
  },
  {
    moduleId: 'chord-id',
    title: '和弦识别',
    icon: <ChordIcon />,
    tone: 'teal',
    barTone: 'success',
  },
  {
    moduleId: 'scale-id',
    title: '音阶与调式',
    icon: <ScaleIcon />,
    tone: 'violet',
    barTone: 'primary',
  },
]

/** 把 YYYY-MM-DD 转成「12月22日」，用于柱状图提示文案 */
function formatMonthDay(dateKey: string): string {
  const parts = dateKey.split('-')
  const month = Number(parts[1] ?? 0)
  const day = Number(parts[2] ?? 0)
  return `${month}月${day}日`
}

export default function StatsPage(): ReactElement {
  const { state } = usePractice()
  const now = useTodayTimestamp()
  const stats = getStats(state, now)
  const lastPracticePath = getLastPracticePath()

  const accuracyPercent = Math.round(stats.accuracy * 100)
  const goalReached = stats.todayAnswered >= stats.dailyGoal
  const remainingToday = Math.max(0, stats.dailyGoal - stats.todayAnswered)
  const hasRecords = stats.totalAnswered > 0

  // 近 7 天柱状图：以最大值作为满高基准，全为 0 时用 1 避免除零
  const maxAnswered = Math.max(...stats.last7Days.map((day) => day.answered), 1)
  const weekTotal = stats.last7Days.reduce((sum, day) => sum + day.answered, 0)
  const chartSummary = stats.last7Days
    .map((day) => `${formatMonthDay(day.date)} ${day.weekdayLabel} ${day.answered} 题`)
    .join('，')

  return (
    <div className="page stats-page">
      {/* 标题区 */}
      <header className="stats-hero">
        <div className="stats-hero__text">
          <h1>学习统计</h1>
          <p className="muted">看见每一次练习的积累</p>
        </div>
        <div
          className="stats-hero__pill"
          aria-label={stats.streakDays > 0 ? `连续打卡 ${stats.streakDays} 天` : '今天开始打卡'}
        >
          <span className="stats-hero__pill-icon" aria-hidden="true">
            <FlameIcon />
          </span>
          <span>{stats.streakDays > 0 ? `连续 ${stats.streakDays} 天` : '今天开始打卡'}</span>
        </div>
      </header>

      {/* 总览统计：2×2 移动端 / 四列宽屏 */}
      <section className="stats-overview" aria-label="学习总览">
        <h2 className="sr-only">学习总览</h2>

        {/* 累计答题 */}
        <article className="stats-metric">
          <div className="stats-metric__head">
            <span className="stats-metric__icon stats-metric__icon--indigo" aria-hidden="true">
              <TotalIcon />
            </span>
            <span className="stats-metric__label">累计答题</span>
          </div>
          <p className="stats-metric__value stats-metric__value--primary">
            <strong>{stats.totalAnswered}</strong>
            <span className="stats-metric__unit">题</span>
          </p>
          <div className="stats-metric__bottom">
            <p className="stats-metric__sub">答对 {stats.totalCorrect} 题</p>
          </div>
        </article>

        {/* 总正确率 */}
        <article className="stats-metric">
          <div className="stats-metric__head">
            <span className="stats-metric__icon stats-metric__icon--success" aria-hidden="true">
              <AccuracyIcon />
            </span>
            <span className="stats-metric__label">总正确率</span>
          </div>
          <p className="stats-metric__value stats-metric__value--success">
            <strong>{accuracyPercent}</strong>
            <span className="stats-metric__unit">%</span>
          </p>
          <div className="stats-metric__bottom">
            <ProgressBar
              value={stats.accuracy * 100}
              max={100}
              tone="success"
              label="总正确率"
            />
            <p className="stats-metric__sub">
              {hasRecords ? `答对 ${stats.totalCorrect} / ${stats.totalAnswered} 题` : '暂无练习记录'}
            </p>
          </div>
        </article>

        {/* 连续打卡 */}
        <article className="stats-metric">
          <div className="stats-metric__head">
            <span className="stats-metric__icon stats-metric__icon--amber" aria-hidden="true">
              <FlameIcon />
            </span>
            <span className="stats-metric__label">连续打卡</span>
          </div>
          <p className="stats-metric__value stats-metric__value--amber">
            <strong>{stats.streakDays}</strong>
            <span className="stats-metric__unit">天</span>
          </p>
          <div className="stats-metric__bottom">
            <p className="stats-metric__sub">
              {stats.streakDays > 0 ? '连续打卡中，继续保持' : '今天开始打卡'}
            </p>
          </div>
        </article>

        {/* 今日进度 */}
        <article className="stats-metric">
          <div className="stats-metric__head">
            <span className="stats-metric__icon stats-metric__icon--indigo" aria-hidden="true">
              <TodayIcon />
            </span>
            <span className="stats-metric__label">今日进度</span>
          </div>
          <p className="stats-metric__value stats-metric__value--primary">
            <strong>{stats.todayAnswered}</strong>
            <span className="stats-metric__slash" aria-hidden="true">/</span>
            <strong className="stats-metric__goal">{stats.dailyGoal}</strong>
            <span className="stats-metric__unit">题</span>
          </p>
          <div className="stats-metric__bottom">
            <ProgressBar
              value={stats.todayAnswered}
              max={stats.dailyGoal}
              tone={goalReached ? 'success' : 'primary'}
              label="今日练习进度"
            />
            {goalReached ? (
              <p className="stats-metric__sub">
                <span className="stats-goal-done">已达成</span>
              </p>
            ) : (
              <p className="stats-metric__sub">还差 {remainingToday} 题</p>
            )}
          </div>
        </article>
      </section>

      {/* 分模块正确率 */}
      <section className="card stats-modules" aria-labelledby="stats-modules-title">
        <header className="stats-section-head">
          <h2 id="stats-modules-title">分模块正确率</h2>
          <p className="muted stats-section-head__hint">看看四个模块各自的表现</p>
        </header>

        <div className="stats-module-list">
          {MODULE_STATS.map((config) => {
            const moduleStat = stats.byModule[config.moduleId]
            const hasModuleRecords = moduleStat.answered > 0
            const modulePercent = hasModuleRecords ? Math.round(moduleStat.accuracy * 100) : 0

            return (
              <article
                key={config.moduleId}
                className={`stats-module stats-module--${config.tone}${hasModuleRecords ? '' : ' is-empty'}`}
              >
                <div className="stats-module__head">
                  <span className="stats-module__icon" aria-hidden="true">
                    {config.icon}
                  </span>
                  <div className="stats-module__titles">
                    <h3>{config.title}</h3>
                    <p className="muted">
                      {hasModuleRecords
                        ? `已答 ${moduleStat.answered} 题 · 答对 ${moduleStat.correct} 题`
                        : '暂无练习记录'}
                    </p>
                  </div>
                  <span
                    className="stats-module__percent"
                    aria-label={`${config.title}正确率 ${modulePercent}%`}
                  >
                    {modulePercent}%
                  </span>
                </div>
                <ProgressBar
                  value={hasModuleRecords ? moduleStat.accuracy * 100 : 0}
                  max={100}
                  tone={config.barTone}
                  label={`${config.title}正确率`}
                />
              </article>
            )
          })}
        </div>
      </section>

      {/* 近 7 天练习量柱状图 */}
      <section className="card stats-chart-card" aria-labelledby="stats-chart-title">
        <header className="stats-section-head">
          <h2 id="stats-chart-title">近 7 天练习量</h2>
          <p className="muted stats-section-head__hint">每天的一点积累，都在这里</p>
        </header>

        <div className="stats-chart" role="img" aria-label={`近 7 天练习量柱状图：${chartSummary}`}>
          {stats.last7Days.map((day) => {
            const barPercent = day.answered > 0 ? Math.max((day.answered / maxAnswered) * 100, 6) : 0
            const barLabel = `${formatMonthDay(day.date)} ${day.weekdayLabel}：${day.answered} 题`
            const barClassName = [
              'stats-bar',
              day.isToday ? 'is-today' : '',
              day.answered === 0 ? 'is-zero' : '',
            ]
              .filter(Boolean)
              .join(' ')

            return (
              <div key={day.date} className={barClassName} title={barLabel}>
                <span className="stats-bar__value">{day.answered}</span>
                <div className="stats-bar__track">
                  <div
                    className="stats-bar__fill"
                    style={{ height: day.answered === 0 ? '3px' : `${barPercent}%` }}
                  />
                </div>
                <span className="stats-bar__weekday">{day.weekdayLabel}</span>
                <span className="stats-bar__today">{day.isToday ? '今天' : '\u00A0'}</span>
              </div>
            )
          })}
        </div>

        <p className="stats-chart__foot muted">近 7 天共练习 {weekTotal} 题</p>
      </section>

      {/* 空状态引导 / 再练一组 */}
      {hasRecords ? (
        <div className="stats-actions">
          <Link to={lastPracticePath} className="btn btn-block">
            再练一组
            <ArrowIcon />
          </Link>
        </div>
      ) : (
        <section className="card stats-empty" aria-label="开始练习引导">
          <span className="stats-empty__icon" aria-hidden="true">
            <SparkNoteIcon />
          </span>
          <h2>还没有练习记录</h2>
          <p className="muted">完成第一组练习后，这里就会亮起来</p>
          <Link to="/" className="btn btn-primary btn-block">
            去练习
          </Link>
        </section>
      )}
    </div>
  )
}
