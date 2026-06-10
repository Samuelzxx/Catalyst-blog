import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Mail, Settings, ShieldCheck, UserRound } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'

export default function AccountSettings() {
  const user = useAuthStore(s => s.user)
  const hydrate = useAuthStore(s => s.hydrate)
  const hydrated = useAuthStore(s => s.hydrated)
  const setAuth = useAuthStore(s => s.setAuth)
  const token = useAuthStore(s => s.token)
  const refreshMe = useAuthStore(s => s.refreshMe)

  const [username, setUsername] = useState(user?.username ?? '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [profilePending, setProfilePending] = useState(false)
  const [passwordPending, setPasswordPending] = useState(false)
  const [verifyPending, setVerifyPending] = useState(false)
  const [verifyLink, setVerifyLink] = useState<string | null>(null)

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrate, hydrated])

  useEffect(() => {
    setUsername(user?.username ?? '')
  }, [user?.username])

  if (hydrated && !user) {
    return <Navigate to="/admin/login" replace />
  }

  const saveProfile = async () => {
    if (!user || !token) return
    setProfilePending(true)
    setError(null)
    setMessage(null)
    try {
      const nextUser = await apiFetch<typeof user>('/api/v1/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ username }),
      })
      setAuth(token, nextUser)
      setMessage('昵称已更新')
    } catch (e) {
      setError(e instanceof Error ? e.message : '修改失败')
    } finally {
      setProfilePending(false)
    }
  }

  const savePassword = async () => {
    setPasswordPending(true)
    setError(null)
    setMessage(null)
    try {
      await apiFetch<{ ok: true }>('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setMessage('密码已更新')
    } catch (e) {
      setError(e instanceof Error ? e.message : '修改失败')
    } finally {
      setPasswordPending(false)
    }
  }

  const resendVerify = async () => {
    setVerifyPending(true)
    setError(null)
    setMessage(null)
    try {
      const data = await apiFetch<{ emailSent?: boolean; emailVerifyUrl?: string; alreadyVerified?: boolean }>('/api/v1/auth/resend-verify-email', {
        method: 'POST',
        body: JSON.stringify({ account: user?.email }),
      })
      if (data.alreadyVerified) {
        await refreshMe()
        setMessage('邮箱已验证，无需重复发送')
      } else {
        setMessage(data.emailSent === false ? '当前未配置 SMTP，可直接打开开发环境验证链接。' : '验证邮件已发送，请检查邮箱。')
        setVerifyLink(data.emailVerifyUrl ?? null)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '发送失败')
    } finally {
      setVerifyPending(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <div className="text-lg font-semibold">账号设置</div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">可以主动修改昵称、密码，并管理邮箱激活状态</div>
          </div>
        </div>

        {message ? (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/40 dark:text-emerald-200">
            {message}
            {verifyLink ? (
              <div className="mt-2">
                <a href={verifyLink} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                  打开开发环境验证链接
                </a>
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        ) : null}

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-zinc-200/70 bg-white/70 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/30">
            <div className="flex items-center gap-2 text-sm font-medium">
              <UserRound className="h-4 w-4" />
              昵称
            </div>
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="新的昵称"
              className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
            />
            <button
              type="button"
              disabled={profilePending || !username.trim() || username.trim() === (user?.username ?? '')}
              onClick={() => void saveProfile()}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {profilePending ? '保存中…' : '保存昵称'}
            </button>
          </div>

          <div className="space-y-3 rounded-xl border border-zinc-200/70 bg-white/70 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/30">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Mail className="h-4 w-4" />
              邮箱状态
            </div>
            <div className="text-sm text-zinc-600 dark:text-zinc-300">{user?.email}</div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              {user?.emailVerified ? '邮箱已激活' : '邮箱未激活，请先完成验证'}
            </div>
            {!user?.emailVerified ? (
              <button
                type="button"
                disabled={verifyPending}
                onClick={() => void resendVerify()}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-zinc-200/70 bg-white px-4 text-sm text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                {verifyPending ? '发送中…' : '重发激活邮件'}
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                已激活
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-zinc-200/70 bg-white/70 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/30">
          <div className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheck className="h-4 w-4" />
            修改密码
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <input
              value={currentPassword}
              onChange={e => setCurrentPassword(e.target.value)}
              type="password"
              placeholder="当前密码"
              className="h-11 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
            />
            <input
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              type="password"
              placeholder="新密码"
              className="h-11 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
            />
            <input
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              type="password"
              placeholder="确认新密码"
              className="h-11 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
            />
          </div>
          <button
            type="button"
            disabled={passwordPending || !currentPassword || newPassword.length < 6 || confirmPassword.length < 6}
            onClick={() => void savePassword()}
            className="mt-3 inline-flex h-10 items-center justify-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {passwordPending ? '修改中…' : '保存新密码'}
          </button>
        </div>

        <div className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">
          需要重新登录或找回密码时，也可以使用
          {' '}
          <Link to="/reset-password" className="text-zinc-900 underline underline-offset-4 dark:text-zinc-50">
            邮件重置密码
          </Link>
          。
        </div>
      </section>
    </div>
  )
}
