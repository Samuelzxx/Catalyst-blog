import { Router, type Request, type Response } from 'express'
import { ok, fail } from '../../lib/apiResponse.js'
import { getUserId, requireAdmin, requireAuth, requireNotMuted } from '../../middleware/auth.js'
import { slugify } from '../../lib/slug.js'
import { PostsRepo } from '../../repositories/postsRepo.js'
import { ReactionsRepo } from '../../repositories/reactionsRepo.js'
import { CommentsRepo } from '../../repositories/commentsRepo.js'
import { UsersRepo } from '../../repositories/usersRepo.js'
import type { CommentReactionVote, PostReactionVote } from '../../repositories/types.js'

const router = Router()
const postsRepo = new PostsRepo()
const reactionsRepo = new ReactionsRepo()
const commentsRepo = new CommentsRepo()
const usersRepo = new UsersRepo()

function excerptFromMd(md: string): string {
  const plain = md
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]*`/g, '')
    .replace(/!\[[^\]]*]\([^)]*\)/g, '')
    .replace(/\[[^\]]*]\([^)]*\)/g, '')
    .replace(/[#>*_\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return plain.slice(0, 160)
}

function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map(String).map(s => s.trim()).filter(Boolean).slice(0, 10)
  }
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 10)
  }
  return []
}

async function getPublicPostBySlug(slug: string) {
  const post = await postsRepo.getBySlug(slug)
  if (!post || !post.publishedAt || post.deleted) return null
  return post
}

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const q = typeof req.query.q === 'string' ? req.query.q : undefined
  const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined
  const list = await postsRepo.listPublic({ q, tag })
  ok(
    res,
    list.map(p => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      excerpt: p.excerpt,
      tags: p.tags,
      publishedAt: p.publishedAt,
      views: p.views,
    })),
  )
})

router.get('/_admin/list', requireAdmin, async (_req: Request, res: Response): Promise<void> => {
  const list = await postsRepo.listAdmin()
  ok(res, list)
})

router.get('/_admin/:id', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = String(req.params.id)
  const post = await postsRepo.getById(id)
  if (!post || post.deleted) {
    fail(res, 40401, '文章不存在', 404)
    return
  }
  ok(res, post)
})

router.get('/:slug/reactions', async (req: Request, res: Response): Promise<void> => {
  const slug = String(req.params.slug)
  const post = await getPublicPostBySlug(slug)
  if (!post) {
    fail(res, 40401, '文章不存在', 404)
    return
  }

  const counts = await reactionsRepo.getCounts(post.id)
  const userId = getUserId(req)
  if (!userId) {
    ok(res, { counts })
    return
  }

  const viewer = await reactionsRepo.getForUser(post.id, userId)
  ok(res, { counts, viewer: { vote: viewer?.vote ?? null, favorite: viewer?.favorite ?? false } })
})

router.post('/:slug/reaction', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const slug = String(req.params.slug)
  const post = await getPublicPostBySlug(slug)
  if (!post) {
    fail(res, 40401, '文章不存在', 404)
    return
  }

  const vote = (req.body?.vote ?? null) as PostReactionVote
  const nextVote: PostReactionVote = vote === 'up' || vote === 'down' || vote === 'question' ? vote : null

  const cur = await reactionsRepo.getForUser(post.id, userId)
  const finalVote = cur?.vote === nextVote ? null : nextVote
  await reactionsRepo.setVote(post.id, userId, finalVote)

  const counts = await reactionsRepo.getCounts(post.id)
  const viewer = await reactionsRepo.getForUser(post.id, userId)
  ok(res, { counts, viewer: { vote: viewer?.vote ?? null, favorite: viewer?.favorite ?? false } })
})

router.post('/:slug/favorite', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const slug = String(req.params.slug)
  const post = await getPublicPostBySlug(slug)
  if (!post) {
    fail(res, 40401, '文章不存在', 404)
    return
  }

  const favorite = Boolean(req.body?.favorite)
  await reactionsRepo.setFavorite(post.id, userId, favorite)

  const counts = await reactionsRepo.getCounts(post.id)
  const viewer = await reactionsRepo.getForUser(post.id, userId)
  ok(res, { counts, viewer: { vote: viewer?.vote ?? null, favorite: viewer?.favorite ?? false } })
})

router.get('/:slug/comments', async (req: Request, res: Response): Promise<void> => {
  const slug = String(req.params.slug)
  const post = await getPublicPostBySlug(slug)
  if (!post) {
    fail(res, 40401, '文章不存在', 404)
    return
  }

  const list = await commentsRepo.listByPostId(post.id)
  const users = await usersRepo.list()
  const byId = new Map(users.map(u => [u.id, u] as const))

  ok(
    res,
    list.map(c => ({
      id: c.id,
      postId: c.postId,
      authorId: c.authorId,
      authorUsername: byId.get(c.authorId)?.username ?? '未知用户',
      parentId: c.parentId,
      content: c.deletedAt ? '' : c.content,
      deletedAt: c.deletedAt,
      upCount: c.upUserIds.length,
      downCount: c.downUserIds.length,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    })),
  )
})

router.post('/:slug/comments', requireAuth, requireNotMuted, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const slug = String(req.params.slug)
  const post = await getPublicPostBySlug(slug)
  if (!post) {
    fail(res, 40401, '文章不存在', 404)
    return
  }

  const content = String(req.body?.content ?? '').trim()
  const parentIdRaw = req.body?.parentId
  const parentId = typeof parentIdRaw === 'string' && parentIdRaw.trim() ? parentIdRaw.trim() : null
  if (!content) {
    fail(res, 40001, '评论不能为空')
    return
  }
  if (content.length > 1000) {
    fail(res, 40002, '评论过长')
    return
  }

  if (parentId) {
    const parent = await commentsRepo.getById(parentId)
    if (!parent || parent.postId !== post.id) {
      fail(res, 40003, '回复目标不存在')
      return
    }
    if (parent.parentId) {
      fail(res, 40004, '仅支持二级回复')
      return
    }
  }

  const comment = await commentsRepo.create({ postId: post.id, authorId: userId, parentId, content })
  ok(res, comment)
})

router.post('/:slug/comments/:id/reaction', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const slug = String(req.params.slug)
  const post = await getPublicPostBySlug(slug)
  if (!post) {
    fail(res, 40401, '文章不存在', 404)
    return
  }

  const commentId = String(req.params.id)
  const vote = (req.body?.vote ?? null) as CommentReactionVote
  const nextVote: CommentReactionVote = vote === 'up' || vote === 'down' ? vote : null

  const comment = await commentsRepo.getById(commentId)
  if (!comment || comment.postId !== post.id) {
    fail(res, 40402, '评论不存在', 404)
    return
  }
  if (comment.deletedAt) {
    fail(res, 40005, '评论已删除')
    return
  }

  const alreadyUp = comment.upUserIds.includes(userId)
  const alreadyDown = comment.downUserIds.includes(userId)
  const finalVote: CommentReactionVote =
    (nextVote === 'up' && alreadyUp) || (nextVote === 'down' && alreadyDown) ? null : nextVote

  const updated = await commentsRepo.setReaction(commentId, userId, finalVote)
  ok(res, { id: updated.id, upCount: updated.upUserIds.length, downCount: updated.downUserIds.length })
})

router.get('/:slug', async (req: Request, res: Response): Promise<void> => {
  const slug = String(req.params.slug)
  const post = await postsRepo.incViewsBySlug(slug)
  if (!post || !post.publishedAt || post.deleted) {
    fail(res, 40401, '文章不存在', 404)
    return
  }

  ok(res, {
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    tags: post.tags,
    publishedAt: post.publishedAt,
    views: post.views,
    contentMd: post.contentMd,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  })
})

router.post('/', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const { title, slug, excerpt, contentMd, tags, publishedAt } = req.body ?? {}

  if (!title || !contentMd) {
    fail(res, 40001, '标题与正文不能为空')
    return
  }

  const baseSlug = slugify(slug ? String(slug) : String(title))
  if (!baseSlug) {
    fail(res, 40002, 'slug 无效')
    return
  }

  let finalSlug = baseSlug
  let i = 2
  while (await postsRepo.isSlugTaken(finalSlug)) {
    finalSlug = `${baseSlug}-${i}`
    i += 1
  }

  const ex = excerpt ? String(excerpt).trim() : excerptFromMd(String(contentMd))
  const tagList = parseTags(tags)
  const pub = publishedAt ? String(publishedAt) : null

  const post = await postsRepo.create({
    authorId: userId,
    title: String(title).trim(),
    slug: finalSlug,
    excerpt: ex,
    contentMd: String(contentMd),
    tags: tagList,
    publishedAt: pub,
  })

  ok(res, post)
})

router.patch('/:id', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = String(req.params.id)
  const { title, slug, excerpt, contentMd, tags, publishedAt } = req.body ?? {}

  const patch: any = {}

  if (title !== undefined) {
    const t = String(title).trim()
    if (!t) {
      fail(res, 40001, '标题不能为空')
      return
    }
    patch.title = t
  }

  if (contentMd !== undefined) {
    const md = String(contentMd)
    if (!md.trim()) {
      fail(res, 40001, '正文不能为空')
      return
    }
    patch.contentMd = md
    if (excerpt === undefined) {
      patch.excerpt = excerptFromMd(md)
    }
  }

  if (excerpt !== undefined) {
    patch.excerpt = String(excerpt).trim()
  }

  if (tags !== undefined) {
    patch.tags = parseTags(tags)
  }

  if (publishedAt !== undefined) {
    patch.publishedAt = publishedAt ? String(publishedAt) : null
  }

  if (slug !== undefined) {
    const baseSlug = slugify(String(slug))
    if (!baseSlug) {
      fail(res, 40002, 'slug 无效')
      return
    }

    let finalSlug = baseSlug
    let i = 2
    while (await postsRepo.isSlugTaken(finalSlug, id)) {
      finalSlug = `${baseSlug}-${i}`
      i += 1
    }

    patch.slug = finalSlug
  }

  try {
    const post = await postsRepo.update(id, patch)
    ok(res, post)
  } catch (e) {
    if (e instanceof Error && e.message === 'NOT_FOUND') {
      fail(res, 40401, '文章不存在', 404)
      return
    }
    fail(res, 50000, '更新失败', 500)
  }
})

router.delete('/:id', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = String(req.params.id)
  try {
    await postsRepo.softDelete(id)
    ok(res, { ok: true })
  } catch (e) {
    if (e instanceof Error && e.message === 'NOT_FOUND') {
      fail(res, 40401, '文章不存在', 404)
      return
    }
    fail(res, 50000, '删除失败', 500)
  }
})

export default router
