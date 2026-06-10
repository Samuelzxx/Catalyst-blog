import { useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import SiteShell from '@/components/SiteShell'
import { apiFetch } from '@/lib/api'
import Home from '@/pages/Home'
import Post from '@/pages/Post'
import Agent from '@/pages/Agent'
import About from '@/pages/About'
import AccountSettings from '@/pages/AccountSettings'
import Games from '@/pages/Games'
import { ChessPage, DinoJumpPage, Game2048Page, MemoryPage, MinesweeperPage, TicTacToePage } from '@/pages/GameDetails'
import Messages from '@/pages/Messages'
import ResetPassword from '@/pages/ResetPassword'
import VerifyEmail from '@/pages/VerifyEmail'
import AdminLogin from '@/pages/admin/Login'
import AdminRegister from '@/pages/admin/Register'
import AdminPosts from '@/pages/admin/Posts'
import AdminEditor from '@/pages/admin/Editor'
import AdminUsers from '@/pages/admin/Users'
import { useAuthStore } from '@/stores/authStore'

export default function App() {
  const hydrate = useAuthStore(s => s.hydrate)
  const hydrated = useAuthStore(s => s.hydrated)
  const refreshMe = useAuthStore(s => s.refreshMe)
  const user = useAuthStore(s => s.user)

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrated, hydrate])

  useEffect(() => {
    if (hydrated) void refreshMe()
  }, [hydrated, refreshMe])

  useEffect(() => {
    if (!hydrated || !user) return

    const heartbeat = () => apiFetch<{ ok: true }>('/api/v1/games/presence/heartbeat', {
      method: 'POST',
      body: JSON.stringify({}),
    }).catch(() => undefined)

    void heartbeat()
    const timer = window.setInterval(() => {
      void heartbeat()
    }, 15_000)

    return () => {
      window.clearInterval(timer)
    }
  }, [hydrated, user])

  return (
    <Router>
      <SiteShell>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/post/:slug" element={<Post />} />
          <Route path="/agent" element={<Agent />} />
          <Route path="/games" element={<Games />} />
          <Route path="/games/tic-tac-toe" element={<TicTacToePage />} />
          <Route path="/games/dino-jump" element={<DinoJumpPage />} />
          <Route path="/games/2048" element={<Game2048Page />} />
          <Route path="/games/minesweeper" element={<MinesweeperPage />} />
          <Route path="/games/memory" element={<MemoryPage />} />
          <Route path="/games/snake" element={<Navigate to="/games/memory" replace />} />
          <Route path="/games/chess" element={<ChessPage />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/account" element={<AccountSettings />} />
          <Route path="/about" element={<About />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/register" element={<AdminRegister />} />
          <Route path="/admin/posts" element={<AdminPosts />} />
          <Route path="/admin/users" element={<AdminUsers />} />
          <Route path="/admin/editor" element={<AdminEditor />} />
          <Route path="/admin/editor/:id" element={<AdminEditor />} />
          <Route path="/admin" element={<Navigate to="/admin/posts" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SiteShell>
    </Router>
  )
}
