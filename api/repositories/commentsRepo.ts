import { nanoid } from 'nanoid'
import { JsonDb } from './jsonDb.js'
import type { Comment, CommentReactionVote } from './types.js'

const COMMENTS_FILE = 'comments.json'

function nowIso(): string {
  return new Date().toISOString()
}

export class CommentsRepo {
  private db: JsonDb

  constructor(db = new JsonDb()) {
    this.db = db
  }

  async list(): Promise<Comment[]> {
    const rows = await this.db.read<any[]>(COMMENTS_FILE, [])
    return rows.map(r => {
      const parentId = typeof r?.parentId === 'string' ? r.parentId : null
      const deletedAt = typeof r?.deletedAt === 'string' ? r.deletedAt : null
      const upUserIds = Array.isArray(r?.upUserIds) ? (r.upUserIds.filter(Boolean) as string[]) : []
      const downUserIds = Array.isArray(r?.downUserIds) ? (r.downUserIds.filter(Boolean) as string[]) : []
      const createdAt = typeof r?.createdAt === 'string' ? r.createdAt : nowIso()
      const updatedAt = typeof r?.updatedAt === 'string' ? r.updatedAt : createdAt
      return { ...r, parentId, deletedAt, upUserIds, downUserIds, createdAt, updatedAt } as Comment
    })
  }

  async getById(id: string): Promise<Comment | null> {
    const rows = await this.list()
    return rows.find(c => c.id === id) ?? null
  }

  async listByPostId(postId: string): Promise<Comment[]> {
    const rows = await this.list()
    return rows
      .filter(c => c.postId === postId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  async create(input: { postId: string; authorId: string; parentId: string | null; content: string }): Promise<Comment> {
    const rows = await this.list()
    const now = nowIso()
    const comment: Comment = {
      id: nanoid(),
      postId: input.postId,
      authorId: input.authorId,
      parentId: input.parentId,
      content: input.content,
      deletedAt: null,
      upUserIds: [],
      downUserIds: [],
      createdAt: now,
      updatedAt: now,
    }
    await this.db.write(COMMENTS_FILE, [...rows, comment])
    return comment
  }

  async softDelete(id: string): Promise<Comment> {
    const rows = await this.list()
    const idx = rows.findIndex(c => c.id === id)
    if (idx === -1) throw new Error('NOT_FOUND')
    const now = nowIso()
    const next = rows.slice()
    next[idx] = { ...next[idx], deletedAt: now, updatedAt: now, content: '' }
    await this.db.write(COMMENTS_FILE, next)
    return next[idx]
  }

  async setReaction(id: string, userId: string, vote: CommentReactionVote): Promise<Comment> {
    const rows = await this.list()
    const idx = rows.findIndex(c => c.id === id)
    if (idx === -1) throw new Error('NOT_FOUND')

    const cur = rows[idx]
    const up = new Set(cur.upUserIds)
    const down = new Set(cur.downUserIds)

    up.delete(userId)
    down.delete(userId)
    if (vote === 'up') up.add(userId)
    if (vote === 'down') down.add(userId)

    const now = nowIso()
    const next = rows.slice()
    next[idx] = { ...cur, upUserIds: Array.from(up), downUserIds: Array.from(down), updatedAt: now }
    await this.db.write(COMMENTS_FILE, next)
    return next[idx]
  }
}

