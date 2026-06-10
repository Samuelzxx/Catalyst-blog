import { Chess } from 'chess.js'
import type { GameRoom, MultiplayerGameKey } from '../repositories/gameRoomsRepo.js'
import type { JsonValue } from '../repositories/jsonDb.js'

type TicTacToeCell = 'X' | 'O' | null
type TicTacToePlayer = 'X' | 'O'
type TicTacToePositions = Record<TicTacToePlayer, number[]>
type MemoryVariant = 'classic' | 'double'
type MemorySuit = 'spade' | 'heart' | 'club' | 'diamond'
type ChessWinner = 'white' | 'black' | 'draw' | null

type MemoryCard = {
  id: string
  suit: MemorySuit
  rank: number
  pairKey: string
  matched: boolean
}

const MEMORY_SUITS: MemorySuit[] = ['spade', 'heart', 'club', 'diamond']
const TIC_TAC_TOE_WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const

function shuffle<T>(items: T[]) {
  const next = [...items]
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[next[index], next[swapIndex]] = [next[swapIndex], next[index]]
  }
  return next
}

function nowIso() {
  return new Date().toISOString()
}

function applyUciMoves(moveUcis: string[]) {
  const chess = new Chess()
  for (const uci of moveUcis) {
    const from = uci.slice(0, 2)
    const to = uci.slice(2, 4)
    const promotion = uci.length > 4 ? uci.slice(4) : undefined
    const ok = chess.move({ from, to, promotion: promotion as 'q' | 'r' | 'b' | 'n' | undefined })
    if (!ok) throw new Error(`INVALID_UCI:${uci}`)
  }
  return chess
}

function createMemoryDeck(variant: MemoryVariant) {
  const cards: MemoryCard[] = []
  for (const suit of MEMORY_SUITS) {
    for (let rank = 1; rank <= 13; rank += 1) {
      const copies = variant === 'double' ? 2 : 1
      for (let copy = 0; copy < copies; copy += 1) {
        cards.push({
          id: `${variant}-${suit}-${rank}-${copy}`,
          suit,
          rank,
          pairKey: variant === 'classic' ? String(rank) : `${suit}-${rank}`,
          matched: false,
        })
      }
    }
  }
  return shuffle(cards)
}

function getWinner(board: TicTacToeCell[]) {
  for (const [a, b, c] of TIC_TAC_TOE_WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a]
  }
  return null
}

function applyTicTacToeMove(board: TicTacToeCell[], positions: TicTacToePositions, player: TicTacToePlayer, index: number) {
  if (board[index] !== null) return null
  const nextBoard = [...board]
  const nextPositions: TicTacToePositions = { X: [...positions.X], O: [...positions.O] }
  nextBoard[index] = player
  nextPositions[player].push(index)
  if (nextPositions[player].length > 3) {
    const removed = nextPositions[player].shift()
    if (removed != null) nextBoard[removed] = null
  }
  return { board: nextBoard, positions: nextPositions }
}

export function normalizeGameConfig(gameKey: MultiplayerGameKey, config: Record<string, unknown>): { [key: string]: JsonValue } {
  if (gameKey === 'memory') {
    return {
      variant: config.variant === 'double' ? 'double' : 'classic',
    }
  }

  if (gameKey === 'chess') {
    const minutes = Number(config.minutes)
    const increment = Number(config.increment)
    return {
      minutes: [3, 5, 10, 15].includes(minutes) ? minutes : 5,
      increment: [0, 1, 2, 5].includes(increment) ? increment : 0,
    }
  }

  return {}
}

export function createInitialRoomState(gameKey: MultiplayerGameKey, config: Record<string, unknown>): { [key: string]: JsonValue } {
  if (gameKey === 'tic-tac-toe') {
    return {
      board: Array<TicTacToeCell>(9).fill(null),
      positions: { X: [], O: [] } as TicTacToePositions,
      currentPlayer: 'X' as TicTacToePlayer,
      winner: null as TicTacToePlayer | null,
    }
  }

  if (gameKey === 'memory') {
    const variant = config.variant === 'double' ? 'double' : 'classic'
    return {
      variant,
      cards: createMemoryDeck(variant),
      revealed: [] as number[],
      resolveAt: null as string | null,
      currentPlayer: 'A' as 'A' | 'B',
      playerAPairs: 0,
      playerBPairs: 0,
      winner: null as 'A' | 'B' | 'draw' | null,
    }
  }

  const minutes = Number(config.minutes) || 5
  const increment = Number(config.increment) || 0
  return {
    moveUcis: [] as string[],
    whiteClockMs: minutes * 60 * 1000,
    blackClockMs: minutes * 60 * 1000,
    increment,
    winner: null as ChessWinner,
    lastTickAt: nowIso(),
  }
}

export function normalizeRoomState(room: GameRoom): GameRoom {
  if (room.gameKey === 'memory') {
    return normalizeMemoryRoom(room)
  }
  if (room.gameKey === 'chess') {
    return normalizeChessRoom(room)
  }
  return room
}

function normalizeMemoryRoom(room: GameRoom): GameRoom {
  const state = room.state as {
    cards: MemoryCard[]
    revealed: number[]
    resolveAt: string | null
    currentPlayer: 'A' | 'B'
    playerAPairs: number
    playerBPairs: number
    winner: 'A' | 'B' | 'draw' | null
  }

  if (!state.resolveAt || Date.parse(state.resolveAt) > Date.now()) return room

  const [first, second] = state.revealed
  const firstCard = state.cards[first]
  const secondCard = state.cards[second]
  if (!firstCard || !secondCard) {
    return {
      ...room,
      state: { ...state, revealed: [], resolveAt: null },
    }
  }

  if (firstCard.pairKey === secondCard.pairKey) {
    const cards = state.cards.map((card, index) => (
      index === first || index === second ? { ...card, matched: true } : card
    ))
    const nextPlayerAPairs = state.currentPlayer === 'A' ? state.playerAPairs + 1 : state.playerAPairs
    const nextPlayerBPairs = state.currentPlayer === 'B' ? state.playerBPairs + 1 : state.playerBPairs
    const allMatched = cards.every(card => card.matched)
    return {
      ...room,
      status: allMatched ? 'finished' : room.status,
      state: {
        ...state,
        cards,
        revealed: [],
        resolveAt: null,
        playerAPairs: nextPlayerAPairs,
        playerBPairs: nextPlayerBPairs,
        winner: allMatched
          ? nextPlayerAPairs === nextPlayerBPairs
            ? 'draw'
            : nextPlayerAPairs > nextPlayerBPairs
              ? 'A'
              : 'B'
          : state.winner,
      },
    }
  }

  return {
    ...room,
    state: {
      ...state,
      revealed: [],
      resolveAt: null,
      currentPlayer: state.currentPlayer === 'A' ? 'B' : 'A',
    },
  }
}

function normalizeChessRoom(room: GameRoom): GameRoom {
  if (room.status !== 'playing') return room

  const state = room.state as {
    moveUcis: string[]
    whiteClockMs: number
    blackClockMs: number
    increment: number
    winner: ChessWinner
    lastTickAt: string
  }

  const chess = applyUciMoves(state.moveUcis)
  const now = Date.now()
  const lastTick = Date.parse(state.lastTickAt) || now
  const delta = Math.max(0, now - lastTick)
  if (!delta) return room

  if (chess.turn() === 'w') {
    const next = state.whiteClockMs - delta
    if (next <= 0) {
      return {
        ...room,
        status: 'finished',
        state: { ...state, whiteClockMs: 0, winner: 'black', lastTickAt: nowIso() },
      }
    }
    return {
      ...room,
      state: { ...state, whiteClockMs: next, lastTickAt: nowIso() },
    }
  }

  const next = state.blackClockMs - delta
  if (next <= 0) {
    return {
      ...room,
      status: 'finished',
      state: { ...state, blackClockMs: 0, winner: 'white', lastTickAt: nowIso() },
    }
  }
  return {
    ...room,
    state: { ...state, blackClockMs: next, lastTickAt: nowIso() },
  }
}

export function applyRoomAction(room: GameRoom, userId: string, type: string, payload: Record<string, unknown>): GameRoom {
  const normalizedRoom = normalizeRoomState(room)
  if (normalizedRoom.hostUserId !== userId && normalizedRoom.guestUserId !== userId) {
    throw new Error('FORBIDDEN')
  }

  if (normalizedRoom.gameKey === 'tic-tac-toe') {
    return applyTicTacToeAction(normalizedRoom, userId, type, payload)
  }
  if (normalizedRoom.gameKey === 'memory') {
    return applyMemoryAction(normalizedRoom, userId, type, payload)
  }
  return applyChessAction(normalizedRoom, userId, type, payload)
}

function applyTicTacToeAction(room: GameRoom, userId: string, type: string, payload: Record<string, unknown>): GameRoom {
  const state = room.state as {
    board: TicTacToeCell[]
    positions: TicTacToePositions
    currentPlayer: TicTacToePlayer
    winner: TicTacToePlayer | null
  }
  const player = room.hostUserId === userId ? 'X' : 'O'

  if (type === 'restart') {
    return {
      ...room,
      status: 'playing',
      state: createInitialRoomState('tic-tac-toe', room.config),
    }
  }

  if (type !== 'move') throw new Error('INVALID_ACTION')
  if (room.status !== 'playing' || state.winner || state.currentPlayer !== player) throw new Error('INVALID_ACTION')

  const index = Number(payload.index)
  if (!Number.isInteger(index) || index < 0 || index > 8) throw new Error('INVALID_ACTION')
  const nextState = applyTicTacToeMove(state.board, state.positions, player, index)
  if (!nextState) throw new Error('INVALID_ACTION')
  const winner = getWinner(nextState.board)

  return {
    ...room,
    status: winner ? 'finished' : 'playing',
    state: {
      ...state,
      ...nextState,
      currentPlayer: winner ? state.currentPlayer : player === 'X' ? 'O' : 'X',
      winner,
    },
  }
}

function applyMemoryAction(room: GameRoom, userId: string, type: string, payload: Record<string, unknown>): GameRoom {
  const state = normalizeMemoryRoom(room).state as {
    variant: MemoryVariant
    cards: MemoryCard[]
    revealed: number[]
    resolveAt: string | null
    currentPlayer: 'A' | 'B'
    playerAPairs: number
    playerBPairs: number
    winner: 'A' | 'B' | 'draw' | null
  }
  const side = room.hostUserId === userId ? 'A' : 'B'

  if (type === 'restart') {
    return {
      ...room,
      status: 'playing',
      state: createInitialRoomState('memory', room.config),
    }
  }

  if (type !== 'flip') throw new Error('INVALID_ACTION')
  if (room.status !== 'playing' || state.winner || state.currentPlayer !== side || state.resolveAt) throw new Error('INVALID_ACTION')

  const index = Number(payload.index)
  if (!Number.isInteger(index) || index < 0 || index >= state.cards.length) throw new Error('INVALID_ACTION')
  const card = state.cards[index]
  if (!card || card.matched || state.revealed.includes(index)) throw new Error('INVALID_ACTION')

  const revealed = [...state.revealed, index]
  if (revealed.length < 2) {
    return {
      ...room,
      state: { ...state, revealed },
    }
  }

  return {
    ...room,
    state: {
      ...state,
      revealed,
      resolveAt: new Date(Date.now() + 1200).toISOString(),
    },
  }
}

function resolveChessWinner(chess: Chess): ChessWinner {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? 'black' : 'white'
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) return 'draw'
  return null
}

function applyChessAction(room: GameRoom, userId: string, type: string, payload: Record<string, unknown>): GameRoom {
  const normalizedRoom = normalizeChessRoom(room)
  const state = normalizedRoom.state as {
    moveUcis: string[]
    whiteClockMs: number
    blackClockMs: number
    increment: number
    winner: ChessWinner
    lastTickAt: string
  }
  const color = normalizedRoom.hostUserId === userId ? 'white' : 'black'

  if (type === 'restart') {
    return {
      ...normalizedRoom,
      status: 'playing',
      state: createInitialRoomState('chess', room.config),
    }
  }

  if (type === 'resign') {
    return {
      ...normalizedRoom,
      status: 'finished',
      state: {
        ...state,
        winner: color === 'white' ? 'black' : 'white',
        lastTickAt: nowIso(),
      },
    }
  }

  if (type !== 'move') throw new Error('INVALID_ACTION')
  if (normalizedRoom.status !== 'playing' || state.winner) throw new Error('INVALID_ACTION')

  const chess = applyUciMoves(state.moveUcis)
  const turnColor = chess.turn() === 'w' ? 'white' : 'black'
  if (turnColor !== color) throw new Error('INVALID_ACTION')

  const uci = String(payload.uci ?? '').trim()
  if (!uci || uci.length < 4) throw new Error('INVALID_ACTION')
  const from = uci.slice(0, 2)
  const to = uci.slice(2, 4)
  const promotion = uci.length > 4 ? uci.slice(4) : undefined
  const move = chess.move({ from, to, promotion: promotion as 'q' | 'r' | 'b' | 'n' | undefined })
  if (!move) throw new Error('INVALID_ACTION')

  const moveUcis = [...state.moveUcis, uci]
  const winner = resolveChessWinner(chess)
  return {
    ...normalizedRoom,
    status: winner ? 'finished' : 'playing',
    state: {
      ...state,
      moveUcis,
      whiteClockMs: color === 'white' ? state.whiteClockMs + state.increment * 1000 : state.whiteClockMs,
      blackClockMs: color === 'black' ? state.blackClockMs + state.increment * 1000 : state.blackClockMs,
      winner,
      lastTickAt: nowIso(),
    },
  }
}

export function roomRoleForUser(room: GameRoom, userId: string) {
  if (room.gameKey === 'tic-tac-toe') return room.hostUserId === userId ? 'X' : 'O'
  if (room.gameKey === 'memory') return room.hostUserId === userId ? 'A' : 'B'
  return room.hostUserId === userId ? 'white' : 'black'
}
