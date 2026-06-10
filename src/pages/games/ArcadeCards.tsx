import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowBigDown,
  ArrowBigLeft,
  ArrowBigRight,
  ArrowBigUp,
  Bomb,
  Bot,
  BrainCircuit,
  Grid2X2,
  Play,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'
import { ActionButton, GameHeader, ModeButton, StatPill, type GameHubActions } from './shared'
import { formatHeartbeatTime, useOnlineGame } from './useOnlineGame'

type MoveDirection = 'up' | 'down' | 'left' | 'right'
type MineCell = {
  revealed: boolean
  mine: boolean
  flagged: boolean
  adjacent: number
}
type MemoryMode = 'classic' | 'double'
type MemoryDifficulty = 'easy' | 'medium' | 'hard'
type MemoryTurn = 'player' | 'computer'
type MemoryWinner = MemoryTurn | 'draw' | null
type MemorySuit = 'spade' | 'heart' | 'club' | 'diamond'
type MemoryCard = {
  id: string
  suit: MemorySuit
  rank: number
  pairKey: string
  matched: boolean
}
type MemoryPlatformLeaderboardItem = {
  rank: number
  userId: string
  username: string
  score: number
  updatedAt: string
}

const GAME_2048_SIZE = 4
const MINES_ROWS = 8
const MINES_COLS = 8
const MINES_COUNT = 10
const MEMORY_DOUBLE_HARD_LEADERBOARD_ENDPOINT = '/api/v1/games/memory-double-hard/leaderboard'
const MEMORY_SUITS: Array<{ suit: MemorySuit; symbol: string; label: string }> = [
  { suit: 'spade', symbol: '♠', label: '黑桃' },
  { suit: 'heart', symbol: '♥', label: '红桃' },
  { suit: 'club', symbol: '♣', label: '梅花' },
  { suit: 'diamond', symbol: '♦', label: '方块' },
]

function cloneMatrix(board: number[][]) {
  return board.map(row => [...row])
}

function createEmpty2048Board() {
  return Array.from({ length: GAME_2048_SIZE }, () => Array(GAME_2048_SIZE).fill(0))
}

function addRandomTile(board: number[][]) {
  const next = cloneMatrix(board)
  const emptyCells = next.flatMap((row, y) => row.flatMap((value, x) => (value === 0 ? [[y, x] as const] : [])))
  if (emptyCells.length === 0) return next
  const [y, x] = emptyCells[Math.floor(Math.random() * emptyCells.length)]
  next[y][x] = Math.random() < 0.9 ? 2 : 4
  return next
}

function createInitial2048Board() {
  return addRandomTile(addRandomTile(createEmpty2048Board()))
}

function collapse2048Line(line: number[]) {
  const compact = line.filter(Boolean)
  const next: number[] = []
  let scoreDelta = 0

  for (let index = 0; index < compact.length; index += 1) {
    const current = compact[index]
    if (compact[index + 1] === current) {
      const merged = current * 2
      next.push(merged)
      scoreDelta += merged
      index += 1
    } else {
      next.push(current)
    }
  }

  while (next.length < GAME_2048_SIZE) next.push(0)
  return { line: next, scoreDelta, moved: next.some((value, idx) => value !== line[idx]) }
}

function transposeBoard(board: number[][]) {
  return board[0].map((_, col) => board.map(row => row[col]))
}

function move2048(board: number[][], direction: MoveDirection) {
  const work = direction === 'up' || direction === 'down' ? transposeBoard(board) : cloneMatrix(board)
  const reverse = direction === 'right' || direction === 'down'
  let moved = false
  let scoreDelta = 0

  const rows = work.map(row => {
    const source = reverse ? [...row].reverse() : [...row]
    const result = collapse2048Line(source)
    moved ||= result.moved
    scoreDelta += result.scoreDelta
    return reverse ? result.line.reverse() : result.line
  })

  return {
    board: direction === 'up' || direction === 'down' ? transposeBoard(rows) : rows,
    moved,
    scoreDelta,
  }
}

function has2048Moves(board: number[][]) {
  if (board.some(row => row.includes(0))) return true
  for (let y = 0; y < GAME_2048_SIZE; y += 1) {
    for (let x = 0; x < GAME_2048_SIZE; x += 1) {
      const value = board[y][x]
      if (board[y]?.[x + 1] === value || board[y + 1]?.[x] === value) return true
    }
  }
  return false
}

function getMaxTile(board: number[][]) {
  return Math.max(...board.flat())
}

function createEmptyMineBoard() {
  return Array.from({ length: MINES_ROWS }, () =>
    Array.from({ length: MINES_COLS }, () => ({
      revealed: false,
      mine: false,
      flagged: false,
      adjacent: 0,
    } as MineCell)),
  )
}

function getMineNeighbors(row: number, col: number) {
  const neighbors: Array<[number, number]> = []
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue
      const nextRow = row + dy
      const nextCol = col + dx
      if (nextRow >= 0 && nextRow < MINES_ROWS && nextCol >= 0 && nextCol < MINES_COLS) {
        neighbors.push([nextRow, nextCol])
      }
    }
  }
  return neighbors
}

function createMineBoard(safeRow: number, safeCol: number) {
  const board = createEmptyMineBoard()
  const blocked = new Set([`${safeRow}:${safeCol}`, ...getMineNeighbors(safeRow, safeCol).map(([r, c]) => `${r}:${c}`)])
  const available = Array.from({ length: MINES_ROWS * MINES_COLS }, (_, index) => index).filter(index => {
    const row = Math.floor(index / MINES_COLS)
    const col = index % MINES_COLS
    return !blocked.has(`${row}:${col}`)
  })

  for (let count = 0; count < MINES_COUNT; count += 1) {
    const pick = Math.floor(Math.random() * available.length)
    const index = available.splice(pick, 1)[0]
    const row = Math.floor(index / MINES_COLS)
    const col = index % MINES_COLS
    board[row][col].mine = true
  }

  for (let row = 0; row < MINES_ROWS; row += 1) {
    for (let col = 0; col < MINES_COLS; col += 1) {
      board[row][col].adjacent = getMineNeighbors(row, col).filter(([nr, nc]) => board[nr][nc].mine).length
    }
  }

  return board
}

function revealMineCells(board: MineCell[][], startRow: number, startCol: number) {
  const next = board.map(row => row.map(cell => ({ ...cell })))
  const queue: Array<[number, number]> = [[startRow, startCol]]
  const visited = new Set<string>()

  while (queue.length > 0) {
    const [row, col] = queue.shift()!
    const key = `${row}:${col}`
    if (visited.has(key)) continue
    visited.add(key)

    const cell = next[row][col]
    if (cell.flagged || cell.revealed) continue
    cell.revealed = true

    if (cell.adjacent === 0 && !cell.mine) {
      queue.push(...getMineNeighbors(row, col))
    }
  }

  return next
}

function revealAllMines(board: MineCell[][]) {
  return board.map(row => row.map(cell => ({ ...cell, revealed: cell.revealed || cell.mine })))
}

function isMinesweeperWon(board: MineCell[][]) {
  return board.every(row => row.every(cell => cell.mine || cell.revealed))
}

function shuffle<T>(items: T[]) {
  const next = [...items]
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[next[index], next[swapIndex]] = [next[swapIndex], next[index]]
  }
  return next
}

function createMemoryDeck(mode: MemoryMode) {
  const cards: MemoryCard[] = []

  for (const { suit } of MEMORY_SUITS) {
    for (let rank = 1; rank <= 13; rank += 1) {
      const copies = mode === 'double' ? 2 : 1
      for (let copy = 0; copy < copies; copy += 1) {
        cards.push({
          id: `${mode}-${suit}-${rank}-${copy}`,
          suit,
          rank,
          pairKey: mode === 'classic' ? String(rank) : `${suit}-${rank}`,
          matched: false,
        })
      }
    }
  }

  return shuffle(cards)
}

function getMemoryRankLabel(rank: number) {
  if (rank === 1) return 'A'
  if (rank === 11) return 'J'
  if (rank === 12) return 'Q'
  if (rank === 13) return 'K'
  return String(rank)
}

function getMemoryModeTitle(mode: MemoryMode) {
  return mode === 'classic' ? '神经衰弱' : '双重神经衰弱'
}

function getMemoryMatchLabel(mode: MemoryMode) {
  return mode === 'classic' ? '同点数即可配对' : '花色与点数都相同才算配对'
}

function getMemoryDifficultyLabel(difficulty: MemoryDifficulty) {
  return difficulty === 'easy' ? '简单' : difficulty === 'medium' ? '普通' : '困难'
}

function getMemoryDifficultyLimit(difficulty: MemoryDifficulty) {
  return difficulty === 'easy' ? 6 : difficulty === 'medium' ? 14 : Number.POSITIVE_INFINITY
}

function getMemoryDifficultyDesc(difficulty: MemoryDifficulty) {
  return difficulty === 'easy'
    ? '电脑只能记住最近少量翻开的牌，容易漏掉旧信息。'
    : difficulty === 'medium'
      ? '电脑会保留一部分历史记忆，攻守更平衡。'
      : '电脑几乎不会忘牌，会积极利用所有记住的配对。'
}

function getMemoryFaceTheme(suit: MemorySuit) {
  switch (suit) {
    case 'heart':
      return {
        face: 'border-rose-300/70 bg-[linear-gradient(180deg,#fb7185,#e11d48_92%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_20px_rgba(136,19,55,0.28)]',
        grain:
          'bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.35),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.12),transparent_38%),repeating-linear-gradient(0deg,rgba(255,255,255,0.08)_0,rgba(255,255,255,0.08)_1px,transparent_1px,transparent_6px)]',
      }
    case 'diamond':
      return {
        face: 'border-amber-300/70 bg-[linear-gradient(180deg,#f59e0b,#d97706_92%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_20px_rgba(146,64,14,0.28)]',
        grain:
          'bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.32),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.11),transparent_38%),repeating-linear-gradient(0deg,rgba(255,255,255,0.07)_0,rgba(255,255,255,0.07)_1px,transparent_1px,transparent_6px)]',
      }
    case 'club':
      return {
        face: 'border-emerald-300/70 bg-[linear-gradient(180deg,#34d399,#059669_92%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_20px_rgba(6,95,70,0.28)]',
        grain:
          'bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.3),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.1),transparent_38%),repeating-linear-gradient(0deg,rgba(255,255,255,0.07)_0,rgba(255,255,255,0.07)_1px,transparent_1px,transparent_6px)]',
      }
    default:
      return {
        face: 'border-slate-300/70 bg-[linear-gradient(180deg,#64748b,#334155_92%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_10px_20px_rgba(15,23,42,0.32)]',
        grain:
          'bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.24),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.08),transparent_38%),repeating-linear-gradient(0deg,rgba(255,255,255,0.06)_0,rgba(255,255,255,0.06)_1px,transparent_1px,transparent_6px)]',
      }
  }
}

export function Game2048Card({ hub }: { hub: GameHubActions }) {
  const [board, setBoard] = useState<number[][]>(() => createInitial2048Board())
  const [score, setScore] = useState(0)
  const [bestTile, setBestTile] = useState(() => getMaxTile(createInitial2048Board()))
  const [over, setOver] = useState(false)
  const [won, setWon] = useState(false)
  const areaRef = useRef<HTMLDivElement | null>(null)
  const recordedRef = useRef(false)

  const reset = () => {
    const next = createInitial2048Board()
    setBoard(next)
    setScore(0)
    setBestTile(getMaxTile(next))
    setOver(false)
    setWon(false)
    recordedRef.current = false
  }

  const handleMove = useCallback((direction: MoveDirection) => {
    setBoard(prev => {
      const result = move2048(prev, direction)
      if (!result.moved) return prev
      const nextBoard = addRandomTile(result.board)
      const nextBest = Math.max(bestTile, getMaxTile(nextBoard))
      setBestTile(nextBest)
      setScore(current => current + result.scoreDelta)
      setWon(nextBest >= 2048)
      setOver(!has2048Moves(nextBoard))
      hub.updateLeaderboard(state => ({ ...state, tile2048Best: Math.max(state.tile2048Best, nextBest) }))
      return nextBoard
    })
  }, [bestTile, hub])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!areaRef.current || !areaRef.current.contains(document.activeElement)) return
      const map: Record<string, MoveDirection | undefined> = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right',
      }
      const direction = map[event.key]
      if (!direction) return
      event.preventDefault()
      handleMove(direction)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleMove])

  useEffect(() => {
    if ((!over && !won) || recordedRef.current) return
    recordedRef.current = true
    hub.addRecord({
      gameKey: '2048',
      title: '2048',
      outcome: over ? `结束时得分 ${score}` : '成功达成 2048',
      detail: `最高方块 ${bestTile}`,
    })
  }, [bestTile, hub, over, score, won])

  return (
    <section
      id="game-2048"
      className="scroll-mt-24 rounded-3xl border border-zinc-200/70 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40"
    >
      <GameHeader title="2048" badge="数字合并" desc="把数字不断合并，冲击更高的方块。支持方向按钮和键盘箭头。" tone="amber" />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <StatPill icon={<Grid2X2 className="h-3.5 w-3.5" />} label={`得分 ${score}`} />
          <StatPill icon={<Trophy className="h-3.5 w-3.5" />} label={`最高 ${bestTile}`} />
        </div>
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
        >
          <RotateCcw className="h-4 w-4" />
          重开一局
        </button>
      </div>

      <div ref={areaRef} tabIndex={0} className="mt-5 rounded-3xl border border-zinc-200/70 bg-zinc-100/90 p-4 outline-none dark:border-zinc-800/70 dark:bg-zinc-950/40">
        <div className="grid grid-cols-4 gap-3">
          {board.flatMap((row, rowIndex) =>
            row.map((value, colIndex) => (
              <div
                key={`${rowIndex}-${colIndex}`}
                className={`flex aspect-square items-center justify-center rounded-2xl border text-2xl font-bold ${
                  value === 0
                    ? 'border-zinc-200/70 bg-white/60 text-zinc-300 dark:border-zinc-800/70 dark:bg-zinc-900/30 dark:text-zinc-700'
                    : value < 16
                      ? 'border-amber-200/70 bg-amber-50 text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200'
                      : value < 128
                        ? 'border-orange-200/70 bg-orange-50 text-orange-700 dark:border-orange-900/40 dark:bg-orange-950/30 dark:text-orange-200'
                        : 'border-rose-200/70 bg-rose-50 text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200'
                }`}
              >
                {value || ''}
              </div>
            )),
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 sm:max-w-[220px]">
          <div />
          <ActionButton onClick={() => handleMove('up')} label="上" icon={<ArrowBigUp className="h-4 w-4" />} />
          <div />
          <ActionButton onClick={() => handleMove('left')} label="左" icon={<ArrowBigLeft className="h-4 w-4" />} />
          <ActionButton onClick={() => handleMove('down')} label="下" icon={<ArrowBigDown className="h-4 w-4" />} />
          <ActionButton onClick={() => handleMove('right')} label="右" icon={<ArrowBigRight className="h-4 w-4" />} />
        </div>

        {over || won ? (
          <div className="mt-4 rounded-2xl border border-zinc-200/70 bg-white/70 p-4 text-sm text-zinc-700 dark:border-zinc-800/70 dark:bg-zinc-950/50 dark:text-zinc-200">
            {won ? '你已经达成 2048，可以继续冲更高分。' : '没有可移动的方向了，这局结束。'}
          </div>
        ) : null}
      </div>
    </section>
  )
}

export function MinesweeperCard({ hub }: { hub: GameHubActions }) {
  const [board, setBoard] = useState<MineCell[][]>(() => createEmptyMineBoard())
  const [mode, setMode] = useState<'reveal' | 'flag'>('reveal')
  const [started, setStarted] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [gameOver, setGameOver] = useState(false)
  const [won, setWon] = useState(false)
  const recordedRef = useRef(false)

  useEffect(() => {
    if (!started || gameOver || won) return
    const timer = window.setInterval(() => setSeconds(prev => prev + 1), 1000)
    return () => window.clearInterval(timer)
  }, [gameOver, started, won])

  const reset = () => {
    setBoard(createEmptyMineBoard())
    setMode('reveal')
    setStarted(false)
    setSeconds(0)
    setGameOver(false)
    setWon(false)
    recordedRef.current = false
  }

  const toggleFlag = (row: number, col: number) => {
    if (gameOver || won) return
    setBoard(prev => prev.map((line, r) => line.map((cell, c) => (r === row && c === col && !cell.revealed ? { ...cell, flagged: !cell.flagged } : cell))))
  }

  const reveal = (row: number, col: number) => {
    if (gameOver || won) return
    const current = board[row][col]
    if (current.flagged || current.revealed) return

    const base = started ? board : createMineBoard(row, col)
    if (!started) setStarted(true)

    if (base[row][col].mine) {
      setBoard(revealAllMines(base))
      setGameOver(true)
      return
    }

    const revealed = revealMineCells(base, row, col)
    setBoard(revealed)
    if (isMinesweeperWon(revealed)) {
      setWon(true)
      hub.updateLeaderboard(prev => ({
        ...prev,
        minesweeperBestSeconds: prev.minesweeperBestSeconds == null ? seconds : Math.min(prev.minesweeperBestSeconds, seconds),
      }))
    }
  }

  useEffect(() => {
    if ((!gameOver && !won) || recordedRef.current) return
    recordedRef.current = true
    hub.addRecord({
      gameKey: 'minesweeper',
      title: '扫雷',
      outcome: won ? '成功清空雷区' : '踩雷了',
      detail: `用时 ${seconds}s`,
    })
  }, [gameOver, hub, seconds, won])

  const remaining = MINES_COUNT - board.flat().filter(cell => cell.flagged).length

  return (
    <section
      id="minesweeper"
      className="scroll-mt-24 rounded-3xl border border-zinc-200/70 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40"
    >
      <GameHeader title="扫雷" badge="经典益智" desc="支持桌面端右键插旗，也支持移动端切换插旗模式。" tone="sky" />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <StatPill icon={<Bomb className="h-3.5 w-3.5" />} label={`剩余雷数 ${remaining}`} />
          <StatPill icon={<Trophy className="h-3.5 w-3.5" />} label={`用时 ${seconds}s`} />
        </div>
        <div className="flex gap-2">
          <ModeButton active={mode === 'reveal'} onClick={() => setMode('reveal')} label="揭开" icon={<Zap className="h-4 w-4" />} />
          <ModeButton active={mode === 'flag'} onClick={() => setMode('flag')} label="插旗" icon={<Shield className="h-4 w-4" />} />
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            <RotateCcw className="h-4 w-4" />
            重新布雷
          </button>
        </div>
      </div>

      <div className="mt-5 rounded-3xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
        <div className="grid grid-cols-8 gap-1.5">
          {board.flatMap((row, rowIndex) =>
            row.map((cell, colIndex) => (
              <button
                key={`${rowIndex}-${colIndex}`}
                type="button"
                onContextMenu={event => {
                  event.preventDefault()
                  toggleFlag(rowIndex, colIndex)
                }}
                onClick={() => {
                  if (mode === 'flag') toggleFlag(rowIndex, colIndex)
                  else reveal(rowIndex, colIndex)
                }}
                className={`flex aspect-square items-center justify-center rounded-lg border text-sm font-semibold transition ${
                  cell.revealed
                    ? cell.mine
                      ? 'border-rose-300 bg-rose-100 text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200'
                      : 'border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-200'
                    : 'border-zinc-200/70 bg-zinc-100 text-zinc-500 hover:bg-zinc-200 dark:border-zinc-800/70 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:bg-zinc-900'
                }`}
              >
                {cell.revealed ? (cell.mine ? '💣' : cell.adjacent || '') : cell.flagged ? '🚩' : ''}
              </button>
            )),
          )}
        </div>

        {gameOver || won ? (
          <div className="mt-4 rounded-2xl border border-zinc-200/70 bg-white/70 p-4 text-sm text-zinc-700 dark:border-zinc-800/70 dark:bg-zinc-950/50 dark:text-zinc-200">
            {won ? `扫雷成功，用时 ${seconds}s。` : '很遗憾，你踩到雷了。'}
          </div>
        ) : null}
      </div>
    </section>
  )
}

export function MemoryMatchCard({ hub }: { hub: GameHubActions }) {
  const user = useAuthStore(s => s.user)
  const [matchMode, setMatchMode] = useState<'ai' | 'online'>('ai')
  const [mode, setMode] = useState<MemoryMode>('classic')
  const [difficulty, setDifficulty] = useState<MemoryDifficulty>('medium')
  const [cards, setCards] = useState<MemoryCard[]>(() => createMemoryDeck('classic'))
  const [turn, setTurn] = useState<MemoryTurn>('player')
  const [winner, setWinner] = useState<MemoryWinner>(null)
  const [status, setStatus] = useState<'idle' | 'playing' | 'finished'>('idle')
  const [revealed, setRevealed] = useState<number[]>([])
  const [playerPairs, setPlayerPairs] = useState(0)
  const [computerPairs, setComputerPairs] = useState(0)
  const [message, setMessage] = useState('选择模式后开始，你和电脑轮流翻两张牌。')
  const [lockBoard, setLockBoard] = useState(false)
  const [platformLeaderboard, setPlatformLeaderboard] = useState<MemoryPlatformLeaderboardItem[]>([])
  const [platformLoading, setPlatformLoading] = useState(false)
  const [platformError, setPlatformError] = useState('')
  const [platformNotice, setPlatformNotice] = useState('')
  const online = useOnlineGame('memory', matchMode === 'online')
  const cardsRef = useRef(cards)
  const playerPairsRef = useRef(0)
  const computerPairsRef = useRef(0)
  const knownRef = useRef<Record<number, string>>({})
  const knownOrderRef = useRef<number[]>([])
  const recordedRef = useRef(false)
  const timeoutsRef = useRef<number[]>([])
  const leaderboardSubmitKeyRef = useRef<string | null>(null)
  const onlineRecordedRef = useRef<string | null>(null)

  useEffect(() => {
    cardsRef.current = cards
  }, [cards])

  useEffect(() => {
    playerPairsRef.current = playerPairs
  }, [playerPairs])

  useEffect(() => {
    computerPairsRef.current = computerPairs
  }, [computerPairs])

  useEffect(() => {
    const limit = getMemoryDifficultyLimit(difficulty)
    while (knownOrderRef.current.length > limit) {
      const removed = knownOrderRef.current.shift()
      if (removed == null) break
      if (!cardsRef.current[removed]?.matched) delete knownRef.current[removed]
    }
  }, [difficulty])

  useEffect(() => () => {
    timeoutsRef.current.forEach(timer => window.clearTimeout(timer))
  }, [])

  const clearTimers = () => {
    timeoutsRef.current.forEach(timer => window.clearTimeout(timer))
    timeoutsRef.current = []
  }

  const schedule = (callback: () => void, delay: number) => {
    const timer = window.setTimeout(callback, delay)
    timeoutsRef.current.push(timer)
  }

  const loadPlatformLeaderboard = useCallback(async () => {
    setPlatformLoading(true)
    try {
      const data = await apiFetch<MemoryPlatformLeaderboardItem[]>(MEMORY_DOUBLE_HARD_LEADERBOARD_ENDPOINT)
      setPlatformLeaderboard(data)
      setPlatformError('')
    } catch (error) {
      setPlatformError(error instanceof Error ? error.message : '加载全平台排名失败')
    } finally {
      setPlatformLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadPlatformLeaderboard()
  }, [loadPlatformLeaderboard])

  const rememberCard = useCallback((index: number, deck: MemoryCard[]) => {
    const card = deck[index]
    if (!card || card.matched) return
    knownRef.current[index] = card.pairKey
    knownOrderRef.current = [...knownOrderRef.current.filter(item => item !== index), index]

    const limit = getMemoryDifficultyLimit(difficulty)
    while (knownOrderRef.current.length > limit) {
      const removed = knownOrderRef.current.shift()
      if (removed == null) break
      if (!deck[removed]?.matched) delete knownRef.current[removed]
    }
  }, [difficulty])

  const forgetCards = useCallback((indexes: number[]) => {
    for (const index of indexes) {
      delete knownRef.current[index]
      knownOrderRef.current = knownOrderRef.current.filter(item => item !== index)
    }
  }, [])

  const resetBoard = useCallback((nextMode: MemoryMode, nextStatus: 'idle' | 'playing') => {
    clearTimers()
    const nextCards = createMemoryDeck(nextMode)
    cardsRef.current = nextCards
    knownRef.current = {}
    knownOrderRef.current = []
    recordedRef.current = false
    leaderboardSubmitKeyRef.current = null
    playerPairsRef.current = 0
    computerPairsRef.current = 0
    setCards(nextCards)
    setTurn('player')
    setWinner(null)
    setStatus(nextStatus)
    setRevealed([])
    setPlayerPairs(0)
    setComputerPairs(0)
    setLockBoard(false)
    setPlatformError('')
    setPlatformNotice('')
    setMessage(nextStatus === 'playing' ? '对局开始，轮到你先翻牌。' : '选择模式后开始，你和电脑轮流翻两张牌。')
  }, [])

  const finishRound = useCallback((nextPlayerPairs: number, nextComputerPairs: number) => {
    const finalWinner =
      nextPlayerPairs === nextComputerPairs
        ? 'draw'
        : nextPlayerPairs > nextComputerPairs
          ? 'player'
          : 'computer'

    setWinner(finalWinner)
    setStatus('finished')
    setLockBoard(false)
    setTurn('player')
    setRevealed([])
    setMessage(
      finalWinner === 'player'
        ? '你赢下了这盘记忆对决。'
        : finalWinner === 'computer'
          ? '电脑赢下了这盘记忆对决。'
          : '双方打成平手。',
    )
  }, [])

  const resolveMatch = useCallback((first: number, second: number, owner: MemoryTurn) => {
    const current = cardsRef.current
    const nextCards = current.map((card, index) => (
      index === first || index === second ? { ...card, matched: true } : card
    ))
    cardsRef.current = nextCards
    setCards(nextCards)
    forgetCards([first, second])

    const nextPlayerPairs = owner === 'player' ? playerPairsRef.current + 1 : playerPairsRef.current
    const nextComputerPairs = owner === 'computer' ? computerPairsRef.current + 1 : computerPairsRef.current
    playerPairsRef.current = nextPlayerPairs
    computerPairsRef.current = nextComputerPairs
    setPlayerPairs(nextPlayerPairs)
    setComputerPairs(nextComputerPairs)

    if (nextCards.every(card => card.matched)) {
      finishRound(nextPlayerPairs, nextComputerPairs)
      return
    }

    setRevealed([])
    setTurn(owner)
    setLockBoard(false)
    setMessage(owner === 'player' ? '配对成功，你继续翻牌。' : '电脑配对成功，继续行动。')
  }, [finishRound, forgetCards])

  const getKnownPair = useCallback((deck: MemoryCard[]) => {
    const groups: Record<string, number[]> = {}
    for (const [key, value] of Object.entries(knownRef.current)) {
      const index = Number(key)
      if (!deck[index] || deck[index].matched) continue
      ;(groups[value] ??= []).push(index)
    }
    return Object.values(groups).find(group => group.length >= 2) ?? null
  }, [])

  const getKnownMatch = useCallback((deck: MemoryCard[], index: number) => {
    const source = deck[index]
    if (!source) return undefined
    return Object.keys(knownRef.current)
      .map(Number)
      .find(candidate => candidate !== index && !deck[candidate]?.matched && knownRef.current[candidate] === source.pairKey)
  }, [])

  const pickRandomCard = useCallback((deck: MemoryCard[], exclude: number[] = [], preferUnknown = true) => {
    const available = deck
      .map((card, index) => (!card.matched && !exclude.includes(index) ? index : -1))
      .filter(index => index >= 0)
    if (available.length === 0) return undefined
    const unknown = available.filter(index => knownRef.current[index] == null)
    const source = preferUnknown && unknown.length > 0 ? unknown : available
    return source[Math.floor(Math.random() * source.length)]
  }, [])

  const startGame = useCallback(() => {
    resetBoard(mode, 'playing')
  }, [mode, resetBoard])

  const selectPlayerCard = (index: number) => {
    const deck = cardsRef.current
    const card = deck[index]
    if (!card || status !== 'playing' || turn !== 'player' || lockBoard || card.matched || revealed.includes(index) || revealed.length >= 2) return
    rememberCard(index, deck)
    setRevealed(prev => [...prev, index])
  }

  useEffect(() => {
    if (status !== 'playing' || turn !== 'player' || lockBoard || revealed.length !== 2) return
    const [first, second] = revealed
    const deck = cardsRef.current
    if (!deck[first] || !deck[second]) return
    setLockBoard(true)

    if (deck[first].pairKey === deck[second].pairKey) {
      schedule(() => resolveMatch(first, second, 'player'), 700)
      return
    }

    schedule(() => {
      setRevealed([])
      setTurn('computer')
      setLockBoard(false)
      setMessage('没有配对成功，轮到电脑。')
    }, 1000)
  }, [lockBoard, revealed, resolveMatch, status, turn])

  useEffect(() => {
    if (status !== 'playing' || turn !== 'computer' || lockBoard || revealed.length !== 0) return

    const deck = cardsRef.current
    const rememberedPair = getKnownPair(deck)
    const first = rememberedPair?.[0] ?? pickRandomCard(deck, [], true)
    if (first == null) return

    setLockBoard(true)
    rememberCard(first, deck)
    setRevealed([first])
    setMessage(rememberedPair ? '电脑记住了一组牌，准备收下这分。' : '电脑正在回忆你翻过的牌。')

    schedule(() => {
      const latestDeck = cardsRef.current
      const second = rememberedPair?.[1]
        ?? getKnownMatch(latestDeck, first)
        ?? pickRandomCard(latestDeck, [first], true)
        ?? pickRandomCard(latestDeck, [first], false)

      if (second == null) {
        setRevealed([])
        setTurn('player')
        setLockBoard(false)
        return
      }

      rememberCard(second, latestDeck)
      setRevealed([first, second])

      schedule(() => {
        const current = cardsRef.current
        if (current[first]?.pairKey === current[second]?.pairKey) {
          resolveMatch(first, second, 'computer')
        } else {
          setRevealed([])
          setTurn('player')
          setLockBoard(false)
          setMessage('电脑没有配对成功，轮到你了。')
        }
      }, 900)
    }, 700)
  }, [getKnownMatch, getKnownPair, lockBoard, pickRandomCard, rememberCard, resolveMatch, revealed.length, status, turn])

  useEffect(() => {
    if (status !== 'finished' || recordedRef.current || winner == null) return
    recordedRef.current = true

    if (winner === 'player') {
      hub.updateLeaderboard(state => ({ ...state, memoryWins: state.memoryWins + 1 }))
    }

    hub.addRecord({
      gameKey: 'memory-match',
      title: getMemoryModeTitle(mode),
      outcome: winner === 'player' ? '战胜电脑' : winner === 'computer' ? '不敌电脑' : '双方战平',
      detail: `你 ${playerPairsRef.current} : ${computerPairsRef.current} 电脑`,
    })
  }, [hub, mode, status, winner])

  useEffect(() => {
    if (status !== 'finished' || winner !== 'player' || mode !== 'double' || difficulty !== 'hard') return

    const score = playerPairsRef.current - computerPairsRef.current
    if (score <= 0) return

    const submitKey = `${mode}-${difficulty}-${winner}-${playerPairsRef.current}-${computerPairsRef.current}`
    if (leaderboardSubmitKeyRef.current === submitKey) return
    leaderboardSubmitKeyRef.current = submitKey

    if (!user) {
      setPlatformNotice(`你本局净胜 ${score} 分。登录后在困难双重模式获胜即可进入全平台榜单。`)
      return
    }

    let cancelled = false

    void (async () => {
      try {
        const data = await apiFetch<{
          updated: boolean
          bestScore: number
          rank: number | null
          leaderboard: MemoryPlatformLeaderboardItem[]
        }>(MEMORY_DOUBLE_HARD_LEADERBOARD_ENDPOINT, {
          method: 'POST',
          body: JSON.stringify({ score }),
        })

        if (cancelled) return
        setPlatformLeaderboard(data.leaderboard)
        setPlatformError('')
        setPlatformNotice(
          data.updated
            ? `已更新全平台成绩，当前最佳净胜 ${data.bestScore} 分${data.rank ? `，暂列第 ${data.rank} 名` : ''}。`
            : `本局净胜 ${score} 分，未超过你的历史最佳 ${data.bestScore} 分。`,
        )
      } catch (error) {
        if (cancelled) return
        setPlatformError(error instanceof Error ? error.message : '提交全平台成绩失败')
      }
    })()

    return () => {
      cancelled = true
    }
  }, [difficulty, mode, status, user, winner])

  useEffect(() => {
    const room = online.activeRoom
    const roomWinner = room?.state?.winner as 'A' | 'B' | 'draw' | null | undefined
    if (matchMode !== 'online' || !room || room.status !== 'finished' || !online.user || !roomWinner) return
    const recordKey = `${room.id}-${room.updatedAt}-${roomWinner}`
    if (onlineRecordedRef.current === recordKey) return
    onlineRecordedRef.current = recordKey

    const mySide = room.role as 'A' | 'B'
    const won = roomWinner === mySide
    hub.addRecord({
      gameKey: 'memory-match',
      title: `${room.config.variant === 'double' ? '双重神经衰弱' : '神经衰弱'} 在线对战`,
      outcome: roomWinner === 'draw' ? '在线对战战平' : won ? '在线对战获胜' : '在线对战失利',
      detail: `你 ${room.state.playerAPairs ?? 0} : ${room.state.playerBPairs ?? 0} 对手`,
    })
    if (won) {
      hub.updateLeaderboard(prev => ({ ...prev, memoryWins: prev.memoryWins + 1 }))
    }
  }, [hub, matchMode, online.activeRoom, online.user])

  const totalPairs = cards.length / 2
  const isDoubleMode = mode === 'double'
  const isDoubleHardMode = isDoubleMode && difficulty === 'hard'
  const boardGridTemplate = isDoubleMode
    ? 'repeat(auto-fit, minmax(clamp(2.2rem, 3.6vw, 3.5rem), 1fr))'
    : 'repeat(auto-fit, minmax(clamp(3.2rem, 5.2vw, 4.6rem), 1fr))'

  return (
    <section
      id="memory-match"
      className="scroll-mt-24 rounded-3xl border border-zinc-200/70 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40"
    >
      <GameHeader
        title="神经衰弱"
        badge="记忆翻牌"
        desc="基于你提供的 C++ 规则重做为站内可视化版本，支持普通神经衰弱与双重神经衰弱两种人机模式。"
        tone="lime"
      />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <ModeButton active={matchMode === 'ai'} onClick={() => setMatchMode('ai')} label="人机" icon={<Bot className="h-4 w-4" />} />
          <ModeButton active={matchMode === 'online'} onClick={() => setMatchMode('online')} label="在线" icon={<Users className="h-4 w-4" />} />
          <ModeButton active={mode === 'classic'} onClick={() => { setMode('classic'); resetBoard('classic', 'idle') }} label="神经衰弱" icon={<BrainCircuit className="h-4 w-4" />} />
          <ModeButton active={mode === 'double'} onClick={() => { setMode('double'); resetBoard('double', 'idle') }} label="双重神经衰弱" icon={<Grid2X2 className="h-4 w-4" />} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={startGame}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            <Play className="h-4 w-4" />
            {status === 'playing' ? '重新开局' : '开始对局'}
          </button>
          <button
            type="button"
            onClick={() => resetBoard(mode, 'idle')}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            <RotateCcw className="h-4 w-4" />
            重置牌局
          </button>
        </div>
      </div>

      {matchMode === 'ai' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <ModeButton active={difficulty === 'easy'} onClick={() => setDifficulty('easy')} label="简单" icon={<Bot className="h-4 w-4" />} />
          <ModeButton active={difficulty === 'medium'} onClick={() => setDifficulty('medium')} label="普通" icon={<Bot className="h-4 w-4" />} />
          <ModeButton active={difficulty === 'hard'} onClick={() => setDifficulty('hard')} label="困难" icon={<Bot className="h-4 w-4" />} />
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap gap-2">
        <StatPill icon={<BrainCircuit className="h-3.5 w-3.5" />} label={getMemoryMatchLabel(mode)} />
        <StatPill icon={<Bot className="h-3.5 w-3.5" />} label={matchMode === 'ai' ? `难度 ${getMemoryDifficultyLabel(difficulty)}` : '在线双人'} />
        <StatPill icon={<Trophy className="h-3.5 w-3.5" />} label={`胜局 ${hub.leaderboard.memoryWins}`} />
        <StatPill icon={<Zap className="h-3.5 w-3.5" />} label={`进度 ${matchMode === 'online' ? ((online.activeRoom?.state.playerAPairs ?? 0) + (online.activeRoom?.state.playerBPairs ?? 0)) : playerPairs + computerPairs}/${matchMode === 'online' ? (((online.activeRoom?.state.cards as Array<{ matched?: boolean }> | undefined)?.length ?? cards.length) / 2) : totalPairs}`} />
      </div>

      {matchMode === 'online' ? (
        <div className="mt-5 grid gap-5 xl:grid-cols-[0.38fr_0.62fr]">
          <div className="space-y-4">
            <div className="rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-zinc-700 dark:text-zinc-200">联机大厅</div>
                  <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">支持邀请在线玩家，或按当前模式随机匹配。</div>
                </div>
                <button
                  type="button"
                  disabled={!online.user || Boolean(online.activeRoom)}
                  onClick={() => void (online.queueing ? online.cancelRandomMatch() : online.startRandomMatch({ variant: mode }))}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-900 px-3 text-sm text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Swords className="h-4 w-4" />
                  {online.queueing ? '取消匹配' : '随机匹配'}
                </button>
              </div>
              {!online.user ? (
                <div className="mt-3 rounded-xl border border-amber-200/70 bg-amber-50/80 p-3 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
                  请先登录，再发起在线邀请或随机匹配。
                </div>
              ) : null}
              {online.error ? (
                <div className="mt-3 rounded-xl border border-rose-200/70 bg-rose-50/80 p-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
                  {online.error}
                </div>
              ) : null}
            </div>

            {online.incomingInvites.length > 0 ? (
              <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/50">
                <div className="mb-3 text-sm font-medium">收到的邀请</div>
                <div className="space-y-2">
                  {online.incomingInvites.map(invite => (
                    <div key={invite.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/70 bg-white/80 p-3 dark:border-zinc-800/70 dark:bg-zinc-950/60">
                      <div>
                        <div className="font-medium">{invite.fromUsername}</div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">{invite.config.variant === 'double' ? '双重神经衰弱' : '神经衰弱'}</div>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => void online.acceptInvite(invite.id)} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs text-white dark:bg-zinc-50 dark:text-zinc-950">接受</button>
                        <button type="button" onClick={() => void online.rejectInvite(invite.id)} className="rounded-lg border border-zinc-200/70 px-3 py-1.5 text-xs dark:border-zinc-800/70">拒绝</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/50">
              <div className="mb-3 text-sm font-medium">在线玩家</div>
              <div className="space-y-2">
                {online.onlineUsers.length > 0 ? online.onlineUsers.map(player => (
                  <div key={player.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/70 bg-white/80 p-3 dark:border-zinc-800/70 dark:bg-zinc-950/60">
                    <div>
                      <div className="font-medium">{player.username}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {player.busy ? '对战中' : '可邀请'} · {formatHeartbeatTime(player.lastHeartbeatAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!online.user || player.busy || Boolean(online.activeRoom)}
                      onClick={() => void online.sendInvite(player.id, { variant: mode })}
                      className="rounded-lg border border-zinc-200/70 px-3 py-1.5 text-xs transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800/70 dark:hover:bg-zinc-900"
                    >
                      邀请
                    </button>
                  </div>
                )) : (
                  <div className="rounded-xl border border-dashed border-zinc-300/70 p-3 text-sm text-zinc-500 dark:border-zinc-700/70 dark:text-zinc-400">
                    当前暂无其他在线玩家。
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className={`rounded-3xl border border-zinc-200/70 bg-zinc-50/80 dark:border-zinc-800/70 dark:bg-zinc-950/40 ${mode === 'double' ? 'p-3 sm:p-4' : 'p-4'}`}>
            {online.activeRoom ? (
              (() => {
                const room = online.activeRoom
                const roomCards = (room.state.cards ?? []) as MemoryCard[]
                const roomRevealed = (room.state.revealed ?? []) as number[]
                const roomTurn = String(room.state.currentPlayer ?? 'A') as 'A' | 'B'
                const roomPairsA = Number(room.state.playerAPairs ?? 0)
                const roomPairsB = Number(room.state.playerBPairs ?? 0)
                const roomWinner = (room.state.winner ?? null) as 'A' | 'B' | 'draw' | null
                const mySide = room.role as 'A' | 'B'
                const canFlip = room.status === 'playing' && roomTurn === mySide
                const roomDoubleMode = room.config.variant === 'double'
                const roomGridTemplate = roomDoubleMode
                  ? 'repeat(auto-fit, minmax(clamp(2.2rem, 3.6vw, 3.5rem), 1fr))'
                  : 'repeat(auto-fit, minmax(clamp(3.2rem, 5.2vw, 4.6rem), 1fr))'
                return (
                  <div>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-lg font-semibold">在线对战房间</div>
                        <div className="text-sm text-zinc-500 dark:text-zinc-400">
                          你是 {mySide === 'A' ? '先手' : '后手'} · {room.config.variant === 'double' ? '双重神经衰弱' : '神经衰弱'}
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
                    <div className="mb-4 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-xl border border-zinc-200/70 bg-white/70 p-3 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/50">
                        当前回合：{roomWinner ? '已结束' : roomTurn === mySide ? '你' : '对手'}
                      </div>
                      <div className="rounded-xl border border-zinc-200/70 bg-white/70 p-3 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/50">
                        你：{mySide === 'A' ? roomPairsA : roomPairsB}
                      </div>
                      <div className="rounded-xl border border-zinc-200/70 bg-white/70 p-3 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/50">
                        对手：{mySide === 'A' ? roomPairsB : roomPairsA}
                      </div>
                    </div>
                    <div className="grid gap-2" style={{ gridTemplateColumns: roomGridTemplate }}>
                      {roomCards.map((card, index) => {
                        const faceUp = card.matched || roomRevealed.includes(index)
                        const faceTheme = getMemoryFaceTheme(card.suit)
                        const rankLabel = getMemoryRankLabel(card.rank)
                        return (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => void online.roomAction(room.id, 'flip', { index })}
                            disabled={!canFlip || card.matched || roomRevealed.includes(index)}
                            className={`group relative aspect-[3/4] rounded-2xl text-left transition-transform duration-200 [perspective:900px] ${
                              faceUp ? 'shadow-md' : 'hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:hover:translate-y-0'
                            } ${card.matched ? 'ring-2 ring-lime-300/70 dark:ring-lime-700/60' : ''}`}
                          >
                            <div className="relative h-full w-full transition-transform duration-500 ease-out [transform-style:preserve-3d]" style={{ transform: faceUp ? 'rotateY(180deg)' : 'rotateY(0deg)' }}>
                              <div className="absolute inset-0 overflow-hidden rounded-[15px] border border-white/40 bg-[linear-gradient(135deg,#a11d33,#7f1025_48%,#aa2038)] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_12px_24px_rgba(15,23,42,0.2)]" style={{ backfaceVisibility: 'hidden' }}>
                                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.22),transparent_24%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.1),transparent_28%),repeating-linear-gradient(45deg,rgba(255,255,255,0.06)_0,rgba(255,255,255,0.06)_7px,transparent_7px,transparent_14px)]" />
                                <div className="absolute inset-[6px] rounded-[11px] border border-white/55" />
                                <div className="absolute inset-[12px] rounded-[8px] border border-white/20" />
                                <div className="absolute inset-0 flex items-center justify-center">
                                  <div className="grid h-[clamp(2.9rem,54%,4.3rem)] w-[clamp(2.9rem,54%,4.3rem)] rotate-45 place-items-center border border-white/45 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] backdrop-blur-[1px]">
                                    <span className="-rotate-45 text-[clamp(1.1rem,10vw,1.8rem)] font-semibold tracking-[0.14em] text-white/90">A</span>
                                  </div>
                                </div>
                              </div>
                              <div className={`absolute inset-0 overflow-hidden rounded-[15px] ${faceTheme.face}`} style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' }}>
                                <div className={`pointer-events-none absolute inset-0 ${faceTheme.grain}`} />
                                <div className="absolute inset-[6px] rounded-[11px] border border-white/35" />
                                <div className="relative flex h-full items-center justify-center p-[clamp(0.35rem,6%,0.65rem)] text-white">
                                  <span className="font-serif font-semibold tracking-[0.04em] drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]" style={{ fontSize: roomDoubleMode ? 'clamp(1rem, 9vw, 1.7rem)' : 'clamp(1.55rem, 14vw, 2.5rem)' }}>{rankLabel}</span>
                                </div>
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                    <div className="mt-4 rounded-2xl border border-lime-200/70 bg-lime-50/80 p-4 text-sm text-lime-800 dark:border-lime-900/40 dark:bg-lime-950/30 dark:text-lime-200">
                      {roomWinner === 'draw'
                        ? '本局平手。'
                        : roomWinner
                          ? roomWinner === mySide
                            ? '你赢下了这盘在线记忆对决。'
                            : '对手赢下了这盘在线记忆对决。'
                          : canFlip
                            ? '轮到你翻牌。'
                            : '等待对手翻牌。'}
                    </div>
                  </div>
                )
              })()
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-300/70 p-4 text-sm text-zinc-500 dark:border-zinc-700/70 dark:text-zinc-400">
                还没有进入在线房间。当前模式会作为匹配规则一并发送，普通版和双重版会分别匹配。
              </div>
            )}
          </div>
        </div>
      ) : (
      <div className={`mt-5 grid gap-5 ${isDoubleMode ? 'grid-cols-1' : 'xl:grid-cols-[0.32fr_0.68fr]'}`}>
        <div className="space-y-4">
          <div className="rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
            <div className="text-sm font-medium text-zinc-700 dark:text-zinc-200">对局信息</div>
            <div className="mt-3 space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
              <div className="flex items-center justify-between gap-3">
                <span>当前模式</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">{getMemoryModeTitle(mode)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>当前回合</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">{turn === 'player' ? '你' : '电脑'}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>你的配对</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">{playerPairs}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span>电脑配对</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">{computerPairs}</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 text-sm text-zinc-700 dark:border-zinc-800/70 dark:bg-zinc-950/50 dark:text-zinc-200">
            <div className="flex items-center gap-2 font-medium">
              <Bot className="h-4 w-4" />
              电脑规则
            </div>
            <p className="mt-2 leading-6 text-zinc-600 dark:text-zinc-300">
              {getMemoryDifficultyDesc(difficulty)} 普通版会优先寻找同点数，双重版会优先寻找完全相同的一对。
            </p>
          </div>

          <div className="rounded-2xl border border-lime-200/70 bg-lime-50/80 p-4 text-sm text-lime-800 dark:border-lime-900/40 dark:bg-lime-950/30 dark:text-lime-200">
            {message}
          </div>

          {isDoubleHardMode ? (
            <div className="rounded-2xl border border-amber-200/70 bg-amber-50/80 p-4 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
              <div className="flex items-center gap-2 font-medium">
                <Trophy className="h-4 w-4" />
                双重神经衰弱困难模式全平台排名
              </div>
              <p className="mt-2 leading-6 text-amber-800/90 dark:text-amber-100/80">
                排名依据为玩家胜利时的净胜分，即你的配对数减去电脑配对数。仅登录用户可上榜。
              </p>
              {platformNotice ? <div className="mt-3 rounded-xl border border-amber-300/70 bg-white/60 px-3 py-2 text-amber-900 dark:border-amber-800/60 dark:bg-zinc-950/30 dark:text-amber-100">{platformNotice}</div> : null}
              {platformError ? <div className="mt-3 rounded-xl border border-rose-300/70 bg-rose-50/80 px-3 py-2 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">{platformError}</div> : null}
              <div className="mt-3 space-y-2">
                {platformLoading && platformLeaderboard.length === 0 ? (
                  <div className="rounded-xl border border-amber-200/70 bg-white/60 px-3 py-3 text-amber-800 dark:border-amber-900/40 dark:bg-zinc-950/30 dark:text-amber-100">
                    正在加载榜单...
                  </div>
                ) : platformLeaderboard.length > 0 ? (
                  platformLeaderboard.slice(0, 10).map(item => (
                    <div
                      key={item.userId}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 ${
                        item.userId === user?.id
                          ? 'border-amber-400/80 bg-white/80 dark:border-amber-600/70 dark:bg-zinc-950/50'
                          : 'border-amber-200/70 bg-white/60 dark:border-amber-900/40 dark:bg-zinc-950/30'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium">
                          #{item.rank} {item.username}
                        </div>
                        <div className="text-xs text-amber-800/80 dark:text-amber-100/70">
                          {new Date(item.updatedAt).toLocaleString('zh-CN', {
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      <div className="shrink-0 text-base font-semibold">+{item.score}</div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-amber-200/70 bg-white/60 px-3 py-3 text-amber-800 dark:border-amber-900/40 dark:bg-zinc-950/30 dark:text-amber-100">
                    暂无上榜记录，去挑战第一名吧。
                  </div>
                )}
              </div>
              {!user ? (
                <div className="mt-3 text-xs text-amber-800/80 dark:text-amber-100/70">
                  当前未登录，获胜后不会自动写入全平台榜单。
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className={`rounded-3xl border border-zinc-200/70 bg-zinc-50/80 dark:border-zinc-800/70 dark:bg-zinc-950/40 ${isDoubleMode ? 'p-3 sm:p-4' : 'p-4'}`}>
          <div
            className="grid gap-2"
            style={{ gridTemplateColumns: boardGridTemplate }}
          >
            {cards.map((card, index) => {
              const faceUp = card.matched || revealed.includes(index)
              const faceTheme = getMemoryFaceTheme(card.suit)
              const rankLabel = getMemoryRankLabel(card.rank)
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => selectPlayerCard(index)}
                  disabled={status !== 'playing' || turn !== 'player' || lockBoard || card.matched || revealed.includes(index)}
                  className={`group relative aspect-[3/4] rounded-2xl text-left transition-transform duration-200 [perspective:900px] ${
                    faceUp
                      ? 'shadow-md'
                      : 'hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:hover:translate-y-0'
                  } ${card.matched ? 'ring-2 ring-lime-300/70 dark:ring-lime-700/60' : ''}`}
                >
                  <div
                    className="relative h-full w-full transition-transform duration-500 ease-out [transform-style:preserve-3d]"
                    style={{ transform: faceUp ? 'rotateY(180deg)' : 'rotateY(0deg)' }}
                  >
                    <div
                      className="absolute inset-0 overflow-hidden rounded-[15px] border border-white/40 bg-[linear-gradient(135deg,#a11d33,#7f1025_48%,#aa2038)] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_12px_24px_rgba(15,23,42,0.2)]"
                      style={{ backfaceVisibility: 'hidden' }}
                    >
                      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.22),transparent_24%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.1),transparent_28%),repeating-linear-gradient(45deg,rgba(255,255,255,0.06)_0,rgba(255,255,255,0.06)_7px,transparent_7px,transparent_14px)]" />
                      <div className="absolute inset-[6px] rounded-[11px] border border-white/55" />
                      <div className="absolute inset-[12px] rounded-[8px] border border-white/20" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="grid h-[clamp(2.9rem,54%,4.3rem)] w-[clamp(2.9rem,54%,4.3rem)] rotate-45 place-items-center border border-white/45 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] backdrop-blur-[1px]">
                          <span className="-rotate-45 text-[clamp(1.1rem,10vw,1.8rem)] font-semibold tracking-[0.14em] text-white/90">
                            A
                          </span>
                        </div>
                      </div>
                      <div className="pointer-events-none absolute inset-y-[18%] left-1/2 w-px -translate-x-1/2 bg-white/20" />
                      <div className="pointer-events-none absolute inset-x-[18%] top-1/2 h-px -translate-y-1/2 bg-white/20" />
                    </div>

                    <div
                      className={`absolute inset-0 overflow-hidden rounded-[15px] ${faceTheme.face}`}
                      style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' }}
                    >
                      <div className={`pointer-events-none absolute inset-0 ${faceTheme.grain}`} />
                      <div className="absolute inset-[6px] rounded-[11px] border border-white/35" />
                      <div className="relative flex h-full items-center justify-center p-[clamp(0.35rem,6%,0.65rem)] text-white">
                        <span
                          className="font-serif font-semibold tracking-[0.04em] drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]"
                          style={{ fontSize: isDoubleMode ? 'clamp(1rem, 9vw, 1.7rem)' : 'clamp(1.55rem, 14vw, 2.5rem)' }}
                        >
                          {rankLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          {status === 'finished' ? (
            <div className="mt-4 rounded-2xl border border-zinc-200/70 bg-white/70 p-4 text-sm text-zinc-700 dark:border-zinc-800/70 dark:bg-zinc-950/50 dark:text-zinc-200">
              {winner === 'player'
                ? `你以 ${playerPairs}:${computerPairs} 赢下了这盘 ${getMemoryModeTitle(mode)}。`
                : winner === 'computer'
                  ? `电脑以 ${computerPairs}:${playerPairs} 获胜，再来一局试试记忆力。`
                  : `这盘双方 ${playerPairs}:${computerPairs} 战平。`}
            </div>
          ) : null}
        </div>
      </div>
      )}
    </section>
  )
}
