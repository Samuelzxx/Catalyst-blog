import { create } from 'zustand'
import { ApiError, apiFetch } from '@/lib/api'

export type AuthUser = {
  id: string
  username: string
  email: string
  role: 'owner' | 'admin' | 'user'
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
const USER_STORAGE_KEY = 'blog_auth_user'

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  hydrated: false,
  hydrate: () => {
    const token = localStorage.getItem(STORAGE_KEY)
    const rawUser = localStorage.getItem(USER_STORAGE_KEY)
    let user: AuthUser | null = null

    if (rawUser) {
      try {
        user = JSON.parse(rawUser) as AuthUser
      } catch {
        localStorage.removeItem(USER_STORAGE_KEY)
      }
    }

    set({ token, user, hydrated: true })
  },
  setAuth: (token, user) => {
    localStorage.setItem(STORAGE_KEY, token)
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    set({ token, user })
  },
  clear: () => {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(USER_STORAGE_KEY)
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
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(me))
      set({ user: me })
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403 || error.status === 404)) {
        get().clear()
        return
      }
      set({ user: get().user })
    }
  },
}))
