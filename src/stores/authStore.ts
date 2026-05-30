import { create } from 'zustand'
import { apiFetch } from '@/lib/api'

export type AuthUser = {
  id: string
  username: string
  email: string
  role: 'admin' | 'user'
  emailVerified: boolean
  mutedUntil: string | null
}

type AuthState = {
  user: AuthUser | null
  token: string | null
  hydrated: boolean
  hydrate: () => void
  setAuth: (token: string, user: AuthUser) => void
  clear: () => void
  refreshMe: () => Promise<void>
}

const STORAGE_KEY = 'blog_auth_token'

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  hydrated: false,
  hydrate: () => {
    const token = localStorage.getItem(STORAGE_KEY)
    set({ token, hydrated: true })
  },
  setAuth: (token, user) => {
    localStorage.setItem(STORAGE_KEY, token)
    set({ token, user })
  },
  clear: () => {
    localStorage.removeItem(STORAGE_KEY)
    set({ token: null, user: null })
  },
  refreshMe: async () => {
    const token = get().token
    if (!token) {
      set({ user: null })
      return
    }
    try {
      const me = await apiFetch<AuthUser>('/api/v1/users/me')
      set({ user: me })
    } catch {
      get().clear()
    }
  },
}))
