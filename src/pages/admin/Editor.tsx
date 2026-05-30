import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Save, ChevronLeft, UploadCloud, FileDown, Trash2 } from 'lucide-react'
import RequireAdmin from '@/components/RequireAdmin'
import { apiFetch } from '@/lib/api'
import type { AdminPost } from '@/types/blog'
import MarkdownView from '@/components/MarkdownView'
import { slugify } from '@/lib/slug'

type Draft = {
  title: string
  slug: string
  excerpt: string
  tags: string
  contentMd: string
  published: boolean
}

export default function AdminEditor() {
  return (
    <RequireAdmin>
      <AdminEditorInner />
    </RequireAdmin>
  )
}

function AdminEditorInner() {
  const navigate = useNavigate()
  const { id } = useParams()
  const editingId = id ? String(id) : null

  const [loading, setLoading] = useState(!!editingId)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit')

  const [draft, setDraft] = useState<Draft>({
    title: '',
    slug: '',
    excerpt: '',
    tags: '',
    contentMd: '',
    published: false,
  })

  useEffect(() => {
    if (!editingId) return
    setLoading(true)
    setError(null)
    void apiFetch<AdminPost>(`/api/v1/posts/_admin/${encodeURIComponent(editingId)}`)
      .then(p => {
        setDraft({
          title: p.title,
          slug: p.slug,
          excerpt: p.excerpt,
          tags: p.tags.join(', '),
          contentMd: p.contentMd,
          published: Boolean(p.publishedAt),
        })
      })
      .catch(e => setError(e instanceof Error ? e.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [editingId])

  const suggestedSlug = useMemo(() => slugify(draft.slug || draft.title), [draft.slug, draft.title])

  const save = async (opts?: { publish?: boolean }) => {
    setPending(true)
    setError(null)
    try {
      const body: any = {
        title: draft.title,
        slug: suggestedSlug,
        excerpt: draft.excerpt,
        tags: draft.tags,
        contentMd: draft.contentMd,
        publishedAt: (opts?.publish ?? draft.published) ? new Date().toISOString() : null,
      }

      const resp = editingId
        ? await apiFetch<AdminPost>(`/api/v1/posts/${encodeURIComponent(editingId)}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          })
        : await apiFetch<AdminPost>('/api/v1/posts', {
            method: 'POST',
            body: JSON.stringify(body),
          })

      if (!editingId) {
        navigate(`/admin/editor/${resp.id}`, { replace: true })
      }
      setDraft(d => ({ ...d, slug: resp.slug, published: Boolean(resp.publishedAt) }))
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败')
    } finally {
      setPending(false)
    }
  }

  const remove = async () => {
    if (!editingId) return
    setPending(true)
    setError(null)
    try {
      await apiFetch(`/api/v1/posts/${encodeURIComponent(editingId)}`, { method: 'DELETE', body: JSON.stringify({}) })
      navigate('/admin/posts', { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : '删除失败')
    } finally {
      setPending(false)
    }
  }

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl border border-zinc-200/70 bg-white/60 dark:border-zinc-800/70 dark:bg-zinc-900/30" />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/posts"
          className="inline-flex items-center gap-2 text-sm text-zinc-600 transition hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
          返回列表
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {editingId ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => void remove()}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 text-sm text-red-700 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200 dark:hover:bg-red-900/30"
            >
              <Trash2 className="h-4 w-4" />
              删除
            </button>
          ) : null}
          <button
            type="button"
            disabled={pending}
            onClick={() => void save()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-200/70 bg-white/70 px-3 text-sm text-zinc-700 transition hover:bg-white disabled:opacity-50 dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50"
          >
            <Save className="h-4 w-4" />
            保存草稿
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => void save({ publish: true })}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <UploadCloud className="h-4 w-4" />
            发布
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <div className="space-y-4">
          <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-5 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
            <div className="grid gap-3">
              <input
                value={draft.title}
                onChange={e => setDraft(d => ({ ...d, title: e.target.value }))}
                placeholder="标题"
                className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
              />
              <div className="grid gap-2 md:grid-cols-2">
                <div className="space-y-1">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">slug</div>
                  <input
                    value={draft.slug}
                    onChange={e => setDraft(d => ({ ...d, slug: e.target.value }))}
                    placeholder="可留空（自动生成）"
                    className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
                  />
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">实际：{suggestedSlug || '(无)'}</div>
                </div>
                <div className="space-y-1">
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">标签（逗号分隔）</div>
                  <input
                    value={draft.tags}
                    onChange={e => setDraft(d => ({ ...d, tags: e.target.value }))}
                    placeholder="ai, backend, notes"
                    className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
                  />
                </div>
              </div>
              <textarea
                value={draft.excerpt}
                onChange={e => setDraft(d => ({ ...d, excerpt: e.target.value }))}
                placeholder="摘要（可留空，服务端会自动从正文提取）"
                className="min-h-[78px] w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
              />
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-zinc-200/70 bg-white/70 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
            <div className="flex items-center justify-between border-b border-zinc-200/60 px-4 py-3 dark:border-zinc-800/60">
              <div className="flex items-center gap-2 text-sm">
                <button
                  type="button"
                  onClick={() => setActiveTab('edit')}
                  className={`rounded-md px-2 py-1 transition ${
                    activeTab === 'edit'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800/60 dark:hover:text-white'
                  }`}
                >
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`rounded-md px-2 py-1 transition ${
                    activeTab === 'preview'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800/60 dark:hover:text-white'
                  }`}
                >
                  预览
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([draft.contentMd], { type: 'text/markdown;charset=utf-8' })
                  const a = document.createElement('a')
                  a.href = URL.createObjectURL(blob)
                  a.download = `${suggestedSlug || 'post'}.md`
                  a.click()
                  URL.revokeObjectURL(a.href)
                }}
                className="inline-flex items-center gap-2 rounded-md px-2 py-1 text-xs text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-200"
              >
                <FileDown className="h-4 w-4" />
                导出
              </button>
            </div>

            {activeTab === 'edit' ? (
              <textarea
                value={draft.contentMd}
                onChange={e => setDraft(d => ({ ...d, contentMd: e.target.value }))}
                placeholder={'# 标题\n\n开始写作…\n'}
                className="min-h-[520px] w-full resize-none bg-transparent px-4 py-4 font-mono text-sm leading-relaxed outline-none"
              />
            ) : (
              <div className="p-6">
                <MarkdownView content={draft.contentMd || '（空）'} />
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
            <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">状态</div>
            <div className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-300">
              <div className="flex items-center justify-between">
                <span>发布</span>
                <button
                  type="button"
                  onClick={() => setDraft(d => ({ ...d, published: !d.published }))}
                  className={`h-8 rounded-full px-3 text-xs transition ${
                    draft.published
                      ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950'
                      : 'border border-zinc-200/70 bg-white/70 text-zinc-600 dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-300'
                  }`}
                >
                  {draft.published ? '已开启' : '草稿'}
                </button>
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                点击“发布”按钮会强制设置发布时间为当前时间。
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
