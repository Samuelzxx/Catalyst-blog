import { nanoid } from 'nanoid'
import { JsonDb } from './jsonDb.js'
import type { PostReaction, PostReactionVote } from './types.js'

const REACTIONS_FILE = 'reactions.json'

function nowIso(): string {
  return new Date().toISOString()
}

export class ReactionsRepo {
  private db: JsonDb

  constructor(db = new JsonDb()) {
    this.db = db
  }

  async list(): Promise<PostReaction[]> {
    const rows = await this.db.read<any[]>(REACTIONS_FILE, [])
    return rows.map(r => {
      const vote: PostReactionVote = r?.vote === 'up' || r?.vote === 'down' || r?.vote === 'question' ? r.vote : null
      const favorite = typeof r?.favorite === 'boolean' ? r.favorite : false
      const createdAt = typeof r?.createdAt === 'string' ? r.createdAt : nowIso()
      const updatedAt = typeof r?.updatedAt === 'string' ? r.updatedAt : createdAt
      return { ...r, vote, favorite, createdAt, updatedAt } as PostReaction
    })
  }

  async getForUser(postId: string, userId: string): Promise<PostReaction | null> {
    const rows = await this.list()
    return rows.find(r => r.postId === postId && r.userId === userId) ?? null
  }

  async getCounts(postId: string): Promise<{ up: number; question: number; down: number; favorite: number }> {
    const rows = await this.list()
    let up = 0
    let question = 0
    let down = 0
    let favorite = 0
    for (const r of rows) {
      if (r.postId !== postId) continue
      if (r.vote === 'up') up++
      if (r.vote === 'question') question++
      if (r.vote === 'down') down++
      if (r.favorite) favorite++
    }
    return { up, question, down, favorite }
  }

  async setVote(postId: string, userId: string, vote: PostReactionVote): Promise<PostReaction> {
    const rows = await this.list()
    const idx = rows.findIndex(r => r.postId === postId && r.userId === userId)
    const now = nowIso()
    if (idx === -1) {
      const row: PostReaction = {
        id: nanoid(),
        postId,
        userId,
        vote,
        favorite: false,
        createdAt: now,
        updatedAt: now,
      }
      await this.db.write(REACTIONS_FILE, [...rows, row])
      return row
    }

    const next = rows.slice()
    next[idx] = { ...next[idx], vote, updatedAt: now }
    await this.db.write(REACTIONS_FILE, next)
    return next[idx]
  }

  async setFavorite(postId: string, userId: string, favorite: boolean): Promise<PostReaction> {
    const rows = await this.list()
    const idx = rows.findIndex(r => r.postId === postId && r.userId === userId)
    const now = nowIso()
    if (idx === -1) {
      const row: PostReaction = {
        id: nanoid(),
        postId,
        userId,
        vote: null,
        favorite,
        createdAt: now,
        updatedAt: now,
      }
      await this.db.write(REACTIONS_FILE, [...rows, row])
      return row
    }

    const next = rows.slice()
    next[idx] = { ...next[idx], favorite, updatedAt: now }
    await this.db.write(REACTIONS_FILE, next)
    return next[idx]
  }
}

