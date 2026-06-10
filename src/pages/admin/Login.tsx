import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import { ApiError, apiFetch } from '@/lib/api'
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
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [resendPending, setResendPending] = useState(false)

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrated, hydrate])

  const from = (location.state as any)?.from as string | undefined

  const submit = async () => {
    setError(null)
    setVerifyNotice(null)
    setPending(true)
    try {
      const data = await apiFetch<AuthResponse>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ account, password }),
      })
      setAuth(data.accessToken, data.user)
      navigate(from || '/admin/posts', { replace: true })
    } catch (e) {
      if (e instanceof ApiError && e.code === 40311) {
        setVerifyNotice('邮箱未验证，请先激活账户。你可以直接重发激活邮件。')
      } else {
        setError(e instanceof Error ? e.message : '登录失败')
      }
    } finally {
      setPending(false)
    }
  }

  const resendVerify = async () => {
    setError(null)
    setResendPending(true)
    try {
      await apiFetch('/api/v1/auth/resend-verify-email', {
        method: 'POST',
        body: JSON.stringify({ account }),
      })
      setVerifyNotice('激活邮件已重新发送，请检查邮箱。')
    } catch (e) {
      setError(e instanceof Error ? e.message : '发送失败')
    } finally {
      setResendPending(false)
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

          {verifyNotice ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/40 dark:text-amber-100">
              <div>{verifyNotice}</div>
              <button
                type="button"
                disabled={resendPending || !account.trim()}
                onClick={() => void resendVerify()}
                className="mt-2 inline-flex h-9 items-center justify-center rounded-lg border border-amber-300 bg-white px-3 text-xs font-medium text-amber-900 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-800 dark:bg-zinc-950/30 dark:text-amber-100 dark:hover:bg-amber-950/30"
              >
                {resendPending ? '发送中…' : '重发激活邮件'}
              </button>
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

          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            忘记密码？{' '}
            <Link to="/reset-password" className="text-zinc-900 underline underline-offset-4 dark:text-zinc-50">
              通过邮件重置
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
