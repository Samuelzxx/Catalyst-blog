import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, ThumbsUp, ThumbsDown, HelpCircle, Bookmark, MessageCircle, Reply, Trash2, Pencil } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import type { PostDetail } from '@/types/blog'
import MarkdownView from '@/components/MarkdownView'
import ChatPanel from '@/components/ChatPanel'
import { slugify } from '@/lib/slug'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/lib/utils'

type TocItem = { level: number; text: string; id: string }
type PostVote = 'up' | 'question' | 'down' | null

type ReactionsResp = {
  counts: { up: number; question: number; down: number; favorite: number }
  viewer?: { vote: PostVote; favorite: boolean }
}

type CommentItem = {
  id: string
  postId: string
  authorId: string
  authorUsername: string
  parentId: string | null
  content: string
  deletedAt: string | null
  upCount: number
  downCount: number
  createdAt: string
  updatedAt: string
}

function buildToc(md: string): TocItem[] {
  return md
    .split('\n')
    .map(line => {
      const m = /^(#{1,3})\s+(.+)$/.exec(line.trim())
      if (!m) return null
      const level = m[1].length
      const text = m[2].trim()
      return { level, text, id: slugify(text) }
    })
    .filter(Boolean) as TocItem[]
}

export default function Post() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore(s => s.user)
  const [data, setData] = useState<PostDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [react, setReact] = useState<ReactionsResp | null>(null)
  const [comments, setComments] = useState<CommentItem[]>([])
  const [commentDraft, setCommentDraft] = useState('')
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({})
  const [replyOpen, setReplyOpen] = useState<Record<string, boolean>>({})
  const [commentPending, setCommentPending] = useState(false)
  const [commentError, setCommentError] = useState<string | null>(null)

  useEffect(() => {
    const s = String(slug || '')
    if (!s) return
    setLoading(true)
    setError(null)
    void apiFetch<PostDetail>(`/api/v1/posts/${encodeURIComponent(s)}`)
      .then(r => {
        setData(r)
      })
      .catch(e => {
        setError(e instanceof Error ? e.message : '加载失败')
      })
      .finally(() => setLoading(false))
  }, [slug])

  const loadReactions = async (s: string) => {
    const r = await apiFetch<ReactionsResp>(`/api/v1/posts/${encodeURIComponent(s)}/reactions`)
    setReact(r)
  }

  const loadComments = async (s: string) => {
    const list = await apiFetch<CommentItem[]>(`/api/v1/posts/${encodeURIComponent(s)}/comments`)
    setComments(list)
  }

  useEffect(() => {
    const s = String(slug || '')
    if (!s) return
    void loadReactions(s)
    void loadComments(s)
  }, [slug, user?.id])

  const toc = useMemo(() => (data ? buildToc(data.contentMd) : []), [data])

  const mutedUntilMs = user?.mutedUntil ? Date.parse(user.mutedUntil) : 0
  const isMuted = Boolean(mutedUntilMs && mutedUntilMs > Date.now())
  const canDirectEdit = user?.role === 'owner'

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl border border-zinc-200/70 bg-white/60 dark:border-zinc-800/70 dark:bg-zinc-900/30" />
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 text-sm text-zinc-700 dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:text-zinc-200">
        {error || '文章不存在'}
      </div>
    )
  }

  const vote = react?.viewer?.vote ?? null
  const favored = react?.viewer?.favorite ?? false
  const counts = react?.counts ?? { up: 0, question: 0, down: 0, favorite: 0 }

  const ensureLogin = () => {
    navigate('/admin/login', { state: { from: location.pathname } })
  }

  const setVote = async (next: PostVote) => {
    if (!user) {
      ensureLogin()
      return
    }
    const s = String(slug || '')
    const r = await apiFetch<ReactionsResp>(`/api/v1/posts/${encodeURIComponent(s)}/reaction`, {
      method: 'POST',
      body: JSON.stringify({ vote: next }),
    })
    setReact(r)
  }

  const setFavorite = async (next: boolean) => {
    if (!user) {
      ensureLogin()
      return
    }
    const s = String(slug || '')
    const r = await apiFetch<ReactionsResp>(`/api/v1/posts/${encodeURIComponent(s)}/favorite`, {
      method: 'POST',
      body: JSON.stringify({ favorite: next }),
    })
    setReact(r)
  }

  const submitComment = async (parentId: string | null) => {
    if (!user) {
      ensureLogin()
      return
    }
    if (isMuted) {
      setCommentError(`已被禁言至 ${new Date(mutedUntilMs).toLocaleString()}`)
      return
    }
    const s = String(slug || '')
    const content = parentId ? (replyDraft[parentId] || '').trim() : commentDraft.trim()
    if (!content) return
    setCommentPending(true)
    setCommentError(null)
    try {
      await apiFetch(`/api/v1/posts/${encodeURIComponent(s)}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content, parentId }),
      })
      if (parentId) {
        setReplyDraft(prev => ({ ...prev, [parentId]: '' }))
        setReplyOpen(prev => ({ ...prev, [parentId]: false }))
      } else {
        setCommentDraft('')
      }
      await loadComments(s)
    } catch (e) {
      setCommentError(e instanceof Error ? e.message : '发送失败')
    } finally {
      setCommentPending(false)
    }
  }

  const reactComment = async (commentId: string, next: 'up' | 'down') => {
    if (!user) {
      ensureLogin()
      return
    }
    const s = String(slug || '')
    const updated = await apiFetch<{ id: string; upCount: number; downCount: number }>(
      `/api/v1/posts/${encodeURIComponent(s)}/comments/${encodeURIComponent(commentId)}/reaction`,
      {
        method: 'POST',
        body: JSON.stringify({ vote: next }),
      },
    )
    setComments(prev => prev.map(c => (c.id === updated.id ? { ...c, upCount: updated.upCount, downCount: updated.downCount } : c)))
  }

  const deleteComment = async (commentId: string) => {
    if (!user || (user.role !== 'admin' && user.role !== 'owner')) return
    await apiFetch(`/api/v1/admin/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' })
    const s = String(slug || '')
    await loadComments(s)
  }

  const roots = comments.filter(c => !c.parentId)
  const childrenByParent = new Map<string, CommentItem[]>()
  for (const c of comments) {
    if (!c.parentId) continue
    const arr = childrenByParent.get(c.parentId) || []
    arr.push(c)
    childrenByParent.set(c.parentId, arr)
  }
  for (const arr of childrenByParent.values()) arr.sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-zinc-600 transition hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
          返回
        </Link>

        <header className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="font-['Fraunces'] text-3xl font-semibold leading-tight tracking-tight md:text-4xl">
              {data.title}
            </h1>
            {canDirectEdit ? (
              <Link
                to={`/admin/editor/${data.id}`}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-200/70 bg-white/70 px-3 text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50"
              >
                <Pencil className="h-4 w-4" />
                编辑本文
              </Link>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span>{data.publishedAt ? new Date(data.publishedAt).toLocaleString() : '草稿'}</span>
            <span>·</span>
            <span>{data.views} views</span>
            {data.tags.length ? (
              <>
                <span>·</span>
                <span>{data.tags.join(' / ')}</span>
              </>
            ) : null}
          </div>
        </header>

        <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <MarkdownView content={data.contentMd} />
        </div>

        <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton active={vote === 'up'} onClick={() => void setVote('up')} disabled={false}>
                <ThumbsUp className="h-4 w-4" />
                <span>赞</span>
                <span className="text-zinc-500 dark:text-zinc-400">{counts.up}</span>
              </ActionButton>
              <ActionButton active={vote === 'question'} onClick={() => void setVote('question')} disabled={false}>
                <HelpCircle className="h-4 w-4" />
                <span>?</span>
                <span className="text-zinc-500 dark:text-zinc-400">{counts.question}</span>
              </ActionButton>
              <ActionButton active={vote === 'down'} onClick={() => void setVote('down')} disabled={false}>
                <ThumbsDown className="h-4 w-4" />
                <span>踩</span>
                <span className="text-zinc-500 dark:text-zinc-400">{counts.down}</span>
              </ActionButton>
              <ActionButton active={favored} onClick={() => void setFavorite(!favored)} disabled={false}>
                <Bookmark className="h-4 w-4" />
                <span>收藏</span>
                <span className="text-zinc-500 dark:text-zinc-400">{counts.favorite}</span>
              </ActionButton>
            </div>

            {!user ? (
              <button
                type="button"
                onClick={ensureLogin}
                className="text-xs text-zinc-500 underline underline-offset-4 dark:text-zinc-400"
              >
                登录后可互动
              </button>
            ) : null}
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">评论</div>
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <MessageCircle className="h-4 w-4" />
              {comments.length}
            </div>
          </div>

          {commentError ? (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200">
              {commentError}
            </div>
          ) : null}

          {!user ? (
            <button
              type="button"
              onClick={ensureLogin}
              className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:hover:bg-zinc-900/50"
            >
              登录后评论
            </button>
          ) : (
            <div className="mt-3 space-y-2">
              {isMuted ? (
                <div className="rounded-lg border border-zinc-200 bg-white/60 px-3 py-2 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950/30 dark:text-zinc-200">
                  已被禁言至 {new Date(mutedUntilMs).toLocaleString()}，仍可浏览评论但无法发送
                </div>
              ) : null}
              <textarea
                value={commentDraft}
                onChange={e => setCommentDraft(e.target.value)}
                rows={3}
                placeholder="写下你的评论…"
                className="w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
              />
              <button
                type="button"
                disabled={isMuted || commentPending || !commentDraft.trim()}
                onClick={() => void submitComment(null)}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                发送
              </button>
            </div>
          )}

          <div className="mt-5 space-y-4">
            {roots.length === 0 ? (
              <div className="text-xs text-zinc-500 dark:text-zinc-400">还没有评论</div>
            ) : (
              roots.map(c => (
                <div key={c.id} className="space-y-3 rounded-xl border border-zinc-200/60 bg-white/60 p-3 dark:border-zinc-800/60 dark:bg-zinc-950/20">
                  <CommentRow
                    item={c}
                    canModerate={user?.role === 'admin' || user?.role === 'owner'}
                    onReact={reactComment}
                    onDelete={deleteComment}
                    onReply={() => setReplyOpen(prev => ({ ...prev, [c.id]: !prev[c.id] }))}
                  />

                  {replyOpen[c.id] && user ? (
                    <div className="space-y-2 pl-6">
                      {isMuted ? (
                        <div className="rounded-lg border border-zinc-200 bg-white/60 px-3 py-2 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950/30 dark:text-zinc-200">
                          已被禁言至 {new Date(mutedUntilMs).toLocaleString()}，无法回复
                        </div>
                      ) : null}
                      <textarea
                        value={replyDraft[c.id] || ''}
                        onChange={e => setReplyDraft(prev => ({ ...prev, [c.id]: e.target.value }))}
                        rows={2}
                        placeholder="回复…"
                        className="w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:focus:border-zinc-600"
                      />
                      <button
                        type="button"
                        disabled={isMuted || commentPending || !(replyDraft[c.id] || '').trim()}
                        onClick={() => void submitComment(c.id)}
                        className="inline-flex h-9 items-center justify-center rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                      >
                        回复
                      </button>
                    </div>
                  ) : null}

                  {(childrenByParent.get(c.id) || []).length ? (
                    <div className="space-y-3 border-l border-zinc-200 pl-4 dark:border-zinc-800">
                      {(childrenByParent.get(c.id) || []).map(r => (
                        <CommentRow
                          key={r.id}
                          item={r}
                          canModerate={user?.role === 'admin' || user?.role === 'owner'}
                          onReact={reactComment}
                          onDelete={deleteComment}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">目录</div>
          <div className="mt-3 space-y-2 text-sm">
            {toc.length === 0 ? (
              <div className="text-xs text-zinc-500 dark:text-zinc-400">没有可用目录</div>
            ) : (
              toc.map((t, idx) => (
                <a
                  key={`${t.id}-${idx}`}
                  href={`#${t.id}`}
                  className="block rounded-md px-2 py-1 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800/60 dark:hover:text-white"
                  style={{ paddingLeft: (t.level - 1) * 10 + 8 }}
                >
                  {t.text}
                </a>
              ))
            )}
          </div>
        </div>

        <ChatPanel
          title="围绕本文提问"
          context={{ postTitle: data.title, postExcerpt: data.excerpt, postSlug: data.slug }}
          storageKey={`blog_chat_${data.slug}`}
          className="h-[520px]"
        />
      </aside>
    </div>
  )
}

function ActionButton({
  active,
  onClick,
  disabled,
  children,
}: {
  active: boolean
  onClick: () => void
  disabled: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition',
        active
          ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950'
          : 'border-zinc-200/70 bg-white/70 text-zinc-700 hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50',
        disabled && 'cursor-not-allowed opacity-50',
      )}
    >
      {children}
    </button>
  )
}

function CommentRow({
  item,
  canModerate,
  onReact,
  onDelete,
  onReply,
}: {
  item: CommentItem
  canModerate: boolean
  onReact: (id: string, vote: 'up' | 'down') => void
  onDelete: (id: string) => void
  onReply?: () => void
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-zinc-500 dark:text-zinc-400">
          <span className="font-medium text-zinc-800 dark:text-zinc-100">{item.authorUsername}</span>
          <span className="mx-2">·</span>
          <span>{new Date(item.createdAt).toLocaleString()}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onReact(item.id, 'up')}
            className="inline-flex items-center gap-1 text-xs text-zinc-600 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
          >
            <ThumbsUp className="h-3.5 w-3.5" />
            {item.upCount}
          </button>
          <button
            type="button"
            onClick={() => onReact(item.id, 'down')}
            className="inline-flex items-center gap-1 text-xs text-zinc-600 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
          >
            <ThumbsDown className="h-3.5 w-3.5" />
            {item.downCount}
          </button>
          {onReply ? (
            <button
              type="button"
              onClick={onReply}
              className="inline-flex items-center gap-1 text-xs text-zinc-600 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
            >
              <Reply className="h-3.5 w-3.5" />
              回复
            </button>
          ) : null}
          {canModerate ? (
            <button
              type="button"
              onClick={() => onDelete(item.id)}
              className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              删除
            </button>
          ) : null}
        </div>
      </div>
      {item.deletedAt ? (
        <div className="text-sm text-zinc-400 dark:text-zinc-500">该评论已删除</div>
      ) : (
        <div className="text-sm text-zinc-800 dark:text-zinc-100">{item.content}</div>
      )}
    </div>
  )
}
