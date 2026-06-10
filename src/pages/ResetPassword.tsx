import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { KeyRound, Mail } from 'lucide-react'
import { apiFetch } from '@/lib/api'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [devLink, setDevLink] = useState<string | null>(null)

  useEffect(() => {
    setMessage(null)
    setError(null)
  }, [token])

  const submitRequest = async () => {
    setPending(true)
    setError(null)
    setMessage(null)
    setDevLink(null)
    try {
      const data = await apiFetch<{ ok: true; emailSent: boolean; resetUrl?: string }>('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ account }),
      })
      setMessage(data.emailSent ? '如果账户存在，重置邮件已发送，请检查邮箱。' : '当前未配置 SMTP，可直接使用开发链接重置密码。')
      if (data.resetUrl) setDevLink(data.resetUrl)
    } catch (e) {
      setError(e instanceof Error ? e.message : '发送失败')
    } finally {
      setPending(false)
    }
  }

  const submitReset = async () => {
    setPending(true)
    setError(null)
    setMessage(null)
    try {
      await apiFetch<{ ok: true }>('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password, confirmPassword }),
      })
      setMessage('密码已重置成功，请返回登录。')
    } catch (e) {
      setError(e instanceof Error ? e.message : '重置失败')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950">
            {token ? <KeyRound className="h-5 w-5" /> : <Mail className="h-5 w-5" />}
          </div>
          <div>
            <div className="text-lg font-semibold">{token ? '重置密码' : '找回密码'}</div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              {token ? '请输入新密码并完成确认' : '输入用户名或邮箱，我们会发送重置邮件'}
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {token ? (
            <>
              <input
                value={password}
                onChange={e => setPassword(e.target.value)}
                type="password"
                placeholder="新密码（至少 6 位）"
                className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
              />
              <input
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                type="password"
                placeholder="确认新密码"
                className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
              />
            </>
          ) : (
            <input
              value={account}
              onChange={e => setAccount(e.target.value)}
              placeholder="用户名 / 邮箱"
              className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
            />
          )}

          {message ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/40 dark:text-emerald-200">
              {message}
              {devLink ? (
                <div className="mt-2">
                  <a href={devLink} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                    打开开发环境重置链接
                  </a>
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </div>
          ) : null}

          <button
            type="button"
            disabled={pending || (token ? password.length < 6 || confirmPassword.length < 6 : !account.trim())}
            onClick={() => void (token ? submitReset() : submitRequest())}
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-zinc-900 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {pending ? '处理中…' : token ? '确认重置密码' : '发送重置邮件'}
          </button>

          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            <Link to="/admin/login" className="text-zinc-900 underline underline-offset-4 dark:text-zinc-50">
              返回登录
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
