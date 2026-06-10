import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  Bomb,
  Bot,
  BrainCircuit,
  Gamepad2,
  Grid2X2,
  MoonStar,
  Pause,
  Play,
  Rabbit,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { Game2048Card, MemoryMatchCard, MinesweeperCard } from './games/ArcadeCards'
import { StockfishChessCard } from './games/StockfishChessCard'
import { formatHeartbeatTime, useOnlineGame } from './games/useOnlineGame'
import {
  GameCover,
  GameHeader,
  LeaderboardCard,
  ModeButton,
  StatPill,
  type GameHubActions,
  useGameHub,
} from './games/shared'

type CellValue = 'X' | 'O' | null
type TicTacToeMode = 'pvp' | 'ai' | 'online'
type TicTacToeDifficulty = 'easy' | 'medium' | 'hard'
type TicTacToePlayer = 'X' | 'O'
type TicTacToePositions = Record<TicTacToePlayer, number[]>
type DinoObstacleType = {
  kind: 'cactus' | 'rock' | 'bat'
  width: number
  height: number
  bottom: number
  className: string
  label: string
}

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const

const DINO_GROUND_OFFSET = 22
const DINO_SIZE = 38
const DINO_LEFT = 44
const DINO_BASE_SPEED = 6.8
const DINO_MAX_SPEED = 11.5
const DINO_OBSTACLES: DinoObstacleType[] = [
  { kind: 'cactus', width: 18, height: 44, bottom: DINO_GROUND_OFFSET, className: 'bg-emerald-600 dark:bg-emerald-500', label: '仙人掌' },
  { kind: 'rock', width: 28, height: 28, bottom: DINO_GROUND_OFFSET, className: 'bg-zinc-500 dark:bg-zinc-300', label: '岩块' },
  { kind: 'bat', width: 30, height: 18, bottom: DINO_GROUND_OFFSET + 56, className: 'bg-violet-500 dark:bg-violet-400', label: '飞鸟' },
]

function getWinner(board: CellValue[]) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a]
  }
  return null
}

function applyTicTacToeMove(board: CellValue[], positions: TicTacToePositions, player: TicTacToePlayer, index: number) {
  if (board[index] !== null) return null

  const nextBoard = [...board]
  const nextPositions: TicTacToePositions = {
    X: [...positions.X],
    O: [...positions.O],
  }

  nextBoard[index] = player
  nextPositions[player].push(index)

  let removed: number | null = null
  if (nextPositions[player].length > 3) {
    removed = nextPositions[player].shift() ?? null
    if (removed !== null) {
      nextBoard[removed] = null
    }
  }

  return { board: nextBoard, positions: nextPositions, removed }
}

function evaluateTicTacToeBoard(board: CellValue[], aiPlayer: TicTacToePlayer, humanPlayer: TicTacToePlayer) {
  const winner = getWinner(board)
  if (winner === aiPlayer) return 100
  if (winner === humanPlayer) return -100

  let score = 0

  for (const [a, b, c] of WIN_LINES) {
    const line = [board[a], board[b], board[c]]
    const aiCount = line.filter(cell => cell === aiPlayer).length
    const humanCount = line.filter(cell => cell === humanPlayer).length

    if (aiCount > 0 && humanCount === 0) {
      score += aiCount === 2 ? 14 : 4
    }

    if (humanCount > 0 && aiCount === 0) {
      score -= humanCount === 2 ? 14 : 4
    }
  }

  if (board[4] === aiPlayer) score += 3
  if (board[4] === humanPlayer) score -= 3

  return score
}

function getRandomMove(board: CellValue[]) {
  const moves = board.flatMap((cell, index) => (cell ? [] : [index]))
  return moves.length > 0 ? moves[Math.floor(Math.random() * moves.length)] : undefined
}

function findWinningMove(board: CellValue[], positions: TicTacToePositions, player: TicTacToePlayer) {
  const availableMoves = board.flatMap((cell, index) => (cell ? [] : [index]))
  for (const move of availableMoves) {
    const nextState = applyTicTacToeMove(board, positions, player, move)
    if (nextState && getWinner(nextState.board) === player) return move
  }
  return undefined
}

function getBestAIMove(
  board: CellValue[],
  positions: TicTacToePositions,
  aiPlayer: TicTacToePlayer = 'O',
  humanPlayer: TicTacToePlayer = 'X',
) {
  const winner = getWinner(board)
  if (winner === aiPlayer) return { score: 10 }
  if (winner === humanPlayer) return { score: -10 }

  const availableMoves = board.flatMap((cell, index) => (cell ? [] : [index]))
  if (availableMoves.length === 0) return { score: evaluateTicTacToeBoard(board, aiPlayer, humanPlayer) }

  let bestMove = availableMoves[0]
  let bestScore = -Infinity

  for (const move of availableMoves) {
    const nextState = applyTicTacToeMove(board, positions, aiPlayer, move)
    if (!nextState) continue
    const score = minimax(nextState.board, nextState.positions, false, aiPlayer, humanPlayer, 1, 6)
    if (score > bestScore) {
      bestScore = score
      bestMove = move
    }
  }

  return { move: bestMove, score: bestScore }
}

function minimax(
  board: CellValue[],
  positions: TicTacToePositions,
  isMaximizing: boolean,
  aiPlayer: TicTacToePlayer,
  humanPlayer: TicTacToePlayer,
  depth: number,
  maxDepth: number,
) {
  const winner = getWinner(board)
  if (winner === aiPlayer) return 100 - depth
  if (winner === humanPlayer) return depth - 100
  if (depth >= maxDepth) return evaluateTicTacToeBoard(board, aiPlayer, humanPlayer)

  const availableMoves = board.flatMap((cell, index) => (cell ? [] : [index]))
  if (availableMoves.length === 0) return evaluateTicTacToeBoard(board, aiPlayer, humanPlayer)

  if (isMaximizing) {
    let bestScore = -Infinity
    for (const move of availableMoves) {
      const nextState = applyTicTacToeMove(board, positions, aiPlayer, move)
      if (!nextState) continue
      bestScore = Math.max(bestScore, minimax(nextState.board, nextState.positions, false, aiPlayer, humanPlayer, depth + 1, maxDepth))
    }
    return bestScore
  }

  let bestScore = Infinity
  for (const move of availableMoves) {
    const nextState = applyTicTacToeMove(board, positions, humanPlayer, move)
    if (!nextState) continue
    bestScore = Math.min(bestScore, minimax(nextState.board, nextState.positions, true, aiPlayer, humanPlayer, depth + 1, maxDepth))
  }
  return bestScore
}

function getTicTacToeMove(board: CellValue[], positions: TicTacToePositions, difficulty: TicTacToeDifficulty) {
  if (difficulty === 'easy') return getRandomMove(board)
  const winningMove = findWinningMove(board, positions, 'O')
  if (winningMove !== undefined) return winningMove
  const blockMove = findWinningMove(board, positions, 'X')
  if (blockMove !== undefined) return blockMove
  if (difficulty === 'medium') {
    if (board[4] === null) return 4
    return [0, 2, 6, 8, 1, 3, 5, 7].find(index => board[index] === null)
  }
  return getBestAIMove(board, positions).move
}

function randomObstacleType() {
  return DINO_OBSTACLES[Math.floor(Math.random() * DINO_OBSTACLES.length)]
}

export default function Games() {
  const { leaderboard } = useGameHub()
  const [platformLeaderboard, setPlatformLeaderboard] = useState<Array<{ rank: number; username: string; score: number }>>([])

  const covers = [
    { to: '/games/tic-tac-toe', title: '井字棋', desc: '本地双人 / 人机 / 在线邀请 / 随机匹配', badge: '脑力对决', tone: 'rose' as const },
    { to: '/games/dino-jump', title: '小恐龙 Jump', desc: '二段跳 / 夜间模式 / 多种障碍', badge: '反应挑战', tone: 'emerald' as const },
    { to: '/games/2048', title: '2048', desc: '数字合并冲刺更高方块', badge: '数字策略', tone: 'amber' as const },
    { to: '/games/minesweeper', title: '扫雷', desc: '支持标旗与计时', badge: '经典益智', tone: 'sky' as const },
    { to: '/games/memory', title: '神经衰弱', desc: '普通版 / 双重版 / 在线邀请 / 随机匹配', badge: '记忆翻牌', tone: 'lime' as const },
    { to: '/games/chess', title: '国际象棋', desc: '本地 Stockfish / 在线双人邀请 / 随机匹配', badge: '本地引擎', tone: 'violet' as const },
  ]

  useEffect(() => {
    void apiFetch<Array<{ rank: number; username: string; score: number }>>('/api/v1/games/memory-double-hard/leaderboard')
      .then(setPlatformLeaderboard)
      .catch(() => setPlatformLeaderboard([]))
  }, [])

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-zinc-200/70 bg-white/80 p-6 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950">
            <Gamepad2 className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="font-['Fraunces'] text-3xl font-semibold tracking-tight">小游戏</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">这里保留各个游戏入口、个人数据榜单与全平台数据榜单，进入独立页面后可进行本地或在线对战。</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {covers.map(cover => (
            <GameCover key={cover.to} {...cover} />
          ))}
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-5 dark:border-zinc-800/70 dark:bg-zinc-950/40">
            <div className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <Trophy className="h-5 w-5" />
              个人榜单
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <LeaderboardCard title="井字棋胜场" value={`${leaderboard.ticTacToeWins} 场`} icon={<BrainCircuit className="h-4 w-4" />} />
              <LeaderboardCard title="恐龙最高分" value={String(leaderboard.dinoBest)} icon={<Rabbit className="h-4 w-4" />} />
              <LeaderboardCard title="2048 最高块" value={leaderboard.tile2048Best ? String(leaderboard.tile2048Best) : '暂无'} icon={<Grid2X2 className="h-4 w-4" />} />
              <LeaderboardCard title="扫雷最快" value={leaderboard.minesweeperBestSeconds == null ? '暂无' : `${leaderboard.minesweeperBestSeconds}s`} icon={<Bomb className="h-4 w-4" />} />
              <LeaderboardCard title="神经衰弱胜局" value={`${leaderboard.memoryWins} 场`} icon={<Zap className="h-4 w-4" />} />
              <LeaderboardCard title="国际象棋胜场" value={`${leaderboard.chessWins} 场`} icon={<Shield className="h-4 w-4" />} />
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-5 dark:border-zinc-800/70 dark:bg-zinc-950/40">
            <div className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <Swords className="h-5 w-5" />
              全平台榜单
            </div>
            <div className="space-y-3">
              {platformLeaderboard.length > 0 ? platformLeaderboard.slice(0, 8).map(item => (
                <div key={`${item.rank}-${item.username}`} className="rounded-xl border border-zinc-200/70 bg-white/80 p-3 dark:border-zinc-800/70 dark:bg-zinc-950/50">
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-medium">#{item.rank} {item.username}</div>
                    <div className="text-sm font-semibold text-amber-600 dark:text-amber-300">+{item.score}</div>
                  </div>
                  <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">双重神经衰弱 · 困难模式净胜分榜</div>
                </div>
              )) : (
                <div className="rounded-xl border border-dashed border-zinc-300/70 p-4 text-sm text-zinc-500 dark:border-zinc-700/70 dark:text-zinc-400">
                  暂无全平台成绩，去双重神经衰弱困难模式争取第一名吧。
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export function TicTacToeCard({ hub }: { hub: GameHubActions }) {
  const [mode, setMode] = useState<TicTacToeMode>('pvp')
  const [difficulty, setDifficulty] = useState<TicTacToeDifficulty>('medium')
  const [board, setBoard] = useState<CellValue[]>(() => Array<CellValue>(9).fill(null))
  const [currentPlayer, setCurrentPlayer] = useState<TicTacToePlayer>('X')
  const [positions, setPositions] = useState<TicTacToePositions>({ X: [], O: [] })
  const [aiThinking, setAiThinking] = useState(false)
  const lastRecordedRef = useRef<string | null>(null)
  const onlineRecordedRef = useRef<string | null>(null)
  const online = useOnlineGame('tic-tac-toe', mode === 'online')

  const winner = useMemo(() => getWinner(board), [board])
  const waitingAI = mode === 'ai' && currentPlayer === 'O' && !winner
  const oldestX = positions.X.length === 3 ? positions.X[0] : null
  const oldestO = positions.O.length === 3 ? positions.O[0] : null

  const statusText = winner
    ? `胜者：${winner}`
    : aiThinking
      ? 'AI 思考中…'
      : mode === 'ai'
        ? currentPlayer === 'X'
          ? '你的回合：X'
          : '电脑回合：O'
        : `当前回合：${currentPlayer}`

  const reset = () => {
    setBoard(Array<CellValue>(9).fill(null))
    setCurrentPlayer('X')
    setPositions({ X: [], O: [] })
    setAiThinking(false)
    lastRecordedRef.current = null
  }

  useEffect(() => {
    if (!waitingAI) return

    setAiThinking(true)
    const timer = window.setTimeout(() => {
      const move = getTicTacToeMove(board, positions, difficulty)
      if (move !== undefined) {
        const nextState = applyTicTacToeMove(board, positions, 'O', move)
        if (nextState) {
          setBoard(nextState.board)
          setPositions(nextState.positions)
          setCurrentPlayer('X')
        }
      }
      setAiThinking(false)
    }, difficulty === 'hard' ? 420 : 240)

    return () => window.clearTimeout(timer)
  }, [board, difficulty, positions, waitingAI])

  useEffect(() => {
    if (!winner) return
    const resultKey = `${board.join('')}-${winner}-${mode}-${difficulty}`
    if (lastRecordedRef.current === resultKey) return
    lastRecordedRef.current = resultKey

    if (mode === 'ai') {
      const outcome = winner === 'X' ? '你战胜了 AI' : 'AI 获胜'
      hub.addRecord({
        gameKey: 'tic-tac-toe',
        title: '井字棋',
        outcome,
        detail: `模式：人机 · 难度：${difficulty} · 三子轮换规则`,
      })
      if (winner === 'X') {
        hub.updateLeaderboard(prev => ({ ...prev, ticTacToeWins: prev.ticTacToeWins + 1 }))
      }
    } else {
      hub.addRecord({
        gameKey: 'tic-tac-toe',
        title: '井字棋',
        outcome: `${winner} 获胜`,
        detail: '模式：双人对战 · 三子轮换规则',
      })
    }
  }, [board, difficulty, hub, mode, winner])

  useEffect(() => {
    const room = online.activeRoom
    const roomWinner = room?.state?.winner as 'X' | 'O' | null | undefined
    if (mode !== 'online' || !room || room.status !== 'finished' || !online.user || !roomWinner) return
    const recordKey = `${room.id}-${room.updatedAt}-${roomWinner}`
    if (onlineRecordedRef.current === recordKey) return
    onlineRecordedRef.current = recordKey

    const myMark = room.role as 'X' | 'O'
    const won = myMark === roomWinner
    hub.addRecord({
      gameKey: 'tic-tac-toe',
      title: '井字棋',
      outcome: won ? '你在在线对战中获胜' : '你在在线对战中失利',
      detail: `模式：在线对战 · 对手：${room.players.host.id === online.user.id ? room.players.guest?.username ?? '等待加入' : room.players.host.username}`,
    })
    if (won) {
      hub.updateLeaderboard(prev => ({ ...prev, ticTacToeWins: prev.ticTacToeWins + 1 }))
    }
  }, [hub, mode, online.activeRoom, online.user])

  return (
    <section
      id="tic-tac-toe"
      className="scroll-mt-24 rounded-3xl border border-zinc-200/70 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40"
    >
      <GameHeader title="井字棋" badge="支持难度选择" desc="每方棋盘上最多保留三子，落下第 4 子时最早的一子会自动消失。" tone="rose" />

      <div className="mt-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">模式与难度</h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">可随时切换双人或人机，对局采用“三子轮换”规则。</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ModeButton
            active={mode === 'pvp'}
            onClick={() => {
              setMode('pvp')
              reset()
            }}
            icon={<Users className="h-4 w-4" />}
            label="双人"
          />
          <ModeButton
            active={mode === 'ai'}
            onClick={() => {
              setMode('ai')
              reset()
            }}
            icon={<Bot className="h-4 w-4" />}
            label="人机"
          />
          <ModeButton
            active={mode === 'online'}
            onClick={() => {
              setMode('online')
              reset()
            }}
            icon={<Users className="h-4 w-4" />}
            label="在线"
          />
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            <RotateCcw className="h-4 w-4" />
            重新开始
          </button>
        </div>
      </div>

      {mode === 'ai' ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {([
            ['easy', '简单'],
            ['medium', '普通'],
            ['hard', '困难'],
          ] as Array<[TicTacToeDifficulty, string]>).map(([value, label]) => (
            <ModeButton
              key={value}
              active={difficulty === value}
              onClick={() => {
                setDifficulty(value)
                reset()
              }}
              label={label}
              icon={<BrainCircuit className="h-4 w-4" />}
            />
          ))}
        </div>
      ) : null}

      {mode === 'online' ? (
        <div className="mt-5 grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
          <div className="space-y-4 rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
            {!online.user ? (
              <div className="rounded-xl border border-amber-200/70 bg-amber-50/80 p-4 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
                请先登录，再发起邀请或随机匹配在线玩家。
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">在线大厅</div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">邀请当前在线玩家，或直接进入随机匹配。</div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!online.user || Boolean(online.activeRoom)}
                  onClick={() => void (online.queueing ? online.cancelRandomMatch() : online.startRandomMatch({}))}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-900 px-3 text-sm text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Swords className="h-4 w-4" />
                  {online.queueing ? '取消匹配' : '随机匹配'}
                </button>
              </div>
            </div>

            {online.error ? (
              <div className="rounded-xl border border-rose-200/70 bg-rose-50/80 p-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
                {online.error}
              </div>
            ) : null}

            {online.incomingInvites.length > 0 ? (
              <div className="space-y-2">
                <div className="text-sm font-medium">收到的邀请</div>
                {online.incomingInvites.map(invite => (
                  <div key={invite.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/70 bg-white/80 p-3 dark:border-zinc-800/70 dark:bg-zinc-950/50">
                    <div>
                      <div className="font-medium">{invite.fromUsername}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">邀请你进行一局井字棋在线对战</div>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => void online.acceptInvite(invite.id)} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs text-white dark:bg-zinc-50 dark:text-zinc-950">接受</button>
                      <button type="button" onClick={() => void online.rejectInvite(invite.id)} className="rounded-lg border border-zinc-200/70 px-3 py-1.5 text-xs dark:border-zinc-800/70">拒绝</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="space-y-2">
              <div className="text-sm font-medium">在线玩家</div>
              {online.loading && online.onlineUsers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300/70 p-3 text-sm text-zinc-500 dark:border-zinc-700/70 dark:text-zinc-400">
                  正在加载在线玩家...
                </div>
              ) : online.onlineUsers.length > 0 ? (
                online.onlineUsers.map(player => (
                  <div key={player.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/70 bg-white/80 p-3 dark:border-zinc-800/70 dark:bg-zinc-950/50">
                    <div>
                      <div className="font-medium">{player.username}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {player.busy ? '对战中' : '可邀请'} · {formatHeartbeatTime(player.lastHeartbeatAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!online.user || player.busy || Boolean(online.activeRoom)}
                      onClick={() => void online.sendInvite(player.id, {})}
                      className="rounded-lg border border-zinc-200/70 px-3 py-1.5 text-xs transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800/70 dark:hover:bg-zinc-900"
                    >
                      邀请
                    </button>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-zinc-300/70 p-3 text-sm text-zinc-500 dark:border-zinc-700/70 dark:text-zinc-400">
                  当前暂无其他在线玩家。
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
            {online.activeRoom ? (
              (() => {
                const room = online.activeRoom
                const roomBoard = (room.state.board ?? []) as CellValue[]
                const roomPositions = (room.state.positions ?? { X: [], O: [] }) as TicTacToePositions
                const roomCurrentPlayer = String(room.state.currentPlayer ?? 'X') as TicTacToePlayer
                const roomWinner = (room.state.winner ?? null) as TicTacToePlayer | null
                const myMark = room.role as TicTacToePlayer
                const canMove = room.status === 'playing' && roomCurrentPlayer === myMark
                const oldestXOnline = roomPositions.X.length === 3 ? roomPositions.X[0] : null
                const oldestOOnline = roomPositions.O.length === 3 ? roomPositions.O[0] : null
                return (
                  <div>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-lg font-semibold">在线对战房间</div>
                        <div className="text-sm text-zinc-500 dark:text-zinc-400">
                          你执 {myMark} · 对手 {room.players.host.id === online.user?.id ? room.players.guest?.username ?? '等待加入' : room.players.host.username}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => void online.roomAction(room.id, 'restart')} className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/40">
                          <RotateCcw className="h-4 w-4" />
                          再来一局
                        </button>
                        <button type="button" onClick={() => void online.leaveRoom(room.id)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/40">
                          离开房间
                        </button>
                      </div>
                    </div>
                    <div className="mb-4 text-sm font-medium text-zinc-700 dark:text-zinc-200">
                      {roomWinner ? `胜者：${roomWinner}` : canMove ? `轮到你落子：${myMark}` : `等待对手：${roomCurrentPlayer}`}
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {roomBoard.map((cell, idx) => {
                        const willExpire = idx === oldestXOnline || idx === oldestOOnline
                        const isCurrentPlayerOldest = (roomCurrentPlayer === 'X' && idx === oldestXOnline) || (roomCurrentPlayer === 'O' && idx === oldestOOnline)
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={Boolean(cell) || room.status !== 'playing' || !canMove}
                            onClick={() => void online.roomAction(room.id, 'move', { index: idx })}
                            className={[
                              'aspect-square rounded-2xl border text-4xl font-semibold transition hover:scale-[1.02] hover:bg-zinc-50 disabled:cursor-not-allowed disabled:hover:scale-100',
                              'dark:hover:bg-zinc-900',
                              willExpire
                                ? 'border-amber-300/80 bg-amber-50/80 text-zinc-900 opacity-65 dark:border-amber-700/70 dark:bg-amber-950/20 dark:text-zinc-100'
                                : 'border-zinc-200/70 bg-white text-zinc-900 dark:border-zinc-800/70 dark:bg-zinc-950/60 dark:text-zinc-100',
                              isCurrentPlayerOldest
                                ? 'ring-2 ring-amber-300/70 ring-offset-2 ring-offset-white dark:ring-amber-500/60 dark:ring-offset-zinc-900'
                                : '',
                            ].join(' ')}
                          >
                            {cell}
                          </button>
                        )
                      })}
                    </div>
                    <div className="mt-4 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
                      在线模式同样使用“三子轮换”规则，每方第四次落子时，最早的一颗会消失。
                    </div>
                  </div>
                )
              })()
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-300/70 p-4 text-sm text-zinc-500 dark:border-zinc-700/70 dark:text-zinc-400">
                还没有进入在线房间。你可以邀请当前在线玩家，或直接使用随机匹配。
              </div>
            )}
          </div>
        </div>
      ) : (
      <div className="mt-5 rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
        <div className="mb-4 flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200">{statusText}</span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {mode === 'ai' ? `你：X / AI：O / ${difficulty}` : 'X 先手'}
            {' · '}
            X {positions.X.length}/3 · O {positions.O.length}/3
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {board.map((cell, idx) => (
            (() => {
              const willExpire = idx === oldestX || idx === oldestO
              const isCurrentPlayerOldest = (currentPlayer === 'X' && idx === oldestX) || (currentPlayer === 'O' && idx === oldestO)
              return (
            <button
              key={idx}
              type="button"
              disabled={Boolean(cell) || Boolean(winner) || aiThinking || waitingAI}
              onClick={() => {
                if (cell || winner || aiThinking || waitingAI) return
                const nextState = applyTicTacToeMove(board, positions, currentPlayer, idx)
                if (!nextState) return
                setBoard(nextState.board)
                setPositions(nextState.positions)
                setCurrentPlayer(prev => (prev === 'X' ? 'O' : 'X'))
              }}
              className={[
                'aspect-square rounded-2xl border text-4xl font-semibold transition hover:scale-[1.02] hover:bg-zinc-50 disabled:cursor-not-allowed disabled:hover:scale-100',
                'dark:hover:bg-zinc-900',
                willExpire
                  ? 'border-amber-300/80 bg-amber-50/80 text-zinc-900 opacity-65 dark:border-amber-700/70 dark:bg-amber-950/20 dark:text-zinc-100'
                  : 'border-zinc-200/70 bg-white text-zinc-900 dark:border-zinc-800/70 dark:bg-zinc-950/60 dark:text-zinc-100',
                isCurrentPlayerOldest
                  ? 'ring-2 ring-amber-300/70 ring-offset-2 ring-offset-white dark:ring-amber-500/60 dark:ring-offset-zinc-900'
                  : '',
              ].join(' ')}
              title={willExpire ? `${cell} 的这颗棋子是当前最早落下的，下一次该方再落子时会消失` : undefined}
            >
              {cell}
            </button>
              )
            })()
          ))}
        </div>

        <div className="mt-4 text-xs leading-6 text-zinc-500 dark:text-zinc-400">
          操作方式：点击空格落子。每方最多保留三颗棋子，落下第 4 颗后，本方最早落下的那颗会自动消失。
        </div>

        {(oldestX !== null || oldestO !== null) ? (
          <div className="mt-2 text-xs leading-6 text-amber-700 dark:text-amber-300">
            淡化的棋子表示“最早将被挤掉”的棋子；带描边的那颗表示当前回合一方下一次落子时会先消失。
          </div>
        ) : null}
      </div>
      )}
    </section>
  )
}

export function DinoJumpCard({ hub }: { hub: GameHubActions }) {
  const arenaRef = useRef<HTMLDivElement | null>(null)
  const frameRef = useRef<number | null>(null)
  const lastTimeRef = useRef<number | null>(null)
  const velocityRef = useRef(0)
  const jumpCountRef = useRef(0)
  const arenaWidthRef = useRef(620)
  const scoreAccumulatorRef = useRef(0)
  const dinoYRef = useRef(0)
  const obstacleXRef = useRef(520)
  const obstacleRef = useRef<DinoObstacleType>(randomObstacleType())
  const speedRef = useRef(DINO_BASE_SPEED)
  const audioContextRef = useRef<AudioContext | null>(null)
  const soundEnabledRef = useRef(true)
  const recordedRef = useRef(false)

  const [arenaWidth, setArenaWidth] = useState(620)
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [gameOver, setGameOver] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [score, setScore] = useState(0)
  const [dinoY, setDinoY] = useState(0)
  const [obstacleX, setObstacleX] = useState(520)
  const [obstacle, setObstacle] = useState<DinoObstacleType>(randomObstacleType())
  const [speed, setSpeed] = useState(DINO_BASE_SPEED)

  useEffect(() => {
    soundEnabledRef.current = soundEnabled
  }, [soundEnabled])

  useEffect(() => {
    const measure = () => {
      const width = Math.max(320, Math.round(arenaRef.current?.clientWidth || 620))
      arenaWidthRef.current = width
      setArenaWidth(width)
    }

    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  const ensureAudioContext = async () => {
    const AudioCtor = window.AudioContext
    if (!AudioCtor) return null

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioCtor()
    }

    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume()
    }

    return audioContextRef.current
  }

  const playTone = (frequency: number, duration: number, type: OscillatorType, volume = 0.035) => {
    if (!soundEnabledRef.current) return

    void ensureAudioContext().then(ctx => {
      if (!ctx) return
      const oscillator = ctx.createOscillator()
      const gainNode = ctx.createGain()
      oscillator.type = type
      oscillator.frequency.setValueAtTime(frequency, ctx.currentTime)
      gainNode.gain.setValueAtTime(volume, ctx.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration)
      oscillator.connect(gainNode)
      gainNode.connect(ctx.destination)
      oscillator.start()
      oscillator.stop(ctx.currentTime + duration)
    })
  }

  const playJumpSound = () => playTone(520, 0.08, 'square', 0.03)
  const playScoreSound = () => playTone(820, 0.06, 'triangle', 0.024)
  const playHitSound = () => playTone(160, 0.18, 'sawtooth', 0.05)

  const reset = (autoRun = false) => {
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
    recordedRef.current = false
    lastTimeRef.current = null
    velocityRef.current = 0
    jumpCountRef.current = 0
    scoreAccumulatorRef.current = 0
    dinoYRef.current = 0
    obstacleXRef.current = arenaWidthRef.current + 48
    obstacleRef.current = randomObstacleType()
    speedRef.current = DINO_BASE_SPEED
    setScore(0)
    setDinoY(0)
    setObstacle(obstacleRef.current)
    setObstacleX(obstacleXRef.current)
    setSpeed(DINO_BASE_SPEED)
    setPaused(false)
    setGameOver(false)
    setRunning(autoRun)
  }

  const jump = () => {
    if (gameOver) {
      reset(true)
      return
    }
    if (!running) {
      reset(true)
      return
    }
    if (paused) {
      setPaused(false)
      return
    }
    if (jumpCountRef.current < 2) {
      velocityRef.current = jumpCountRef.current === 0 ? 12.8 : 11.4
      jumpCountRef.current += 1
      playJumpSound()
    }
  }

  const togglePause = () => {
    if (!running || gameOver) return
    setPaused(prev => !prev)
  }

  useEffect(() => {
    reset(false)
  }, [arenaWidth])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' || event.code === 'ArrowUp') {
        event.preventDefault()
        jump()
      }
      if (event.code === 'KeyP') {
        event.preventDefault()
        togglePause()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  useEffect(() => {
    if (!running || paused) return

    const tick = (time: number) => {
      const previous = lastTimeRef.current ?? time
      const delta = Math.min(2.5, (time - previous) / 16.67)
      lastTimeRef.current = time

      velocityRef.current -= 0.78 * delta
      const nextDinoY = Math.max(0, dinoYRef.current + velocityRef.current * delta)
      if (nextDinoY === 0 && velocityRef.current < 0) {
        velocityRef.current = 0
        jumpCountRef.current = 0
      }
      dinoYRef.current = nextDinoY
      setDinoY(nextDinoY)

      let nextObstacleX = obstacleXRef.current - speedRef.current * delta
      let nextObstacle = obstacleRef.current

      if (nextObstacleX + nextObstacle.width < 0) {
        nextObstacleX = arenaWidthRef.current + 80 + Math.floor(Math.random() * 120)
        nextObstacle = randomObstacleType()
        obstacleRef.current = nextObstacle
        setObstacle(nextObstacle)

        const nextScore = scoreAccumulatorRef.current + 1
        scoreAccumulatorRef.current = nextScore
        setScore(nextScore)

        const nextSpeed = Math.min(speedRef.current + 0.18, DINO_MAX_SPEED)
        speedRef.current = nextSpeed
        setSpeed(nextSpeed)
        playScoreSound()
      }

      obstacleXRef.current = nextObstacleX
      setObstacleX(nextObstacleX)

      const dinoRect = {
        left: DINO_LEFT,
        right: DINO_LEFT + DINO_SIZE,
        bottom: DINO_GROUND_OFFSET + nextDinoY,
        top: DINO_GROUND_OFFSET + nextDinoY + DINO_SIZE,
      }
      const obstacleRect = {
        left: nextObstacleX,
        right: nextObstacleX + nextObstacle.width,
        bottom: nextObstacle.bottom,
        top: nextObstacle.bottom + nextObstacle.height,
      }

      const hit =
        dinoRect.left < obstacleRect.right &&
        dinoRect.right > obstacleRect.left &&
        dinoRect.bottom < obstacleRect.top &&
        dinoRect.top > obstacleRect.bottom

      if (hit) {
        if (frameRef.current) {
          cancelAnimationFrame(frameRef.current)
          frameRef.current = null
        }
        setRunning(false)
        setPaused(false)
        setGameOver(true)
        playHitSound()
        return
      }

      frameRef.current = requestAnimationFrame(tick)
    }

    frameRef.current = requestAnimationFrame(tick)
    return () => {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
      lastTimeRef.current = null
    }
  }, [paused, running])

  useEffect(() => {
    if (!gameOver || recordedRef.current) return
    recordedRef.current = true
    hub.addRecord({
      gameKey: 'dino-jump',
      title: '小恐龙 Jump',
      outcome: `得分 ${score}`,
      detail: `最高速度 ${speed.toFixed(1)} · 障碍类型已启用`,
    })
    hub.updateLeaderboard(prev => ({ ...prev, dinoBest: Math.max(prev.dinoBest, score) }))
  }, [gameOver, hub, score, speed])

  const nightMode = Math.floor(score / 5) % 2 === 1

  return (
    <section
      id="dino-jump"
      className="scroll-mt-24 rounded-3xl border border-zinc-200/70 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40"
    >
      <GameHeader title="小恐龙 Jump" badge="二段跳 / 夜间模式 / 障碍物类型" desc="现在加入二段跳、昼夜切换，以及地面与空中多种障碍。" tone="emerald" />

      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">小恐龙 Jump</h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">飞鸟可以低空穿过，岩块与仙人掌需要避开，二段跳已经开启。</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatPill icon={<Zap className="h-3.5 w-3.5" />} label={`得分 ${score}`} />
          <StatPill icon={<MoonStar className="h-3.5 w-3.5" />} label={nightMode ? '夜间模式' : '白天模式'} />
          <button
            type="button"
            onClick={() => setSoundEnabled(prev => !prev)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {soundEnabled ? '音效开' : '音效关'}
          </button>
          <button
            type="button"
            disabled={!running || gameOver}
            onClick={togglePause}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            {paused ? '继续' : '暂停'}
          </button>
          <button
            type="button"
            onClick={() => reset(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            <RotateCcw className="h-4 w-4" />
            {gameOver || running ? '重新开始' : '开始游戏'}
          </button>
        </div>
      </div>

      <div className="mt-5 rounded-3xl border border-zinc-200/70 bg-[linear-gradient(180deg,rgba(255,255,255,0.9),rgba(244,244,245,0.95))] p-4 dark:border-zinc-800/70 dark:bg-[linear-gradient(180deg,rgba(24,24,27,0.9),rgba(9,9,11,0.98))]">
        <div
          ref={arenaRef}
          role="button"
          tabIndex={0}
          onClick={jump}
          onKeyDown={event => {
            if (event.key === 'Enter') jump()
          }}
          className="relative h-[280px] overflow-hidden rounded-2xl border border-zinc-200/70 bg-[linear-gradient(180deg,rgba(250,250,250,0.98),rgba(241,245,249,0.92))] outline-none dark:border-zinc-800/70 dark:bg-[linear-gradient(180deg,rgba(39,39,42,0.95),rgba(9,9,11,0.98))]"
        >
          <div className="absolute inset-x-0 top-6 flex justify-between px-5 text-xs text-zinc-400 dark:text-zinc-500">
            <span>{paused ? '已暂停' : running ? '奔跑中' : gameOver ? '撞上了障碍' : '点击开始'}</span>
            <span>{obstacle.label}</span>
          </div>

          <div className="absolute inset-x-0 bottom-[22px] h-px border-t border-dashed border-zinc-300/80 dark:border-zinc-700/80" />

          <div
            className="absolute rounded-xl bg-zinc-950 shadow-[0_8px_24px_rgba(24,24,27,0.25)] dark:bg-zinc-100"
            style={{
              left: `${DINO_LEFT}px`,
              bottom: `${DINO_GROUND_OFFSET + dinoY}px`,
              width: `${DINO_SIZE}px`,
              height: `${DINO_SIZE}px`,
            }}
          >
            <div className="absolute -right-1 top-1 h-2 w-2 rounded-full bg-emerald-400 dark:bg-emerald-500" />
          </div>

          <div
            className={`absolute rounded-xl shadow-[0_8px_24px_rgba(24,24,27,0.25)] ${obstacle.className}`}
            style={{
              left: `${obstacleX}px`,
              bottom: `${obstacle.bottom}px`,
              width: `${obstacle.width}px`,
              height: `${obstacle.height}px`,
              borderTopLeftRadius: obstacle.kind === 'rock' ? '999px' : '12px',
              borderTopRightRadius: obstacle.kind === 'rock' ? '999px' : '12px',
            }}
          />

          {!running && !gameOver ? (
            <div className="absolute inset-0 flex items-center justify-center px-6 text-center">
              <div className="space-y-2">
                <div className="text-xl font-semibold">准备起跳</div>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  点击场地、按空格或上方向键即可开始。二段跳已经开启。
                </p>
              </div>
            </div>
          ) : null}

          {paused ? (
            <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/10 px-6 text-center backdrop-blur-[1px] dark:bg-zinc-950/35">
              <div className="space-y-2 rounded-2xl border border-zinc-200/70 bg-white/85 px-6 py-5 shadow-sm dark:border-zinc-800/70 dark:bg-zinc-950/80">
                <div className="text-xl font-semibold">已暂停</div>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">点击继续或按 `P` 返回游戏。</p>
              </div>
            </div>
          ) : null}

          {gameOver ? (
            <div className="absolute inset-0 flex items-center justify-center bg-zinc-950/10 px-6 text-center backdrop-blur-[1px] dark:bg-zinc-950/40">
              <div className="space-y-2 rounded-2xl border border-zinc-200/70 bg-white/85 px-6 py-5 shadow-sm dark:border-zinc-800/70 dark:bg-zinc-950/80">
                <div className="text-xl font-semibold">游戏结束</div>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  本次得分 {score}，再来一局试试能不能刷新纪录。
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-4 grid gap-2 sm:hidden">
          <button
            type="button"
            onClick={jump}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <ArrowUp className="h-4 w-4" />
            跳跃 / 二段跳
          </button>
          <button
            type="button"
            disabled={!running || gameOver}
            onClick={togglePause}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-4 text-sm text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            {paused ? '继续' : '暂停'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
          <span>当前场地宽度：{arenaWidth}px</span>
          <span>操作：点击场地 / `Space` / `↑` / `P`</span>
        </div>
      </div>
    </section>
  )
}
