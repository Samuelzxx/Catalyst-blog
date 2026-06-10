import { useEffect, useState } from 'react'
import { Github, Link as LinkIcon, Pencil, Save, X } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { MASCOT_AVATAR_URL } from '@/config/site'
import { useAuthStore } from '@/stores/authStore'
import type { AboutContent } from '@/types/blog'

export default function About() {
  const user = useAuthStore(s => s.user)
  const canEdit = user?.role === 'owner'
  const [data, setData] = useState<AboutContent | null>(null)
  const [draft, setDraft] = useState({
    displayName: '',
    bio: '',
    tags: '',
    githubUrl: '',
    websiteUrl: '',
  })
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    void apiFetch<AboutContent>('/api/v1/about')
      .then(resp => {
        setData(resp)
        setDraft({
          displayName: resp.displayName,
          bio: resp.bio,
          tags: resp.tags.join(', '),
          githubUrl: resp.githubUrl,
          websiteUrl: resp.websiteUrl,
        })
      })
      .catch(e => setError(e instanceof Error ? e.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [])

  const resetDraft = () => {
    if (!data) return
    setDraft({
      displayName: data.displayName,
      bio: data.bio,
      tags: data.tags.join(', '),
      githubUrl: data.githubUrl,
      websiteUrl: data.websiteUrl,
    })
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const saved = await apiFetch<AboutContent>('/api/v1/about', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: draft.displayName,
          bio: draft.bio,
          tags: draft.tags,
          githubUrl: draft.githubUrl,
          websiteUrl: draft.websiteUrl,
        }),
      })
      setData(saved)
      setDraft({
        displayName: saved.displayName,
        bio: saved.bio,
        tags: saved.tags.join(', '),
        githubUrl: saved.githubUrl,
        websiteUrl: saved.websiteUrl,
      })
      setEditing(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const display = data ?? {
    displayName: draft.displayName,
    bio: draft.bio,
    tags: draft.tags
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
    githubUrl: draft.githubUrl,
    websiteUrl: draft.websiteUrl,
    updatedAt: '',
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <h1 className="font-['Fraunces'] text-3xl font-semibold tracking-tight">关于我</h1>

        {error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        ) : null}

        {canEdit ? (
          <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">独立内容块</div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">站长可直接在网站内更新关于我页面内容。</div>
              </div>
              {editing ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetDraft()
                      setEditing(false)
                    }}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200/70 bg-white/70 px-3 text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50"
                  >
                    <X className="h-4 w-4" />
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void save()}
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <Save className="h-4 w-4" />
                    保存
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200/70 bg-white/70 px-3 text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50"
                >
                  <Pencil className="h-4 w-4" />
                  编辑内容
                </button>
              )}
            </div>

            {editing ? (
              <div className="mt-4 grid gap-3">
                <input
                  value={draft.displayName}
                  onChange={e => setDraft(prev => ({ ...prev, displayName: e.target.value }))}
                  placeholder="显示名称"
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
                />
                <textarea
                  value={draft.bio}
                  onChange={e => setDraft(prev => ({ ...prev, bio: e.target.value }))}
                  rows={5}
                  placeholder="个人简介"
                  className="w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
                />
                <input
                  value={draft.tags}
                  onChange={e => setDraft(prev => ({ ...prev, tags: e.target.value }))}
                  placeholder="标签，使用逗号分隔"
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
                />
                <input
                  value={draft.githubUrl}
                  onChange={e => setDraft(prev => ({ ...prev, githubUrl: e.target.value }))}
                  placeholder="GitHub 链接"
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
                />
                <input
                  value={draft.websiteUrl}
                  onChange={e => setDraft(prev => ({ ...prev, websiteUrl: e.target.value }))}
                  placeholder="个人主页链接"
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
                />
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <div className="flex items-start gap-4">
            <img
              src={MASCOT_AVATAR_URL}
              alt="站娘头像"
              className="h-14 w-14 rounded-2xl object-cover"
              loading="lazy"
            />
            <div className="space-y-2">
              <div className="text-lg font-semibold">{display.displayName}</div>
              <div className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                {loading ? '正在加载内容…' : display.bio}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {display.tags.map(tag => (
                  <span
                    key={tag}
                    className="rounded-full border border-zinc-200/70 bg-white/70 px-2 py-1 dark:border-zinc-800/70 dark:bg-zinc-950/30"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              {display.updatedAt ? (
                <div className="text-xs text-zinc-400 dark:text-zinc-500">最近更新：{new Date(display.updatedAt).toLocaleString()}</div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">链接</div>
          <div className="mt-3 space-y-2 text-sm">
            <a
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800/60"
              href={display.githubUrl || 'https://github.com/'}
              target="_blank"
              rel="noreferrer"
            >
              <Github className="h-4 w-4" />
              GitHub
            </a>
            <a
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800/60"
              href={display.websiteUrl || 'https://example.com'}
              target="_blank"
              rel="noreferrer"
            >
              <LinkIcon className="h-4 w-4" />
              个人主页
            </a>
          </div>
        </div>
      </aside>
    </div>
  )
}
