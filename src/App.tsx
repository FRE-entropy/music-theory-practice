// 应用根组件：接入认证与练习状态 Provider、路由与底部导航
import { useEffect } from 'react'
import type { ReactElement } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { preloadPianoSamples } from './audio/player'
import { BottomNav } from './components'
import { AuthProvider } from './state/AuthProvider'
import { PracticeProvider } from './state/PracticeProvider'
import HomePage from './pages/HomePage'
import PracticePage from './pages/PracticePage'
import MistakesPage from './pages/MistakesPage'
import SettingsPage from './pages/SettingsPage'
import StatsPage from './pages/StatsPage'
import AccountPage from './pages/AccountPage'
import CustomPracticePage from './pages/CustomPracticePage'
import './App.css'

/** 路由切换时回到页面顶部，避免从长页面进入练习页时停在底部 */
function ScrollToTop(): null {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

/** 路由内容与布局：练习页为沉浸式流程，不显示底部导航 */
function AppLayout(): ReactElement {
  const location = useLocation()
  const showNav = location.pathname !== '/practice' && location.pathname !== '/custom'

  // 页面加载后在后台预下载钢琴采样，首次播放时无需等待网络
  useEffect(() => {
    preloadPianoSamples()
  }, [])

  return (
    <div className={`app-shell${showNav ? '' : ' app-shell--immersive'}`}>
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/practice" element={<PracticePage />} />
          <Route path="/mistakes" element={<MistakesPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/custom" element={<CustomPracticePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {showNav && <BottomNav />}
    </div>
  )
}

export default function App(): ReactElement {
  return (
    <AuthProvider>
      <PracticeProvider>
        <BrowserRouter>
          <ScrollToTop />
          <AppLayout />
        </BrowserRouter>
      </PracticeProvider>
    </AuthProvider>
  )
}
