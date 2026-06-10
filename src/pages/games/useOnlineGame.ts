import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'

export type MultiplayerGameKey = 'tic-tac-toe' | 'memory' | 'chess'

type LobbyUser = {
  id: string
  username: string
  busy: boolean
  lastHeartbeatAt: string
}

type IncomingInvite = {
  id: string
  fromUserId: string
  fromUsername: string
  config: Record<string, unknown>
  createdAt: string
}

type OutgoingInvite = {
  id: string
  toUserId: string
  toUsername: string
  config: Record<string, unknown>
  createdAt: string
}

export type OnlineRoomView = {
  id: string
  gameKey: MultiplayerGameKey
  status: 'waiting' | 'playing' | 'finished'
  config: Record<string, unknown>
  state: Record<string, any>
  createdAt: string
  updatedAt: string
  role: string
  players: {
    host: { id: string; username: string }
    guest: { id: string; username: string } | null
  }
}

type LobbyPayload = {
  onlineUsers: LobbyUser[]
  incomingInvites: IncomingInvite[]
  outgoingInvites: OutgoingInvite[]
  activeRoom: OnlineRoomView | null
  queueing: boolean
}

export function formatHeartbeatTime(iso: string) {
  const timestamp = Date.parse(iso)
  if (!timestamp) return '心跳时间未知'

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSeconds < 5) return '刚刚在线'
  if (diffSeconds < 60) return `${diffSeconds} 秒前心跳`

  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes} 分钟前心跳`

  return `最后心跳 ${new Date(timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
}

export function useOnlineGame(gameKey: MultiplayerGameKey, enabled: boolean) {
  const user = useAuthStore(s => s.user)
  const [onlineUsers, setOnlineUsers] = useState<LobbyUser[]>([])
  const [incomingInvites, setIncomingInvites] = useState<IncomingInvite[]>([])
  const [outgoingInvites, setOutgoingInvites] = useState<OutgoingInvite[]>([])
  const [activeRoom, setActiveRoom] = useState<OnlineRoomView | null>(null)
  const [queueing, setQueueing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!enabled || !user) {
      setOnlineUsers([])
      setIncomingInvites([])
      setOutgoingInvites([])
      setActiveRoom(null)
      setQueueing(false)
      return
    }

    try {
      const data = await apiFetch<LobbyPayload>(`/api/v1/games/lobby/${gameKey}`)
      setOnlineUsers(data.onlineUsers)
      setIncomingInvites(data.incomingInvites)
      setOutgoingInvites(data.outgoingInvites)
      setActiveRoom(data.activeRoom)
      setQueueing(data.queueing)
      setError('')
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '加载联机大厅失败')
    }
  }, [enabled, gameKey, user])

  const heartbeat = useCallback(async () => {
    if (!enabled || !user) return
    try {
      await apiFetch<{ ok: true }>('/api/v1/games/presence/heartbeat', {
        method: 'POST',
        body: JSON.stringify({}),
      })
    } catch {
      // ignore heartbeat errors; lobby polling will surface a user-facing message
    }
  }, [enabled, user])

  useEffect(() => {
    if (!enabled || !user) return

    setLoading(true)
    void heartbeat()
    void refresh().finally(() => setLoading(false))

    const heartbeatTimer = window.setInterval(() => {
      void heartbeat()
    }, 15_000)

    const refreshTimer = window.setInterval(() => {
      void refresh()
    }, 2_500)

    return () => {
      window.clearInterval(heartbeatTimer)
      window.clearInterval(refreshTimer)
    }
  }, [enabled, heartbeat, refresh, user])

  const sendInvite = useCallback(async (targetUserId: string, config: Record<string, unknown>) => {
    await apiFetch('/api/v1/games/invites', {
      method: 'POST',
      body: JSON.stringify({ gameKey, targetUserId, config }),
    })
    await refresh()
  }, [gameKey, refresh])

  const acceptInvite = useCallback(async (inviteId: string) => {
    const room = await apiFetch<OnlineRoomView>(`/api/v1/games/invites/${encodeURIComponent(inviteId)}/accept`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
    setActiveRoom(room)
    await refresh()
  }, [refresh])

  const rejectInvite = useCallback(async (inviteId: string) => {
    await apiFetch(`/api/v1/games/invites/${encodeURIComponent(inviteId)}/reject`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
    await refresh()
  }, [refresh])

  const startRandomMatch = useCallback(async (config: Record<string, unknown>) => {
    const data = await apiFetch<{ matched: boolean; queueing?: boolean; room?: OnlineRoomView }>('/api/v1/games/random-match', {
      method: 'POST',
      body: JSON.stringify({ gameKey, config }),
    })
    if (data.room) setActiveRoom(data.room)
    await refresh()
    return data
  }, [gameKey, refresh])

  const cancelRandomMatch = useCallback(async () => {
    await apiFetch('/api/v1/games/random-match/cancel', {
      method: 'POST',
      body: JSON.stringify({ gameKey }),
    })
    await refresh()
  }, [gameKey, refresh])

  const roomAction = useCallback(async (roomId: string, type: string, payload: Record<string, unknown> = {}) => {
    const room = await apiFetch<OnlineRoomView>(`/api/v1/games/rooms/${encodeURIComponent(roomId)}/action`, {
      method: 'POST',
      body: JSON.stringify({ type, payload }),
    })
    setActiveRoom(room)
    await refresh()
    return room
  }, [refresh])

  const leaveRoom = useCallback(async (roomId: string) => {
    await apiFetch(`/api/v1/games/rooms/${encodeURIComponent(roomId)}/leave`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
    setActiveRoom(null)
    await refresh()
  }, [refresh])

  return {
    user,
    onlineUsers,
    incomingInvites,
    outgoingInvites,
    activeRoom,
    queueing,
    loading,
    error,
    refresh,
    sendInvite,
    acceptInvite,
    rejectInvite,
    startRandomMatch,
    cancelRandomMatch,
    roomAction,
    leaveRoom,
  }
}
