import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Pencil, Eye } from 'lucide-react'
import RequireAdmin from '@/components/RequireAdmin'
import { apiFetch } from '@/lib/api'
import type { AdminPost } from '@/types/blog'

export default function AdminPosts() {
  return (
    <RequireAdmin>
      <AdminPostsInner />
    </RequireAdmin>
  )
}

function AdminPostsInner() {
  const [items, setItems] = useState<AdminPost[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiFetch<AdminPost[]>('/api/v1/posts/_admin/list')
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-['Fraunces'] text-3xl font-semibold tracking-tight">文章管理</div>
          <div className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            草稿不会出现在首页。发布后才对访客可见。
          </div>
        </div>
        <Link
          to="/admin/editor"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          <Plus className="h-4 w-4" />
          新建文章
        </Link>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-zinc-200/70 bg-white/60 dark:border-zinc-800/70 dark:bg-zinc-900/30" />
      ) : error ? (
        <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 text-sm text-zinc-700 dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:text-zinc-200">
          {error}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200/70 bg-white/70 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <div className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
            {items.length === 0 ? (
              <div className="p-6 text-sm text-zinc-600 dark:text-zinc-300">还没有文章。</div>
            ) : (
              items.map(p => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-[240px] flex-1">
                    <div className="text-sm font-semibold">{p.title || '(无标题)'}</div>
                    <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {p.publishedAt ? `已发布 · ${new Date(p.publishedAt).toLocaleString()}` : '草稿'} · {p.views}{' '}
                      views · /post/{p.slug}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {p.publishedAt ? (
                      <Link
                        to={`/post/${p.slug}`}
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200/70 bg-white/70 px-3 text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50"
                      >
                        <Eye className="h-4 w-4" />
                        查看
                      </Link>
                    ) : null}
                    <Link
                      to={`/admin/editor/${p.id}`}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-3 text-sm text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                    >
                      <Pencil className="h-4 w-4" />
                      编辑
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <div className="text-xs text-zinc-500 dark:text-zinc-400">
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-md px-2 py-1 transition hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
        >
          刷新
        </button>
      </div>
    </div>
  )
}
