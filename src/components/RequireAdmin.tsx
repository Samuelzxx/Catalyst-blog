import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'

export default function RequireAdmin({ children }: { children: ReactNode }) {
  const location = useLocation()
  const hydrated = useAuthStore(s => s.hydrated)
  const token = useAuthStore(s => s.token)
  const user = useAuthStore(s => s.user)
  const hydrate = useAuthStore(s => s.hydrate)

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrated, hydrate])

  if (!hydrated) return null
  if (!token) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  if (!user) return null
  if (user.role !== 'admin' && user.role !== 'owner') return <Navigate to="/" replace />
  return children
}
