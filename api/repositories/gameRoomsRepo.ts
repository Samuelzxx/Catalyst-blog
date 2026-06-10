import { nanoid } from 'nanoid'
import { JsonDb, type JsonValue } from './jsonDb.js'

export type MultiplayerGameKey = 'tic-tac-toe' | 'memory' | 'chess'

export type GamePresence = {
  userId: string
  updatedAt: string
}

export type GameInvite = {
  id: string
  gameKey: MultiplayerGameKey
  fromUserId: string
  toUserId: string
  config: { [key: string]: JsonValue }
  status: 'pending' | 'accepted' | 'rejected'
  createdAt: string
  respondedAt: string | null
}

export type MatchQueueEntry = {
  id: string
  userId: string
  gameKey: MultiplayerGameKey
  config: { [key: string]: JsonValue }
  createdAt: string
}

export type GameRoom = {
  id: string
  gameKey: MultiplayerGameKey
  hostUserId: string
  guestUserId: string | null
  status: 'waiting' | 'playing' | 'finished'
  config: { [key: string]: JsonValue }
  state: { [key: string]: JsonValue }
  createdAt: string
  updatedAt: string
}

const PRESENCE_FILE = 'game_presence.json'
const INVITES_FILE = 'game_invites.json'
const QUEUE_FILE = 'game_match_queue.json'
const ROOMS_FILE = 'game_rooms.json'

const PRESENCE_TTL_MS = 35_000
const INVITE_TTL_MS = 2 * 60_000
const QUEUE_TTL_MS = 60_000
const ROOM_FINISHED_TTL_MS = 24 * 60 * 60_000

function nowIso() {
  return new Date().toISOString()
}

function isFresh(iso: string, ttlMs: number, now = Date.now()) {
  const time = Date.parse(iso)
  if (!time) return false
  return now - time < ttlMs
}

export class GameRoomsRepo {
  private db: JsonDb

  constructor(db = new JsonDb()) {
    this.db = db
  }

  async cleanup(): Promise<void> {
    const now = Date.now()
    const [presences, invites, queue, rooms] = await Promise.all([
      this.listPresencesRaw(),
      this.listInvitesRaw(),
      this.listQueueRaw(),
      this.listRoomsRaw(),
    ])

    const nextPresences = presences.filter(item => isFresh(item.updatedAt, PRESENCE_TTL_MS, now))
    const nextInvites = invites.filter(item => item.status !== 'pending' || isFresh(item.createdAt, INVITE_TTL_MS, now))
    const nextQueue = queue.filter(item => isFresh(item.createdAt, QUEUE_TTL_MS, now))
    const nextRooms = rooms.filter(room => {
      if (room.status !== 'finished') return true
      return isFresh(room.updatedAt, ROOM_FINISHED_TTL_MS, now)
    })

    await Promise.all([
      this.db.write(PRESENCE_FILE, nextPresences),
      this.db.write(INVITES_FILE, nextInvites),
      this.db.write(QUEUE_FILE, nextQueue),
      this.db.write(ROOMS_FILE, nextRooms),
    ])
  }

  private listPresencesRaw(): Promise<GamePresence[]> {
    return this.db.read<GamePresence[]>(PRESENCE_FILE, [])
  }

  private listInvitesRaw(): Promise<GameInvite[]> {
    return this.db.read<GameInvite[]>(INVITES_FILE, [])
  }

  private listQueueRaw(): Promise<MatchQueueEntry[]> {
    return this.db.read<MatchQueueEntry[]>(QUEUE_FILE, [])
  }

  private listRoomsRaw(): Promise<GameRoom[]> {
    return this.db.read<GameRoom[]>(ROOMS_FILE, [])
  }

  async listPresences(): Promise<GamePresence[]> {
    await this.cleanup()
    return this.listPresencesRaw()
  }

  async touchPresence(userId: string): Promise<void> {
    await this.cleanup()
    const items = await this.listPresencesRaw()
    const idx = items.findIndex(item => item.userId === userId)
    const next = items.slice()
    const updatedAt = nowIso()

    if (idx === -1) next.push({ userId, updatedAt })
    else next[idx] = { userId, updatedAt }

    await this.db.write(PRESENCE_FILE, next)
  }

  async listInvites(): Promise<GameInvite[]> {
    await this.cleanup()
    return this.listInvitesRaw()
  }

  async createInvite(input: {
    gameKey: MultiplayerGameKey
    fromUserId: string
    toUserId: string
    config: { [key: string]: JsonValue }
  }): Promise<GameInvite> {
    await this.cleanup()
    const items = await this.listInvitesRaw()
    const invite: GameInvite = {
      id: nanoid(),
      gameKey: input.gameKey,
      fromUserId: input.fromUserId,
      toUserId: input.toUserId,
      config: input.config,
      status: 'pending',
      createdAt: nowIso(),
      respondedAt: null,
    }
    await this.db.write(INVITES_FILE, [...items, invite])
    return invite
  }

  async updateInvite(id: string, recipe: (invite: GameInvite) => GameInvite): Promise<GameInvite | null> {
    await this.cleanup()
    const items = await this.listInvitesRaw()
    const idx = items.findIndex(item => item.id === id)
    if (idx === -1) return null
    const next = items.slice()
    next[idx] = recipe(items[idx])
    await this.db.write(INVITES_FILE, next)
    return next[idx]
  }

  async listQueue(): Promise<MatchQueueEntry[]> {
    await this.cleanup()
    return this.listQueueRaw()
  }

  async upsertQueue(input: { userId: string; gameKey: MultiplayerGameKey; config: { [key: string]: JsonValue } }): Promise<MatchQueueEntry> {
    await this.cleanup()
    const items = await this.listQueueRaw()
    const idx = items.findIndex(item => item.userId === input.userId && item.gameKey === input.gameKey)
    const next = items.slice()
    const entry: MatchQueueEntry = {
      id: idx === -1 ? nanoid() : next[idx].id,
      userId: input.userId,
      gameKey: input.gameKey,
      config: input.config,
      createdAt: nowIso(),
    }

    if (idx === -1) next.push(entry)
    else next[idx] = entry

    await this.db.write(QUEUE_FILE, next)
    return entry
  }

  async removeQueue(userId: string, gameKey: MultiplayerGameKey): Promise<void> {
    await this.cleanup()
    const items = await this.listQueueRaw()
    await this.db.write(QUEUE_FILE, items.filter(item => !(item.userId === userId && item.gameKey === gameKey)))
  }

  async listRooms(): Promise<GameRoom[]> {
    await this.cleanup()
    return this.listRoomsRaw()
  }

  async findActiveRoomByUser(gameKey: MultiplayerGameKey, userId: string): Promise<GameRoom | null> {
    const rooms = await this.listRooms()
    return rooms.find(room => room.gameKey === gameKey && room.status !== 'finished' && (room.hostUserId === userId || room.guestUserId === userId)) ?? null
  }

  async createRoom(input: Omit<GameRoom, 'id' | 'createdAt' | 'updatedAt'>): Promise<GameRoom> {
    await this.cleanup()
    const rooms = await this.listRoomsRaw()
    const room: GameRoom = {
      id: nanoid(),
      ...input,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
    await this.db.write(ROOMS_FILE, [...rooms, room])
    return room
  }

  async updateRoom(id: string, recipe: (room: GameRoom) => GameRoom): Promise<GameRoom | null> {
    await this.cleanup()
    const rooms = await this.listRoomsRaw()
    const idx = rooms.findIndex(room => room.id === id)
    if (idx === -1) return null
    const next = rooms.slice()
    next[idx] = { ...recipe(rooms[idx]), updatedAt: nowIso() }
    await this.db.write(ROOMS_FILE, next)
    return next[idx]
  }

  async deleteRoom(id: string): Promise<void> {
    await this.cleanup()
    const rooms = await this.listRoomsRaw()
    await this.db.write(ROOMS_FILE, rooms.filter(room => room.id !== id))
  }
}
