import { useEffect, useState } from 'react'
import { UserCog } from 'lucide-react'
import RequireAdmin from '@/components/RequireAdmin'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'

type UserRole = 'owner' | 'admin' | 'user'
type UserItem = { id: string; username: string; email: string; role: UserRole; mutedUntil: string | null; createdAt: string }

export default function AdminUsers() {
  return (
    <RequireAdmin>
      <AdminUsersInner />
    </RequireAdmin>
  )
}

function AdminUsersInner() {
  const me = useAuthStore(s => s.user)
  const [items, setItems] = useState<UserItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [muteDraft, setMuteDraft] = useState<Record<string, string>>({})
  const [pwdDraft, setPwdDraft] = useState<Record<string, { p1: string; p2: string }>>({})
  const [pwdNotice, setPwdNotice] = useState<Record<string, string>>({})

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetch<UserItem[]>('/api/v1/admin/users')
      setItems(data)
      setMuteDraft(prev => {
        const next: Record<string, string> = { ...prev }
        for (const u of data) {
          if (next[u.id] !== undefined) continue
          next[u.id] = u.mutedUntil ? isoToLocalInput(u.mutedUntil) : ''
        }
        return next
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const canResetPassword = (target: UserItem): boolean => {
    if (!me) return false
    if (me.role === 'owner') return true
    if (me.role === 'admin') return target.role === 'user'
    return false
  }

  const resetPassword = async (id: string) => {
    const draft = pwdDraft[id]
    const p1 = draft?.p1 ?? ''
    const p2 = draft?.p2 ?? ''
    if (p1.length < 6) {
      setPwdNotice(prev => ({ ...prev, [id]: '密码长度至少 6 位' }))
      return
    }
    if (p1 !== p2) {
      setPwdNotice(prev => ({ ...prev, [id]: '两次输入的密码不一致' }))
      return
    }

    setPendingId(id)
    setError(null)
    setPwdNotice(prev => ({ ...prev, [id]: '' }))
    try {
      await apiFetch(`/api/v1/admin/users/${encodeURIComponent(id)}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password: p1 }),
      })
      setPwdNotice(prev => ({ ...prev, [id]: '密码已更新' }))
      setPwdDraft(prev => ({ ...prev, [id]: { p1: '', p2: '' } }))
    } catch (e) {
      setError(e instanceof Error ? e.message : '更新失败')
    } finally {
      setPendingId(null)
    }
  }

  const setRole = async (id: string, role: 'admin' | 'user') => {
    setPendingId(id)
    setError(null)
    try {
      const updated = await apiFetch<UserItem>(`/api/v1/admin/users/${encodeURIComponent(id)}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      })
      setItems(prev => prev.map(u => (u.id === updated.id ? updated : u)))
    } catch (e) {
      setError(e instanceof Error ? e.message : '更新失败')
    } finally {
      setPendingId(null)
    }
  }

  const setMute = async (id: string, mutedUntil: string | null) => {
    setPendingId(id)
    setError(null)
    try {
      const updated = await apiFetch<Pick<UserItem, 'id' | 'username' | 'email' | 'role' | 'mutedUntil'>>(
        `/api/v1/admin/users/${encodeURIComponent(id)}/mute`,
        {
          method: 'PATCH',
          body: JSON.stringify({ mutedUntil }),
        },
      )
      setItems(prev => prev.map(u => (u.id === updated.id ? { ...u, ...updated } : u)))
      setMuteDraft(prev => ({ ...prev, [id]: updated.mutedUntil ? isoToLocalInput(updated.mutedUntil) : '' }))
    } catch (e) {
      setError(e instanceof Error ? e.message : '更新失败')
    } finally {
      setPendingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="font-['Fraunces'] text-3xl font-semibold tracking-tight">用户管理</div>
          <div className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            站长/管理员可以把普通账号提升为管理员；只有管理员能写文章与管理权限。
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-zinc-200/70 bg-white/70 px-3 py-2 text-sm text-zinc-700 dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:text-zinc-200">
          <UserCog className="h-4 w-4" />
          权限
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-zinc-200/70 bg-white/60 dark:border-zinc-800/70 dark:bg-zinc-900/30" />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200/70 bg-white/70 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <div className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
            {items.map(u => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                <div className="min-w-[240px] flex-1">
                  <div className="text-sm font-semibold">{u.username}</div>
                  <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {u.email} · {new Date(u.createdAt).toLocaleString()}
                  </div>
                  {u.mutedUntil && Date.parse(u.mutedUntil) > Date.now() ? (
                    <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-300">
                      禁言至：{new Date(u.mutedUntil).toLocaleString()}
                    </div>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-1 text-xs ${
                      u.role === 'owner'
                        ? 'bg-amber-200 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200'
                        : u.role === 'admin'
                          ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950'
                          : 'border border-zinc-200/70 bg-white/70 text-zinc-600 dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-300'
                    }`}
                  >
                    {u.role === 'owner' ? '站长' : u.role === 'admin' ? '管理员' : '用户'}
                  </span>
                  {u.role !== 'owner' ? (
                    <button
                      type="button"
                      disabled={pendingId === u.id}
                      onClick={() => void setRole(u.id, u.role === 'admin' ? 'user' : 'admin')}
                      className="inline-flex h-9 items-center rounded-lg border border-zinc-200/70 bg-white/70 px-3 text-sm text-zinc-700 transition hover:bg-white disabled:opacity-50 dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50"
                    >
                      {u.role === 'admin' ? '降为用户' : '设为管理员'}
                    </button>
                  ) : null}
                </div>

                {u.role === 'user' && me?.id !== u.id ? (
                  <div className="w-full pt-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="datetime-local"
                        value={muteDraft[u.id] ?? ''}
                        onChange={e => setMuteDraft(prev => ({ ...prev, [u.id]: e.target.value }))}
                        className="h-9 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
                      />
                      <button
                        type="button"
                        disabled={pendingId === u.id || !localInputToIso(muteDraft[u.id] || '')}
                        onClick={() => void setMute(u.id, localInputToIso(muteDraft[u.id] || ''))}
                        className="inline-flex h-9 items-center rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                      >
                        禁言
                      </button>
                      <button
                        type="button"
                        disabled={pendingId === u.id}
                        onClick={() => void setMute(u.id, null)}
                        className="inline-flex h-9 items-center rounded-lg border border-zinc-200/70 bg-white/70 px-3 text-sm text-zinc-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50"
                      >
                        解禁
                      </button>
                    </div>
                    <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">可直接输入到期时间（本机时区）</div>
                  </div>
                ) : null}

                {canResetPassword(u) ? (
                  <div className="w-full pt-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={pwdDraft[u.id]?.p1 ?? ''}
                        onChange={e =>
                          setPwdDraft(prev => ({ ...prev, [u.id]: { p1: e.target.value, p2: prev[u.id]?.p2 ?? '' } }))
                        }
                        type="password"
                        placeholder="新密码（至少 6 位）"
                        className="h-9 w-56 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
                      />
                      <input
                        value={pwdDraft[u.id]?.p2 ?? ''}
                        onChange={e =>
                          setPwdDraft(prev => ({ ...prev, [u.id]: { p1: prev[u.id]?.p1 ?? '', p2: e.target.value } }))
                        }
                        type="password"
                        placeholder="确认新密码"
                        className="h-9 w-48 rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
                      />
                      <button
                        type="button"
                        disabled={pendingId === u.id}
                        onClick={() => void resetPassword(u.id)}
                        className="inline-flex h-9 items-center rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                      >
                        修改密码
                      </button>
                    </div>
                    {pwdNotice[u.id] ? (
                      <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{pwdNotice[u.id]}</div>
                    ) : (
                      <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                        {me?.role === 'owner' ? '站长可修改所有用户密码' : '管理员仅可修改普通用户密码'}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function isoToLocalInput(iso: string): string {
  const d = new Date(iso)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${day}T${hh}:${mm}`
}

function localInputToIso(value: string): string | null {
  const v = value.trim()
  if (!v) return null
  const ms = Date.parse(v)
  if (!ms) return null
  return new Date(ms).toISOString()
}
