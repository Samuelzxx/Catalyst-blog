import { Router, type Request, type Response } from 'express'
import {
  applyRoomAction,
  createInitialRoomState,
  normalizeGameConfig,
  normalizeRoomState,
  roomRoleForUser,
} from '../../lib/gameMultiplayer.js'
import { ok, fail } from '../../lib/apiResponse.js'
import { requireAuth } from '../../middleware/auth.js'
import { GameRoomsRepo, type GameRoom, type MultiplayerGameKey } from '../../repositories/gameRoomsRepo.js'
import { GameScoresRepo } from '../../repositories/gameScoresRepo.js'
import { UsersRepo } from '../../repositories/usersRepo.js'

const router = Router()
const usersRepo = new UsersRepo()
const gameScoresRepo = new GameScoresRepo()
const gameRoomsRepo = new GameRoomsRepo()

const DOUBLE_HARD_MEMORY_GAME_KEY = 'memory-double-hard'
const MULTIPLAYER_GAME_KEYS: MultiplayerGameKey[] = ['tic-tac-toe', 'memory', 'chess']

function isMultiplayerGameKey(value: string): value is MultiplayerGameKey {
  return MULTIPLAYER_GAME_KEYS.includes(value as MultiplayerGameKey)
}

function stableConfigKey(config: Record<string, unknown>) {
  return JSON.stringify(Object.keys(config).sort().reduce<Record<string, unknown>>((acc, key) => {
    acc[key] = config[key]
    return acc
  }, {}))
}

async function buildMemoryLeaderboard(limit = 20) {
  const [entries, users] = await Promise.all([
    gameScoresRepo.top(DOUBLE_HARD_MEMORY_GAME_KEY, limit),
    usersRepo.list(),
  ])

  const byId = new Map(users.map(user => [user.id, user] as const))

  return entries.map((entry, index) => ({
    rank: index + 1,
    userId: entry.userId,
    username: byId.get(entry.userId)?.username ?? '未知用户',
    score: entry.score,
    updatedAt: entry.updatedAt,
  }))
}

async function syncRoom(room: GameRoom) {
  const normalized = normalizeRoomState(room)
  if (normalized.status === room.status && JSON.stringify(normalized.state) === JSON.stringify(room.state)) {
    return room
  }
  return (await gameRoomsRepo.updateRoom(room.id, () => normalized)) ?? normalized
}

async function buildRoomView(room: GameRoom, userId: string) {
  const current = await syncRoom(room)
  const users = await usersRepo.list()
  const byId = new Map(users.map(user => [user.id, user] as const))
  return {
    id: current.id,
    gameKey: current.gameKey,
    status: current.status,
    config: current.config,
    state: current.state,
    createdAt: current.createdAt,
    updatedAt: current.updatedAt,
    role: roomRoleForUser(current, userId),
    players: {
      host: {
        id: current.hostUserId,
        username: byId.get(current.hostUserId)?.username ?? '未知用户',
      },
      guest: current.guestUserId
        ? {
            id: current.guestUserId,
            username: byId.get(current.guestUserId)?.username ?? '未知用户',
          }
        : null,
    },
  }
}

async function ensureNoActiveRoom(gameKey: MultiplayerGameKey, userId: string) {
  const room = await gameRoomsRepo.findActiveRoomByUser(gameKey, userId)
  if (room) throw new Error('ACTIVE_ROOM')
}

router.get('/memory-double-hard/leaderboard', async (_req: Request, res: Response): Promise<void> => {
  ok(res, await buildMemoryLeaderboard())
})

router.post('/memory-double-hard/leaderboard', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const score = Number(req.body?.score)

  if (!Number.isFinite(score) || Math.trunc(score) <= 0) {
    fail(res, 40001, '分数必须是大于 0 的整数')
    return
  }

  try {
    const result = await gameScoresRepo.upsertBest({
      userId,
      gameKey: DOUBLE_HARD_MEMORY_GAME_KEY,
      score: Math.trunc(score),
    })
    const leaderboard = await buildMemoryLeaderboard()
    const rank = leaderboard.find(item => item.userId === userId)?.rank ?? null

    ok(res, {
      updated: result.updated,
      bestScore: result.entry.score,
      rank,
      leaderboard,
    })
  } catch (error) {
    if (error instanceof Error && error.message === 'INVALID_SCORE') {
      fail(res, 40001, '分数必须是大于 0 的整数')
      return
    }
    fail(res, 50000, '保存排行榜失败', 500)
  }
})

router.post('/presence/heartbeat', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  await gameRoomsRepo.touchPresence(userId)
  ok(res, { ok: true })
})

router.get('/lobby/:gameKey', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const gameKey = String(req.params.gameKey)
  if (!isMultiplayerGameKey(gameKey)) {
    fail(res, 40001, '不支持的游戏类型')
    return
  }

  await gameRoomsRepo.cleanup()
  const [users, presences, invites, rooms, queue] = await Promise.all([
    usersRepo.list(),
    gameRoomsRepo.listPresences(),
    gameRoomsRepo.listInvites(),
    gameRoomsRepo.listRooms(),
    gameRoomsRepo.listQueue(),
  ])

  const byId = new Map(users.map(user => [user.id, user] as const))
  const activeRoom = rooms.find(room => room.gameKey === gameKey && room.status !== 'finished' && (room.hostUserId === userId || room.guestUserId === userId))
  const busyUserIds = new Set(
    rooms
      .filter(room => room.gameKey === gameKey && room.status !== 'finished')
      .flatMap(room => [room.hostUserId, room.guestUserId].filter(Boolean) as string[]),
  )

  ok(res, {
    onlineUsers: presences
      .filter(item => item.userId !== userId)
      .map(item => {
        const user = byId.get(item.userId)
        if (!user) return null
        return {
          id: user.id,
          username: user.username,
          busy: busyUserIds.has(user.id),
          lastHeartbeatAt: item.updatedAt,
        }
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort((a, b) => Date.parse(b.lastHeartbeatAt) - Date.parse(a.lastHeartbeatAt))
      .map(user => ({
        id: user.id,
        username: user.username,
        busy: user.busy,
        lastHeartbeatAt: user.lastHeartbeatAt,
      })),
    incomingInvites: invites
      .filter(invite => invite.gameKey === gameKey && invite.status === 'pending' && invite.toUserId === userId)
      .map(invite => ({
        id: invite.id,
        fromUserId: invite.fromUserId,
        fromUsername: byId.get(invite.fromUserId)?.username ?? '未知用户',
        config: invite.config,
        createdAt: invite.createdAt,
      })),
    outgoingInvites: invites
      .filter(invite => invite.gameKey === gameKey && invite.status === 'pending' && invite.fromUserId === userId)
      .map(invite => ({
        id: invite.id,
        toUserId: invite.toUserId,
        toUsername: byId.get(invite.toUserId)?.username ?? '未知用户',
        config: invite.config,
        createdAt: invite.createdAt,
      })),
    activeRoom: activeRoom ? await buildRoomView(activeRoom, userId) : null,
    queueing: queue.some(item => item.userId === userId && item.gameKey === gameKey),
  })
})

router.post('/invites', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const gameKey = String(req.body?.gameKey ?? '')
  const targetUserId = String(req.body?.targetUserId ?? '')

  if (!isMultiplayerGameKey(gameKey) || !targetUserId || targetUserId === userId) {
    fail(res, 40001, '邀请参数无效')
    return
  }

  const config = normalizeGameConfig(gameKey, (req.body?.config ?? {}) as Record<string, unknown>)
  const [target, presences] = await Promise.all([usersRepo.getById(targetUserId), gameRoomsRepo.listPresences()])
  if (!target) {
    fail(res, 40401, '目标玩家不存在', 404)
    return
  }
  if (!presences.some(item => item.userId === targetUserId)) {
    fail(res, 40002, '目标玩家当前不在线')
    return
  }

  try {
    await ensureNoActiveRoom(gameKey, userId)
    await ensureNoActiveRoom(gameKey, targetUserId)
    const invite = await gameRoomsRepo.createInvite({ gameKey, fromUserId: userId, toUserId: targetUserId, config })
    ok(res, invite)
  } catch (error) {
    if (error instanceof Error && error.message === 'ACTIVE_ROOM') {
      fail(res, 40003, '你或对方已在该游戏的房间中')
      return
    }
    fail(res, 50000, '发送邀请失败', 500)
  }
})

router.post('/invites/:id/accept', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const inviteId = String(req.params.id)
  const invites = await gameRoomsRepo.listInvites()
  const invite = invites.find(item => item.id === inviteId)
  if (!invite || invite.status !== 'pending') {
    fail(res, 40401, '邀请不存在或已失效', 404)
    return
  }
  if (invite.toUserId !== userId) {
    fail(res, 40301, '无权限', 403)
    return
  }

  try {
    await ensureNoActiveRoom(invite.gameKey, invite.fromUserId)
    await ensureNoActiveRoom(invite.gameKey, invite.toUserId)
    await gameRoomsRepo.updateInvite(invite.id, current => ({ ...current, status: 'accepted', respondedAt: new Date().toISOString() }))
    await gameRoomsRepo.removeQueue(invite.fromUserId, invite.gameKey)
    await gameRoomsRepo.removeQueue(invite.toUserId, invite.gameKey)
    const room = await gameRoomsRepo.createRoom({
      gameKey: invite.gameKey,
      hostUserId: invite.fromUserId,
      guestUserId: invite.toUserId,
      status: 'playing',
      config: invite.config,
      state: createInitialRoomState(invite.gameKey, invite.config),
    })
    ok(res, await buildRoomView(room, userId))
  } catch (error) {
    if (error instanceof Error && error.message === 'ACTIVE_ROOM') {
      fail(res, 40002, '你或对方已在该游戏的房间中')
      return
    }
    fail(res, 50000, '接受邀请失败', 500)
  }
})

router.post('/invites/:id/reject', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const inviteId = String(req.params.id)
  const invite = await gameRoomsRepo.updateInvite(inviteId, current => {
    if (current.toUserId !== userId || current.status !== 'pending') throw new Error('FORBIDDEN')
    return { ...current, status: 'rejected', respondedAt: new Date().toISOString() }
  }).catch(() => null)

  if (!invite) {
    fail(res, 40401, '邀请不存在或已失效', 404)
    return
  }
  ok(res, { ok: true })
})

router.post('/random-match', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const gameKey = String(req.body?.gameKey ?? '')
  if (!isMultiplayerGameKey(gameKey)) {
    fail(res, 40001, '不支持的游戏类型')
    return
  }

  const config = normalizeGameConfig(gameKey, (req.body?.config ?? {}) as Record<string, unknown>)
  const configKey = stableConfigKey(config)

  try {
    await ensureNoActiveRoom(gameKey, userId)
    const [queue, presences] = await Promise.all([gameRoomsRepo.listQueue(), gameRoomsRepo.listPresences()])
    const onlineSet = new Set(presences.map(item => item.userId))
    const candidate = queue.find(item => item.gameKey === gameKey && item.userId !== userId && stableConfigKey(item.config) === configKey && onlineSet.has(item.userId))

    if (!candidate) {
      await gameRoomsRepo.upsertQueue({ userId, gameKey, config })
      ok(res, { matched: false, queueing: true })
      return
    }

    await gameRoomsRepo.removeQueue(candidate.userId, gameKey)
    await gameRoomsRepo.removeQueue(userId, gameKey)
    const room = await gameRoomsRepo.createRoom({
      gameKey,
      hostUserId: candidate.userId,
      guestUserId: userId,
      status: 'playing',
      config,
      state: createInitialRoomState(gameKey, config),
    })
    ok(res, {
      matched: true,
      room: await buildRoomView(room, userId),
    })
  } catch (error) {
    if (error instanceof Error && error.message === 'ACTIVE_ROOM') {
      fail(res, 40002, '你已在该游戏的房间中')
      return
    }
    fail(res, 50000, '随机匹配失败', 500)
  }
})

router.post('/random-match/cancel', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const gameKey = String(req.body?.gameKey ?? '')
  if (!isMultiplayerGameKey(gameKey)) {
    fail(res, 40001, '不支持的游戏类型')
    return
  }
  await gameRoomsRepo.removeQueue(userId, gameKey)
  ok(res, { ok: true })
})

router.post('/rooms/:id/action', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const roomId = String(req.params.id)
  const type = String(req.body?.type ?? '')
  const payload = (req.body?.payload ?? {}) as Record<string, unknown>
  const room = (await gameRoomsRepo.listRooms()).find(item => item.id === roomId)
  if (!room) {
    fail(res, 40401, '房间不存在', 404)
    return
  }

  try {
    const nextRoom = applyRoomAction(room, userId, type, payload)
    const saved = await gameRoomsRepo.updateRoom(roomId, () => nextRoom)
    ok(res, await buildRoomView(saved ?? nextRoom, userId))
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      fail(res, 40301, '无权限', 403)
      return
    }
    if (error instanceof Error && error.message === 'INVALID_ACTION') {
      fail(res, 40001, '当前动作无效')
      return
    }
    fail(res, 50000, '提交动作失败', 500)
  }
})

router.post('/rooms/:id/leave', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const roomId = String(req.params.id)
  const room = (await gameRoomsRepo.listRooms()).find(item => item.id === roomId)
  if (!room) {
    fail(res, 40401, '房间不存在', 404)
    return
  }
  if (room.hostUserId !== userId && room.guestUserId !== userId) {
    fail(res, 40301, '无权限', 403)
    return
  }
  await gameRoomsRepo.deleteRoom(roomId)
  ok(res, { ok: true })
})

export default router
