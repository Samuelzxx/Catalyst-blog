import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowBigDown,
  ArrowBigLeft,
  ArrowBigRight,
  ArrowBigUp,
  Bomb,
  Grid2X2,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  Zap,
} from 'lucide-react'
import { ActionButton, GameHeader, ModeButton, StatPill, type GameHubActions } from './shared'

type MoveDirection = 'up' | 'down' | 'left' | 'right'
type MineCell = {
  revealed: boolean
  mine: boolean
  flagged: boolean
  adjacent: number
}
type SnakePoint = { x: number; y: number }
type SnakeDirection = 'up' | 'down' | 'left' | 'right'

const GAME_2048_SIZE = 4
const MINES_ROWS = 8
const MINES_COLS = 8
const MINES_COUNT = 10
const SNAKE_GRID = 14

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

function randomSnakeFood(snake: SnakePoint[]) {
  const occupied = new Set(snake.map(point => `${point.x}:${point.y}`))
  const candidates: SnakePoint[] = []
  for (let y = 0; y < SNAKE_GRID; y += 1) {
    for (let x = 0; x < SNAKE_GRID; x += 1) {
      if (!occupied.has(`${x}:${y}`)) candidates.push({ x, y })
    }
  }
  return candidates[Math.floor(Math.random() * candidates.length)] ?? { x: 4, y: 4 }
}

function oppositeDirection(direction: SnakeDirection) {
  return direction === 'up'
    ? 'down'
    : direction === 'down'
      ? 'up'
      : direction === 'left'
        ? 'right'
        : 'left'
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

export function SnakeCard({ hub }: { hub: GameHubActions }) {
  const initialSnake: SnakePoint[] = [
    { x: 6, y: 7 },
    { x: 5, y: 7 },
    { x: 4, y: 7 },
  ]
  const [snake, setSnake] = useState<SnakePoint[]>(initialSnake)
  const [food, setFood] = useState<SnakePoint>(() => randomSnakeFood(initialSnake))
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState(false)
  const [gameOver, setGameOver] = useState(false)
  const [score, setScore] = useState(0)
  const directionRef = useRef<SnakeDirection>('right')
  const nextDirectionRef = useRef<SnakeDirection>('right')
  const snakeRef = useRef<SnakePoint[]>(initialSnake)
  const foodRef = useRef<SnakePoint>(food)
  const recordedRef = useRef(false)

  useEffect(() => {
    snakeRef.current = snake
  }, [snake])

  useEffect(() => {
    foodRef.current = food
  }, [food])

  const reset = () => {
    const base = [
      { x: 6, y: 7 },
      { x: 5, y: 7 },
      { x: 4, y: 7 },
    ]
    snakeRef.current = base
    setSnake(base)
    const nextFood = randomSnakeFood(base)
    foodRef.current = nextFood
    setFood(nextFood)
    setRunning(false)
    setPaused(false)
    setGameOver(false)
    setScore(0)
    directionRef.current = 'right'
    nextDirectionRef.current = 'right'
    recordedRef.current = false
  }

  const begin = () => {
    if (gameOver) reset()
    setRunning(true)
    setPaused(false)
  }

  const turn = (direction: SnakeDirection) => {
    if (direction === oppositeDirection(directionRef.current)) return
    nextDirectionRef.current = direction
    if (!running) begin()
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const map: Record<string, SnakeDirection | undefined> = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right',
      }
      const direction = map[event.key]
      if (!direction) return
      event.preventDefault()
      turn(direction)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!running || paused || gameOver) return
    const timer = window.setInterval(() => {
      const current = snakeRef.current
      const direction = nextDirectionRef.current
      directionRef.current = direction
      const head = current[0]
      const nextHead =
        direction === 'up'
          ? { x: head.x, y: head.y - 1 }
          : direction === 'down'
            ? { x: head.x, y: head.y + 1 }
            : direction === 'left'
              ? { x: head.x - 1, y: head.y }
              : { x: head.x + 1, y: head.y }

      const collision =
        nextHead.x < 0 ||
        nextHead.x >= SNAKE_GRID ||
        nextHead.y < 0 ||
        nextHead.y >= SNAKE_GRID ||
        current.some(part => part.x === nextHead.x && part.y === nextHead.y)

      if (collision) {
        setRunning(false)
        setGameOver(true)
        return
      }

      const ate = nextHead.x === foodRef.current.x && nextHead.y === foodRef.current.y
      const nextSnake = ate ? [nextHead, ...current] : [nextHead, ...current.slice(0, -1)]
      snakeRef.current = nextSnake
      setSnake(nextSnake)

      if (ate) {
        setScore(prev => {
          const next = prev + 1
          hub.updateLeaderboard(state => ({ ...state, snakeBest: Math.max(state.snakeBest, next) }))
          return next
        })
        const nextFood = randomSnakeFood(nextSnake)
        foodRef.current = nextFood
        setFood(nextFood)
      }
    }, 150)

    return () => window.clearInterval(timer)
  }, [gameOver, hub, paused, running])

  useEffect(() => {
    if (!gameOver || recordedRef.current) return
    recordedRef.current = true
    hub.addRecord({
      gameKey: 'snake',
      title: '贪吃蛇',
      outcome: `本局得分 ${score}`,
      detail: `蛇身长度 ${snake.length}`,
    })
  }, [gameOver, hub, score, snake.length])

  return (
    <section
      id="snake"
      className="scroll-mt-24 rounded-3xl border border-zinc-200/70 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40"
    >
      <GameHeader title="贪吃蛇" badge="街机怀旧" desc="支持方向键和移动端按钮，吃到越多果实分数越高。" tone="lime" />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <StatPill icon={<Zap className="h-3.5 w-3.5" />} label={`得分 ${score}`} />
          <StatPill icon={<Trophy className="h-3.5 w-3.5" />} label={`最好 ${hub.leaderboard.snakeBest}`} />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={begin}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            <Play className="h-4 w-4" />
            {running ? '继续前进' : '开始'}
          </button>
          <button
            type="button"
            onClick={() => setPaused(prev => !prev)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            <Play className="h-4 w-4" />
            {paused ? '继续' : '暂停'}
          </button>
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            <RotateCcw className="h-4 w-4" />
            重置
          </button>
        </div>
      </div>

      <div className="mt-5 rounded-3xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
        <div className="grid grid-cols-14 gap-1">
          {Array.from({ length: SNAKE_GRID * SNAKE_GRID }, (_, index) => {
            const x = index % SNAKE_GRID
            const y = Math.floor(index / SNAKE_GRID)
            const isHead = snake[0]?.x === x && snake[0]?.y === y
            const isBody = snake.some(part => part.x === x && part.y === y)
            const isFood = food.x === x && food.y === y

            return (
              <div
                key={index}
                className={`aspect-square rounded-[6px] border ${
                  isHead
                    ? 'border-lime-300 bg-lime-500 dark:border-lime-700 dark:bg-lime-400'
                    : isBody
                      ? 'border-lime-200 bg-lime-200 dark:border-lime-900/40 dark:bg-lime-900/50'
                      : isFood
                        ? 'border-rose-300 bg-rose-400 dark:border-rose-900/40 dark:bg-rose-500'
                        : 'border-zinc-200/70 bg-white/70 dark:border-zinc-800/70 dark:bg-zinc-950/40'
                }`}
              />
            )
          })}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 sm:max-w-[220px]">
          <div />
          <ActionButton onClick={() => turn('up')} label="上" icon={<ArrowBigUp className="h-4 w-4" />} />
          <div />
          <ActionButton onClick={() => turn('left')} label="左" icon={<ArrowBigLeft className="h-4 w-4" />} />
          <ActionButton onClick={() => turn('down')} label="下" icon={<ArrowBigDown className="h-4 w-4" />} />
          <ActionButton onClick={() => turn('right')} label="右" icon={<ArrowBigRight className="h-4 w-4" />} />
        </div>

        {gameOver ? (
          <div className="mt-4 rounded-2xl border border-zinc-200/70 bg-white/70 p-4 text-sm text-zinc-700 dark:border-zinc-800/70 dark:bg-zinc-950/50 dark:text-zinc-200">
            撞到了，当前得分 {score}。
          </div>
        ) : null}
      </div>
    </section>
  )
}
