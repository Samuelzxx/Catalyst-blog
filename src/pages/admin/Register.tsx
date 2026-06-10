import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UserPlus } from 'lucide-react'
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
  emailSent?: boolean
  emailVerifyUrl?: string
  devEmailVerifyToken?: string
}

export default function AdminRegister() {
  const navigate = useNavigate()
  const setAuth = useAuthStore(s => s.setAuth)
  const hydrate = useAuthStore(s => s.hydrate)
  const hydrated = useAuthStore(s => s.hydrated)

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<{
    emailSent: boolean
    emailVerifyUrl?: string
    devEmailVerifyToken?: string
    alreadyVerified?: boolean
  } | null>(null)
  const [resendPending, setResendPending] = useState(false)

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrated, hydrate])

  const resend = async () => {
    setError(null)
    setResendPending(true)
    try {
      const data = await apiFetch<{
        ok: true
        emailSent?: boolean
        emailVerifyUrl?: string
        devEmailVerifyToken?: string
        alreadyVerified?: boolean
      }>('/api/v1/auth/resend-verify-email', { method: 'POST' })
      if (data.alreadyVerified) {
        setNotice({ emailSent: true, alreadyVerified: true })
        return
      }
      setNotice({
        emailSent: data.emailSent !== false,
        emailVerifyUrl: data.emailVerifyUrl,
        devEmailVerifyToken: data.devEmailVerifyToken,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : '发送失败')
    } finally {
      setResendPending(false)
    }
  }

  const submit = async () => {
    setError(null)
    setNotice(null)
    if (password !== confirmPassword) {
      setError('两次输入的密码不一致')
      return
    }
    setPending(true)
    try {
      const data = await apiFetch<AuthResponse>('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({ username, email, password }),
      })
      setAuth(data.accessToken, data.user)
      setNotice({
        emailSent: data.emailSent !== false,
        emailVerifyUrl: data.emailVerifyUrl,
        devEmailVerifyToken: data.devEmailVerifyToken,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : '注册失败')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <div className="text-lg font-semibold">注册账号</div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">第一个注册的账号会自动成为管理员</div>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          <input
            value={username}
            onChange={e => setUsername(e.target.value)}
            placeholder="用户名"
            className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
          />
          <input
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="邮箱"
            className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
          />
          <input
            value={password}
            onChange={e => setPassword(e.target.value)}
            type="password"
            placeholder="密码（至少 6 位）"
            className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
            onKeyDown={e => {
              if (e.key === 'Enter') void submit()
            }}
          />
          <input
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            type="password"
            placeholder="确认密码"
            className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
            onKeyDown={e => {
              if (e.key === 'Enter') void submit()
            }}
          />

          {notice ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/40 dark:text-emerald-100">
              <div className="font-medium">注册成功</div>
              <div className="mt-1 text-xs opacity-90">
                {notice.alreadyVerified
                  ? '邮箱已验证，无需重复发送。'
                  : notice.emailSent
                  ? `已向 ${email.trim()} 发送验证邮件，请点击邮件里的链接完成验证。`
                  : '当前未配置 SMTP，开发环境可直接点击下面链接完成验证。'}
              </div>
              {notice.emailVerifyUrl ? (
                <a
                  href={notice.emailVerifyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex text-xs underline underline-offset-4"
                >
                  打开邮箱验证链接
                </a>
              ) : null}
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/admin/posts', { replace: true })}
                  className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  进入后台
                </button>
                <button
                  type="button"
                  disabled={resendPending}
                  onClick={() => void resend()}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:hover:bg-zinc-900/50"
                >
                  {resendPending ? '发送中…' : '重发验证邮件'}
                </button>
              </div>
            </div>
          ) : null}

          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </div>
          ) : null}

          <button
            type="button"
            disabled={
              pending ||
              !!notice ||
              !username.trim() ||
              !email.trim() ||
              password.length < 6 ||
              confirmPassword.length < 6 ||
              password !== confirmPassword
            }
            onClick={() => void submit()}
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-zinc-900 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {pending ? '注册中…' : '注册'}
          </button>

          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            已有账号？{' '}
            <Link to="/admin/login" className="text-zinc-900 underline underline-offset-4 dark:text-zinc-50">
              去登录
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
