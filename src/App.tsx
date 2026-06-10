import { useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import SiteShell from '@/components/SiteShell'
import Home from '@/pages/Home'
import Post from '@/pages/Post'
import Agent from '@/pages/Agent'
import About from '@/pages/About'
import Games from '@/pages/Games'
import Messages from '@/pages/Messages'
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

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrated, hydrate])

  useEffect(() => {
    if (hydrated) void refreshMe()
  }, [hydrated, refreshMe])

  return (
    <Router>
      <SiteShell>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/post/:slug" element={<Post />} />
          <Route path="/agent" element={<Agent />} />
          <Route path="/games" element={<Games />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/about" element={<About />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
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
