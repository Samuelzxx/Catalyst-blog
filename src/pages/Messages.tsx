import { useEffect, useMemo, useState } from 'react'
import RequireAuth from '@/components/RequireAuth'
import { apiFetch } from '@/lib/api'
import type { PrivateMessage } from '@/types/blog'
import { useAuthStore } from '@/stores/authStore'

export default function Messages() {
  return (
    <RequireAuth>
      <MessagesInner />
    </RequireAuth>
  )
}

function MessagesInner() {
  const me = useAuthStore(s => s.user)
  const [tab, setTab] = useState<'inbox' | 'outbox'>('inbox')
  const [items, setItems] = useState<PrivateMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [to, setTo] = useState('')
  const [content, setContent] = useState('')
  const [pending, setPending] = useState(false)

  const load = async (nextTab?: 'inbox' | 'outbox') => {
    setLoading(true)
    setError(null)
    try {
      const t = nextTab ?? tab
      const data = await apiFetch<PrivateMessage[]>(t === 'inbox' ? '/api/v1/messages/inbox' : '/api/v1/messages/outbox')
      setItems(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    void load(tab)
  }, [tab])

  const send = async () => {
    const t = to.trim()
    const c = content.trim()
    if (!t || !c) return
    setPending(true)
    setError(null)
    try {
      await apiFetch('/api/v1/messages', { method: 'POST', body: JSON.stringify({ to: t, content: c }) })
      setContent('')
      setTab('outbox')
    } catch (e) {
      setError(e instanceof Error ? e.message : '发送失败')
    } finally {
      setPending(false)
    }
  }

  const title = useMemo(() => (tab === 'inbox' ? '收件箱' : '发件箱'), [tab])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-['Fraunces'] text-3xl font-semibold tracking-tight">站内私信</div>
          <div className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            {me ? `你好，${me.username}` : ''} · 系统通知将由 椰绒酱 发送
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-zinc-200/70 bg-white/70 p-1 text-sm dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`rounded-lg px-3 py-2 transition ${tab === 'inbox' ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-300'}`}
          >
            收件箱
          </button>
          <button
            type="button"
            onClick={() => setTab('outbox')}
            className={`rounded-lg px-3 py-2 transition ${tab === 'outbox' ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-300'}`}
          >
            发件箱
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
        <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">发送私信</div>
        <div className="mt-3 grid gap-2">
          <input
            value={to}
            onChange={e => setTo(e.target.value)}
            placeholder="收件人用户名 / 邮箱"
            className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
          />
          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            rows={3}
            placeholder="写点什么…"
            className="w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
          />
          <button
            type="button"
            disabled={pending || !to.trim() || !content.trim()}
            onClick={() => void send()}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {pending ? '发送中…' : '发送'}
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      ) : null}

      <div className="rounded-2xl border border-zinc-200/70 bg-white/70 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
        <div className="flex items-center justify-between border-b border-zinc-200/60 px-4 py-3 dark:border-zinc-800/60">
          <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">{title}</div>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-md px-2 py-1 text-xs text-zinc-500 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/60"
          >
            刷新
          </button>
        </div>
        <div className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
          {loading ? (
            <div className="p-4">
              <div className="h-24 animate-pulse rounded-xl border border-zinc-200/70 bg-white/60 dark:border-zinc-800/70 dark:bg-zinc-900/30" />
            </div>
          ) : items.length === 0 ? (
            <div className="p-6 text-sm text-zinc-600 dark:text-zinc-300">暂无消息</div>
          ) : (
            items.map(m => (
              <div key={m.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                    {tab === 'inbox' ? m.fromName : m.toName || m.toUserId}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">{new Date(m.createdAt).toLocaleString()}</div>
                </div>
                <div className="mt-2 whitespace-pre-wrap text-sm text-zinc-700 dark:text-zinc-200">{m.content}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

