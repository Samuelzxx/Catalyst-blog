import { nanoid } from 'nanoid'
import { JsonDb } from './jsonDb.js'
import type { PrivateMessage } from './types.js'

const FILE = 'messages.json'

function nowIso(): string {
  return new Date().toISOString()
}

export class MessagesRepo {
  private db: JsonDb

  constructor(db = new JsonDb()) {
    this.db = db
  }

  async list(): Promise<PrivateMessage[]> {
    return this.db.read<PrivateMessage[]>(FILE, [])
  }

  async inbox(userId: string): Promise<PrivateMessage[]> {
    const items = await this.list()
    return items.filter(m => m.toUserId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async outbox(userId: string): Promise<PrivateMessage[]> {
    const items = await this.list()
    return items
      .filter(m => m.fromUserId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async create(input: { fromUserId: string | null; fromName: string; toUserId: string; content: string }): Promise<PrivateMessage> {
    const content = input.content.trim()
    if (!content) throw new Error('EMPTY')
    if (content.length > 2000) throw new Error('TOO_LONG')

    const items = await this.list()
    const msg: PrivateMessage = {
      id: nanoid(),
      fromUserId: input.fromUserId,
      fromName: input.fromName,
      toUserId: input.toUserId,
      content,
      createdAt: nowIso(),
      readAt: null,
    }
    await this.db.write(FILE, [...items, msg])
    return msg
  }

  async markRead(id: string, userId: string): Promise<PrivateMessage> {
    const items = await this.list()
    const idx = items.findIndex(m => m.id === id)
    if (idx === -1) throw new Error('NOT_FOUND')
    if (items[idx].toUserId !== userId) throw new Error('FORBIDDEN')

    const next = items.slice()
    next[idx] = { ...next[idx], readAt: next[idx].readAt ?? nowIso() }
    await this.db.write(FILE, next)
    return next[idx]
  }
}

