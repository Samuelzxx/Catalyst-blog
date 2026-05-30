import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'

export default function VerifyEmail() {
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [status, setStatus] = useState<'pending' | 'ok' | 'fail'>('pending')
  const [message, setMessage] = useState<string>('')
  const refreshMe = useAuthStore(s => s.refreshMe)
  const hydrated = useAuthStore(s => s.hydrated)
  const hydrate = useAuthStore(s => s.hydrate)

  useEffect(() => {
    if (!hydrated) hydrate()
  }, [hydrated, hydrate])

  useEffect(() => {
    if (!token) {
      setStatus('fail')
      setMessage('缺少 token')
      return
    }

    void apiFetch<{ ok: true }>('/api/v1/auth/verify-email?token=' + encodeURIComponent(token))
      .then(() => {
        setStatus('ok')
        setMessage('邮箱验证成功')
        void refreshMe()
      })
      .catch(e => {
        setStatus('fail')
        setMessage(e instanceof Error ? e.message : '验证失败')
      })
  }, [token, refreshMe])

  return (
    <div className="mx-auto max-w-lg">
      <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
        <div className="text-lg font-semibold">邮箱验证</div>
        <div className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">
          {status === 'pending' ? '正在验证…' : message}
        </div>
        <div className="mt-6">
          <Link
            to="/admin/login"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            去登录
          </Link>
        </div>
      </div>
    </div>
  )
}
