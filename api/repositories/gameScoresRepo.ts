import { nanoid } from 'nanoid'
import { JsonDb } from './jsonDb.js'
import type { GameScoreEntry } from './types.js'

const FILE = 'game_scores.json'

function nowIso() {
  return new Date().toISOString()
}

function sortEntries(items: GameScoreEntry[]) {
  return [...items].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.updatedAt.localeCompare(b.updatedAt)
  })
}

export class GameScoresRepo {
  private db: JsonDb

  constructor(db = new JsonDb()) {
    this.db = db
  }

  async list(): Promise<GameScoreEntry[]> {
    return this.db.read<GameScoreEntry[]>(FILE, [])
  }

  async listByGameKey(gameKey: string): Promise<GameScoreEntry[]> {
    const items = await this.list()
    return sortEntries(items.filter(item => item.gameKey === gameKey))
  }

  async top(gameKey: string, limit = 20): Promise<GameScoreEntry[]> {
    return (await this.listByGameKey(gameKey)).slice(0, limit)
  }

  async upsertBest(input: { userId: string; gameKey: string; score: number }): Promise<{ entry: GameScoreEntry; updated: boolean }> {
    const score = Math.trunc(input.score)
    if (!Number.isFinite(score) || score <= 0) throw new Error('INVALID_SCORE')

    const items = await this.list()
    const idx = items.findIndex(item => item.userId === input.userId && item.gameKey === input.gameKey)

    if (idx === -1) {
      const entry: GameScoreEntry = {
        id: nanoid(),
        userId: input.userId,
        gameKey: input.gameKey,
        score,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      }
      await this.db.write(FILE, [...items, entry])
      return { entry, updated: true }
    }

    const current = items[idx]
    if (score <= current.score) {
      return { entry: current, updated: false }
    }

    const next = items.slice()
    const entry: GameScoreEntry = {
      ...current,
      score,
      updatedAt: nowIso(),
    }
    next[idx] = entry
    await this.db.write(FILE, next)
    return { entry, updated: true }
  }
}
