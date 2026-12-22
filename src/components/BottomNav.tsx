// 底部导航：固定底部，包含首页 / 错题本 / 统计 / 设置四个入口
import type { ReactElement } from 'react'
import { NavLink } from 'react-router-dom'
import { usePractice } from '../state/PracticeProvider'
import './BottomNav.css'

/** 首页图标（线性房屋） */
function HomeIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M9.5 20v-5.5h5V20" />
    </svg>
  )
}

/** 错题本图标（线性书本 + 书签） */
function MistakesIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 4.5h11a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2V4.5Z" />
      <path d="M5 17.5a2 2 0 0 1 2-2h11" />
      <path d="M9.5 4.5v6l2-1.4 2 1.4v-6" />
    </svg>
  )
}

/** 统计图标（线性柱状图） */
function StatsIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h16" />
      <path d="M7 20v-7" />
      <path d="M12 20V6" />
      <path d="M17 20v-10" />
    </svg>
  )
}

/** 设置图标（齿轮） */
function SettingsIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.08A1.7 1.7 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.08a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51.88Z" />
    </svg>
  )
}

export function BottomNav(): ReactElement {
  const { state } = usePractice()
  const mistakeCount = state.mistakes.length

  return (
    <nav className="bottom-nav" aria-label="主导航">
      <div className="bottom-nav__inner">
        <NavLink to="/" end className={({ isActive }) => `bottom-nav__item${isActive ? ' is-active' : ''}`}>
          <span className="bottom-nav__icon">
            <HomeIcon />
          </span>
          <span className="bottom-nav__label">首页</span>
        </NavLink>

        <NavLink
          to="/mistakes"
          className={({ isActive }) => `bottom-nav__item${isActive ? ' is-active' : ''}`}
        >
          <span className="bottom-nav__icon">
            <MistakesIcon />
            {mistakeCount > 0 && (
              <span className="bottom-nav__badge" aria-label={`${mistakeCount} 道错题`}>
                {mistakeCount > 99 ? '99+' : mistakeCount}
              </span>
            )}
          </span>
          <span className="bottom-nav__label">错题本</span>
        </NavLink>

        <NavLink
          to="/stats"
          className={({ isActive }) => `bottom-nav__item${isActive ? ' is-active' : ''}`}
        >
          <span className="bottom-nav__icon">
            <StatsIcon />
          </span>
          <span className="bottom-nav__label">统计</span>
        </NavLink>

        <NavLink
          to="/settings"
          className={({ isActive }) => `bottom-nav__item${isActive ? ' is-active' : ''}`}
        >
          <span className="bottom-nav__icon">
            <SettingsIcon />
          </span>
          <span className="bottom-nav__label">设置</span>
        </NavLink>
      </div>
    </nav>
  )
}
