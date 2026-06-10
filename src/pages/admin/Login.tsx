import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'

type AuthResponse = {
  user: {
    id: string
    username: string
    email: string
    role: 'owner' | 'admin' | 'user'
    emailVerified: boolean
    mutedUntil: string | null
  }
  accessToken: string
}

export default function AdminLogin() {
  const navigate = useNavigate()
  const location = useLocation()
  const setAuth = useAuthStore(s => s.setAuth)
  const hydrate = useAuthStore(s => s.hydrate)
  const hydrated = useAuthStore(s => s.hydrated)

  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrated, hydrate])

  const from = (location.state as any)?.from as string | undefined

  const submit = async () => {
    setError(null)
    setPending(true)
    try {
      const data = await apiFetch<AuthResponse>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ account, password }),
      })
      setAuth(data.accessToken, data.user)
      navigate(from || '/admin/posts', { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : '登录失败')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <div className="text-lg font-semibold">后台登录</div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">使用用户名或邮箱登录</div>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <input
            value={account}
            onChange={e => setAccount(e.target.value)}
            placeholder="用户名 / 邮箱"
            className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
          />
          <input
            value={password}
            onChange={e => setPassword(e.target.value)}
            type="password"
            placeholder="密码"
            className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
            onKeyDown={e => {
              if (e.key === 'Enter') void submit()
            }}
          />

          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </div>
          ) : null}

          <button
            type="button"
            disabled={pending || !account.trim() || !password}
            onClick={() => void submit()}
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-zinc-900 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {pending ? '登录中…' : '登录'}
          </button>

          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            没有账号？{' '}
            <Link to="/admin/register" className="text-zinc-900 underline underline-offset-4 dark:text-zinc-50">
              去注册
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
