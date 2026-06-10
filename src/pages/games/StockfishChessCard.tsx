import { Chess } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { BrainCircuit, Play, RotateCcw, Shield, Swords, Trophy, Users } from 'lucide-react'
import { GameHeader, StatPill, type GameHubActions } from './shared'
import { formatHeartbeatTime, useOnlineGame } from './useOnlineGame'

type ChessColor = 'white' | 'black'
type PromotionPiece = 'q' | 'r' | 'b' | 'n'
type ReviewTag = 'brilliant' | 'great' | 'best' | 'mistake' | 'blunder'
type GameStatus = 'idle' | 'playing' | 'mate' | 'draw' | 'stalemate' | 'repetition' | 'insufficient' | 'resigned' | 'timeout'
type MoveCandidate = {
  color: 'w' | 'b'
  from: string
  to: string
  san: string
  flags: string
  piece: string
  captured?: string
  promotion?: string
}
type MoveReview = {
  ply: number
  uci: string
  san: string
  color: ChessColor
  from: string
  to: string
  promotion?: string
  tag: ReviewTag
  symbol: '!!' | '!' | '√' | '?' | '??'
  label: string
  explanation: string
}
type MoveRecord = Omit<MoveReview, 'tag' | 'symbol' | 'label' | 'explanation'>
type EngineScore = {
  type: 'cp' | 'mate'
  value: number
}
type StockfishResult = {
  bestMove: string | null
  score: EngineScore | null
  pv: string[]
}
type LiveAnalysisState = {
  loading: boolean
  bestMove: string | null
  score: EngineScore | null
  pv: string[]
  error: string | null
}
type ReviewProgress = {
  loading: boolean
  progress: number
  total: number
  error: string | null
}
type PendingEngineRequest = {
  resolve: (result: StockfishResult) => void
  reject: (error: Error) => void
  score: EngineScore | null
  pv: string[]
}
type LocalGameSummary = {
  status: GameStatus
  winner: ChessColor | null
}

const STOCKFISH_WORKER_URL = '/stockfish/stockfish-17.1-lite-single-03e3232.js'

const REVIEW_BADGE_STYLES: Record<ReviewTag, string> = {
  brilliant: 'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-900/40 dark:bg-violet-950/30 dark:text-violet-200',
  great: 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-200',
  best: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-200',
  mistake: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200',
  blunder: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200',
}

const REVIEW_LABELS: Record<ReviewTag, { symbol: MoveReview['symbol']; label: string }> = {
  brilliant: { symbol: '!!', label: '妙棋' },
  great: { symbol: '!', label: '好棋' },
  best: { symbol: '√', label: '正招' },
  mistake: { symbol: '?', label: '失误' },
  blunder: { symbol: '??', label: '错棋' },
}

function parseMoves(moves: string) {
  return moves.trim().split(/\s+/).filter(Boolean)
}

function uciToMove(uci: string) {
  return {
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci[4] : undefined,
  }
}

function applyUciMoves(moves: string) {
  const chess = new Chess()
  for (const move of parseMoves(moves)) {
    chess.move(uciToMove(move) as never)
  }
  return chess
}

function buildChessAtPly(moves: string, plyCount: number) {
  const chess = new Chess()
  for (const move of parseMoves(moves).slice(0, plyCount)) {
    chess.move(uciToMove(move) as never)
  }
  return chess
}

function pieceGlyph(piece: { color: 'w' | 'b'; type: string } | null | undefined) {
  if (!piece) return ''
  const key = `${piece.color}${piece.type}`
  const map: Record<string, string> = {
    wp: '♙',
    wn: '♘',
    wb: '♗',
    wr: '♖',
    wq: '♕',
    wk: '♔',
    bp: '♟',
    bn: '♞',
    bb: '♝',
    br: '♜',
    bq: '♛',
    bk: '♚',
  }
  return map[key] ?? ''
}

function ChessPieceIcon({
  piece,
  className = '',
}: {
  piece: { color: 'w' | 'b'; type: string } | null | undefined
  className?: string
}) {
  if (!piece) return null

  const glyph = pieceGlyph(piece)
  const fill = piece.color === 'w' ? '#ffffff' : '#111111'
  const stroke = piece.color === 'w' ? '#111111' : '#ffffff'

  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <text
        x="50"
        y="57"
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize="76"
        fontFamily="Georgia, 'Times New Roman', serif"
        fill={fill}
        stroke={stroke}
        strokeWidth="5"
        paintOrder="stroke"
        strokeLinejoin="round"
      >
        {glyph}
      </text>
    </svg>
  )
}

function promotionPieceName(piece: PromotionPiece) {
  const map: Record<PromotionPiece, string> = {
    q: '后',
    r: '车',
    b: '象',
    n: '马',
  }
  return map[piece]
}

function formatClock(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function parseEngineScore(line: string) {
  const match = line.match(/\bscore (cp|mate) (-?\d+)/)
  if (!match) return null
  return {
    type: match[1] as 'cp' | 'mate',
    value: Number(match[2]),
  } satisfies EngineScore
}

function parsePrincipalVariation(line: string) {
  const match = line.match(/\bpv (.+)$/)
  return match ? match[1].trim().split(/\s+/).filter(Boolean) : []
}

function engineScoreToCp(score: EngineScore | null) {
  if (!score) return null
  if (score.type === 'cp') return score.value
  if (score.value > 0) return 100000 - score.value * 1000
  return -100000 - score.value * 1000
}

function scoreToWhiteCp(score: EngineScore | null, turn: 'w' | 'b') {
  const cp = engineScoreToCp(score)
  if (cp == null) return null
  return turn === 'w' ? cp : -cp
}

function formatEngineScore(score: EngineScore | null, turn: 'w' | 'b') {
  if (!score) return '--'
  const perspective = turn === 'w' ? 1 : -1
  if (score.type === 'mate') {
    const mate = score.value * perspective
    return mate > 0 ? `M${mate}` : `-M${Math.abs(mate)}`
  }

  const cp = (score.value * perspective) / 100
  const prefix = cp > 0 ? '+' : ''
  return `${prefix}${cp.toFixed(1)}`
}

function whiteWinRateFromCp(whiteCp: number | null) {
  if (whiteCp == null) return 50
  const clamped = Math.max(-1200, Math.min(1200, whiteCp))
  return 100 / (1 + Math.exp(-clamped / 220))
}

function explainByTag(tag: ReviewTag, deltaCp: number, bestMove: string | null, chosen: MoveCandidate) {
  const deltaPawns = (Math.abs(deltaCp) / 100).toFixed(2)

  if (tag === 'brilliant') {
    return bestMove === `${chosen.from}${chosen.to}${chosen.promotion ?? ''}`
      ? 'Stockfish 认为这步几乎就是最强着，而且具备明显战术价值，因此标为妙棋。'
      : 'Stockfish 认为这步在当前深度下依然极强，因此标为妙棋。'
  }
  if (tag === 'great') {
    return 'Stockfish 认为这步是高质量强手，和最优解非常接近。'
  }
  if (tag === 'best') {
    return `Stockfish 判断这步基本正确，和最优着法差距约 ${deltaPawns} 兵。`
  }
  if (tag === 'mistake') {
    return `Stockfish 判断这步有明显偏差，和最优着法差距约 ${deltaPawns} 兵。`
  }
  return `Stockfish 判断这步导致局面显著恶化，和最优着法差距约 ${deltaPawns} 兵。`
}

function classifyWithStockfish(best: StockfishResult, chosenResult: StockfishResult, chosen: MoveCandidate) {
  const chosenUci = `${chosen.from}${chosen.to}${chosen.promotion ?? ''}`
  const bestCp = engineScoreToCp(best.score) ?? 0
  const chosenCp = engineScoreToCp(chosenResult.score) ?? bestCp
  const deltaCp = bestCp - chosenCp
  const isExactBest = best.bestMove === chosenUci
  const isForcing = chosen.san.includes('+') || chosen.san.includes('#') || Boolean(chosen.captured) || Boolean(chosen.promotion)

  let tag: ReviewTag
  if ((chosenResult.score?.type === 'mate' && chosenResult.score.value > 0) || (isExactBest && isForcing && deltaCp <= 8)) {
    tag = 'brilliant'
  } else if (isExactBest && deltaCp <= 20) {
    tag = 'great'
  } else if (deltaCp <= 60) {
    tag = 'best'
  } else if (deltaCp <= 180) {
    tag = 'mistake'
  } else {
    tag = 'blunder'
  }

  return {
    tag,
    symbol: REVIEW_LABELS[tag].symbol,
    label: REVIEW_LABELS[tag].label,
    explanation: explainByTag(tag, deltaCp, best.bestMove, chosen),
  }
}

function resolveChessSummary(chess: Chess, movedBy: 'w' | 'b'): LocalGameSummary {
  if (chess.isCheckmate()) {
    return {
      status: 'mate',
      winner: movedBy === 'w' ? 'white' : 'black',
    }
  }
  if (chess.isStalemate()) return { status: 'stalemate', winner: null }
  if (chess.isThreefoldRepetition()) return { status: 'repetition', winner: null }
  if (chess.isInsufficientMaterial()) return { status: 'insufficient', winner: null }
  if (chess.isDraw()) return { status: 'draw', winner: null }
  return { status: 'playing', winner: null }
}

function statusText(status: GameStatus, winner: ChessColor | null) {
  if (status === 'playing') return '对局进行中'
  if (status === 'mate') return winner === 'white' ? '白方将死获胜' : '黑方将死获胜'
  if (status === 'timeout') return winner === 'white' ? '白方超时胜' : '黑方超时胜'
  if (status === 'resigned') return winner === 'white' ? '黑方认输' : '白方认输'
  if (status === 'stalemate') return '逼和'
  if (status === 'repetition') return '三次重复和棋'
  if (status === 'insufficient') return '子力不足和棋'
  if (status === 'draw') return '和棋'
  return '等待开始'
}

function skillFromLevel(level: number) {
  return [0, 3, 6, 9, 12, 15, 18, 20][Math.max(0, Math.min(7, level - 1))]
}

function thinkTimeFromSettings(level: number, minutes: number) {
  return Math.max(250, Math.min(2800, 220 + level * 140 + minutes * 30))
}

async function ensureEngineReady(
  workerRef: MutableRefObject<Worker | null>,
  readyPromiseRef: MutableRefObject<Promise<void> | null>,
  requestRef: MutableRefObject<PendingEngineRequest | null>,
  label: string,
) {
  if (readyPromiseRef.current) return readyPromiseRef.current

  readyPromiseRef.current = new Promise<void>((resolve, reject) => {
    const worker = new Worker(STOCKFISH_WORKER_URL)
    workerRef.current = worker
    let phase: 'uci' | 'ready' | 'running' = 'uci'

    worker.onmessage = event => {
      const line = typeof event.data === 'string' ? event.data : String(event.data)

      if (phase === 'uci' && line === 'uciok') {
        worker.postMessage('setoption name Hash value 16')
        worker.postMessage('isready')
        phase = 'ready'
        return
      }

      if (phase === 'ready' && line === 'readyok') {
        phase = 'running'
        resolve()
        return
      }

      const request = requestRef.current
      if (!request) return

      if (line.startsWith('info ')) {
        const score = parseEngineScore(line)
        if (score) request.score = score
        const pv = parsePrincipalVariation(line)
        if (pv.length > 0) request.pv = pv
        return
      }

      if (line.startsWith('bestmove ')) {
        const match = line.match(/^bestmove\s+(\S+)/)
        requestRef.current = null
        request.resolve({
          bestMove: match && match[1] !== '(none)' ? match[1] : null,
          score: request.score,
          pv: request.pv,
        })
      }
    }

    worker.onerror = () => {
      reject(new Error(`${label} Worker 启动失败`))
    }

    worker.postMessage('uci')
  })

  return readyPromiseRef.current
}

function disposeEngine(
  workerRef: MutableRefObject<Worker | null>,
  readyPromiseRef: MutableRefObject<Promise<void> | null>,
  requestRef: MutableRefObject<PendingEngineRequest | null>,
) {
  workerRef.current?.terminate()
  workerRef.current = null
  readyPromiseRef.current = null
  requestRef.current = null
}

export function StockfishChessCard({ hub }: { hub: GameHubActions }) {
  const [opponentMode, setOpponentMode] = useState<'engine' | 'online'>('engine')
  const [engineLevel, setEngineLevel] = useState(4)
  const [minutes, setMinutes] = useState(5)
  const [increment, setIncrement] = useState(0)
  const [preferredColor, setPreferredColor] = useState<'white' | 'black' | 'random'>('random')
  const [playerColor, setPlayerColor] = useState<ChessColor>('white')
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null)
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string; options: MoveCandidate[] } | null>(null)
  const [moveUcis, setMoveUcis] = useState<string[]>([])
  const [status, setStatus] = useState<GameStatus>('idle')
  const [winner, setWinner] = useState<ChessColor | null>(null)
  const [whiteClockMs, setWhiteClockMs] = useState(minutes * 60 * 1000)
  const [blackClockMs, setBlackClockMs] = useState(minutes * 60 * 1000)
  const [engineThinking, setEngineThinking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reviewOpened, setReviewOpened] = useState(false)
  const [reviewPly, setReviewPly] = useState<number | null>(null)
  const [moveReviews, setMoveReviews] = useState<MoveReview[]>([])
  const [reviewProgress, setReviewProgress] = useState<ReviewProgress>({
    loading: false,
    progress: 0,
    total: 0,
    error: null,
  })
  const [liveAnalysis, setLiveAnalysis] = useState<LiveAnalysisState>({
    loading: false,
    bestMove: null,
    score: null,
    pv: [],
    error: null,
  })
  const online = useOnlineGame('chess', opponentMode === 'online')
  const [onlineSelectedSquare, setOnlineSelectedSquare] = useState<string | null>(null)
  const [onlinePendingPromotion, setOnlinePendingPromotion] = useState<{ from: string; to: string; options: MoveCandidate[] } | null>(null)

  const playWorkerRef = useRef<Worker | null>(null)
  const playReadyPromiseRef = useRef<Promise<void> | null>(null)
  const playRequestRef = useRef<PendingEngineRequest | null>(null)
  const analysisWorkerRef = useRef<Worker | null>(null)
  const analysisReadyPromiseRef = useRef<Promise<void> | null>(null)
  const analysisRequestRef = useRef<PendingEngineRequest | null>(null)
  const liveAnalysisWorkerRef = useRef<Worker | null>(null)
  const liveAnalysisReadyPromiseRef = useRef<Promise<void> | null>(null)
  const liveAnalysisRequestRef = useRef<PendingEngineRequest | null>(null)
  const recordedRef = useRef<string | null>(null)
  const onlineRecordedRef = useRef<string | null>(null)
  const clockTickRef = useRef<number | null>(null)
  const gameSeedRef = useRef(0)

  const moveString = useMemo(() => moveUcis.join(' '), [moveUcis])

  const liveChess = useMemo(() => {
    try {
      return applyUciMoves(moveString)
    } catch {
      return new Chess()
    }
  }, [moveString])

  const displayedChess = useMemo(() => {
    try {
      return buildChessAtPly(moveString, reviewPly ?? moveUcis.length)
    } catch {
      return new Chess()
    }
  }, [moveString, moveUcis.length, reviewPly])

  const boardRows = useMemo(() => {
    const files = playerColor === 'white' ? ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] : ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a']
    const ranks = playerColor === 'white' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8]
    return ranks.map(rank => files.map(file => `${file}${rank}`))
  }, [playerColor])

  const ensurePlayEngineReady = useCallback(() => {
    return ensureEngineReady(playWorkerRef, playReadyPromiseRef, playRequestRef, 'Stockfish 对弈')
  }, [])

  const ensureAnalysisEngineReady = useCallback(() => {
    return ensureEngineReady(analysisWorkerRef, analysisReadyPromiseRef, analysisRequestRef, 'Stockfish 复盘')
  }, [])

  const ensureLiveAnalysisEngineReady = useCallback(() => {
    return ensureEngineReady(liveAnalysisWorkerRef, liveAnalysisReadyPromiseRef, liveAnalysisRequestRef, 'Stockfish 局面分析')
  }, [])

  const searchWithEngine = useCallback(async (
    workerRef: MutableRefObject<Worker | null>,
    readyPromiseRef: MutableRefObject<Promise<void> | null>,
    requestRef: MutableRefObject<PendingEngineRequest | null>,
    fen: string,
    goCommand: string,
    beforeGo?: (worker: Worker) => void,
  ) => {
    await ensureEngineReady(workerRef, readyPromiseRef, requestRef, 'Stockfish')
    const worker = workerRef.current
    if (!worker) throw new Error('Stockfish Worker 不可用')
    if (requestRef.current) throw new Error('Stockfish 正在忙，请稍后再试')

    return new Promise<StockfishResult>((resolve, reject) => {
      requestRef.current = {
        resolve,
        reject,
        score: null,
        pv: [],
      }

      worker.postMessage(`position fen ${fen}`)
      beforeGo?.(worker)
      worker.postMessage(goCommand)
    })
  }, [])

  const searchBestMove = useCallback(async (fen: string) => {
    const thinkTime = thinkTimeFromSettings(engineLevel, minutes)
    return searchWithEngine(
      playWorkerRef,
      playReadyPromiseRef,
      playRequestRef,
      fen,
      `go movetime ${thinkTime}`,
      worker => {
        worker.postMessage(`setoption name Skill Level value ${skillFromLevel(engineLevel)}`)
      },
    )
  }, [engineLevel, minutes, searchWithEngine])

  const analyzePosition = useCallback(async (fen: string, searchMove?: string) => {
    await ensureAnalysisEngineReady()
    return searchWithEngine(
      analysisWorkerRef,
      analysisReadyPromiseRef,
      analysisRequestRef,
      fen,
      `go movetime 140${searchMove ? ` searchmoves ${searchMove}` : ''}`,
      worker => {
        worker.postMessage('setoption name UCI_AnalyseMode value true')
      },
    )
  }, [ensureAnalysisEngineReady, searchWithEngine])

  const analyzeDisplayedPosition = useCallback(async (fen: string) => {
    await ensureLiveAnalysisEngineReady()
    return searchWithEngine(
      liveAnalysisWorkerRef,
      liveAnalysisReadyPromiseRef,
      liveAnalysisRequestRef,
      fen,
      'go movetime 180',
      worker => {
        worker.postMessage('setoption name UCI_AnalyseMode value true')
      },
    )
  }, [ensureLiveAnalysisEngineReady, searchWithEngine])

  const resetLocalGame = useCallback((nextPlayerColor?: ChessColor) => {
    const actualColor = nextPlayerColor ?? playerColor
    gameSeedRef.current += 1
    recordedRef.current = null
    setPlayerColor(actualColor)
    setSelectedSquare(null)
    setPendingPromotion(null)
    setMoveUcis([])
    setStatus('playing')
    setWinner(null)
    setReviewOpened(false)
    setReviewPly(null)
    setWhiteClockMs(minutes * 60 * 1000)
    setBlackClockMs(minutes * 60 * 1000)
    setEngineThinking(false)
    setError(null)
    setMoveReviews([])
    setReviewProgress({ loading: false, progress: 0, total: 0, error: null })
    clockTickRef.current = performance.now()
  }, [minutes, playerColor])

  const startGame = () => {
    const actualColor =
      preferredColor === 'random'
        ? Math.random() > 0.5
          ? 'white'
          : 'black'
        : preferredColor

    disposeEngine(playWorkerRef, playReadyPromiseRef, playRequestRef)
    disposeEngine(analysisWorkerRef, analysisReadyPromiseRef, analysisRequestRef)
    disposeEngine(liveAnalysisWorkerRef, liveAnalysisReadyPromiseRef, liveAnalysisRequestRef)
    resetLocalGame(actualColor)
  }

  const resign = () => {
    if (status !== 'playing') return
    setStatus('resigned')
    setWinner(playerColor === 'white' ? 'black' : 'white')
    setEngineThinking(false)
  }

  const selectedMoves = useMemo(() => {
    if (!selectedSquare || reviewPly !== null || status !== 'playing') return []
    return liveChess.moves({ square: selectedSquare as never, verbose: true }) as MoveCandidate[]
  }, [liveChess, reviewPly, selectedSquare, status])

  const selectedTargets = useMemo(() => {
    const map = new Map<string, MoveCandidate[]>()
    for (const move of selectedMoves) {
      const list = map.get(move.to) ?? []
      list.push(move)
      map.set(move.to, list)
    }
    return map
  }, [selectedMoves])

  const playerTurnChar = playerColor === 'white' ? 'w' : 'b'
  const engineTurnChar = playerColor === 'white' ? 'b' : 'w'
  const isPlayerTurn = liveChess.turn() === playerTurnChar
  const isReviewMode = reviewPly !== null
  const reviewMove = reviewPly && reviewPly > 0 ? moveReviews[reviewPly - 1] : null
  const latestMove = moveUcis.length > 0 ? uciToMove(moveUcis[moveUcis.length - 1]) : null
  const activeMove = reviewMove ?? latestMove
  const canInteractBoard = status === 'playing' && !engineThinking && !isReviewMode && isPlayerTurn
  const displayedTurn = displayedChess.turn()
  const displayedWhiteCp = scoreToWhiteCp(liveAnalysis.score, displayedTurn)
  const displayedWinRate = whiteWinRateFromCp(displayedWhiteCp)
  const arrowMove = liveAnalysis.bestMove ? uciToMove(liveAnalysis.bestMove) : null

  const squarePositions = useMemo(() => {
    const map = new Map<string, { row: number; col: number }>()
    boardRows.forEach((row, rowIndex) => {
      row.forEach((square, colIndex) => {
        map.set(square, { row: rowIndex, col: colIndex })
      })
    })
    return map
  }, [boardRows])

  const arrowGeometry = useMemo(() => {
    if (!arrowMove) return null
    const from = squarePositions.get(arrowMove.from)
    const to = squarePositions.get(arrowMove.to)
    if (!from || !to) return null

    const cellSize = 100 / 8
    return {
      x1: `${from.col * cellSize + cellSize / 2}%`,
      y1: `${from.row * cellSize + cellSize / 2}%`,
      x2: `${to.col * cellSize + cellSize / 2}%`,
      y2: `${to.row * cellSize + cellSize / 2}%`,
    }
  }, [arrowMove, squarePositions])

  const commitMoveResult = useCallback((move: MoveCandidate, mover: 'w' | 'b', nextMoveUcis: string[]) => {
    const after = applyUciMoves(nextMoveUcis.join(' '))
    const summary = resolveChessSummary(after, mover)
    setMoveUcis(nextMoveUcis)
    if (mover === 'w') {
      setWhiteClockMs(prev => prev + increment * 1000)
    } else {
      setBlackClockMs(prev => prev + increment * 1000)
    }
    setStatus(summary.status)
    setWinner(summary.winner)
    setSelectedSquare(null)
    setPendingPromotion(null)
    setReviewPly(null)
    return summary
  }, [increment])

  const submitMove = async (move: MoveCandidate) => {
    const uci = `${move.from}${move.to}${move.promotion ?? ''}`
    commitMoveResult(move, move.color, [...moveUcis, uci])
  }

  const handleSquareClick = async (square: string) => {
    if (!canInteractBoard) return

    const piece = liveChess.get(square as never) as { color: 'w' | 'b'; type: string } | null
    if (selectedSquare && selectedTargets.has(square)) {
      const options = selectedTargets.get(square) ?? []
      if (options.length > 1) {
        setPendingPromotion({ from: selectedSquare, to: square, options })
      } else if (options[0]) {
        await submitMove(options[0])
      }
      return
    }

    if (piece && piece.color === playerTurnChar) {
      if (selectedSquare === square) {
        setSelectedSquare(null)
        setPendingPromotion(null)
        return
      }
      setSelectedSquare(square)
      setPendingPromotion(null)
      return
    }

    setSelectedSquare(null)
    setPendingPromotion(null)
  }

  useEffect(() => {
    if (status !== 'playing') {
      clockTickRef.current = null
      return
    }

    const timer = window.setInterval(() => {
      const now = performance.now()
      const previous = clockTickRef.current ?? now
      const delta = now - previous
      clockTickRef.current = now

      if (liveChess.turn() === 'w') {
        setWhiteClockMs(prev => {
          const next = prev - delta
          if (next <= 0) {
            window.clearInterval(timer)
            setStatus('timeout')
            setWinner('black')
            setEngineThinking(false)
            return 0
          }
          return next
        })
      } else {
        setBlackClockMs(prev => {
          const next = prev - delta
          if (next <= 0) {
            window.clearInterval(timer)
            setStatus('timeout')
            setWinner('white')
            setEngineThinking(false)
            return 0
          }
          return next
        })
      }
    }, 200)

    return () => window.clearInterval(timer)
  }, [liveChess, status])

  useEffect(() => {
    if (status !== 'playing' || liveChess.turn() !== engineTurnChar || engineThinking || isReviewMode) return

    let cancelled = false
    setEngineThinking(true)

    void (async () => {
      try {
        const result = await searchBestMove(liveChess.fen())
        if (cancelled) return
        if (!result.bestMove) {
          setStatus('draw')
          setWinner(null)
          return
        }

        const engineMove = liveChess.move(uciToMove(result.bestMove) as never)
        if (!engineMove) {
          setError('Stockfish 返回了非法走子')
          return
        }

        const move: MoveCandidate = {
          color: engineMove.color,
          from: engineMove.from,
          to: engineMove.to,
          san: engineMove.san,
          flags: engineMove.flags,
          piece: engineMove.piece,
          captured: engineMove.captured,
          promotion: engineMove.promotion,
        }

        commitMoveResult(move, move.color, [...moveUcis, result.bestMove])
      } catch (engineError) {
        if (!cancelled) {
          setError(engineError instanceof Error ? engineError.message : 'Stockfish 出招失败')
        }
      } finally {
        if (!cancelled) {
          setEngineThinking(false)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [commitMoveResult, engineTurnChar, isReviewMode, liveChess, moveUcis, searchBestMove, status])

  useEffect(() => {
    const gameToken = `${gameSeedRef.current}-${status}-${winner ?? 'draw'}`
    if (status === 'playing' || status === 'idle' || recordedRef.current === gameToken) return
    recordedRef.current = gameToken

    const outcome =
      winner == null
        ? '与 Stockfish 战平'
        : winner === playerColor
          ? '你击败了 Stockfish'
          : '你负于 Stockfish'

    hub.addRecord({
      gameKey: 'stockfish-chess',
      title: '国际象棋',
      outcome,
      detail: `等级 ${engineLevel} · ${minutes}+${increment} · ${statusText(status, winner)}`,
    })

    if (winner === playerColor) {
      hub.updateLeaderboard(prev => ({ ...prev, chessWins: prev.chessWins + 1 }))
    }
  }, [engineLevel, hub, increment, minutes, playerColor, status, winner])

  useEffect(() => {
    if (!reviewOpened) {
      setMoveReviews([])
      setReviewProgress({ loading: false, progress: 0, total: moveUcis.length, error: null })
      return
    }

    let cancelled = false
    const total = moveUcis.length

    if (total === 0) {
      setMoveReviews([])
      setReviewProgress({ loading: false, progress: 0, total: 0, error: null })
      return
    }

    setReviewProgress({ loading: true, progress: 0, total, error: null })

    void (async () => {
      try {
        await ensureAnalysisEngineReady()
        const chess = new Chess()
        const reviews: MoveReview[] = []

        for (let index = 0; index < moveUcis.length; index += 1) {
          if (cancelled) return
          const uci = moveUcis[index]
          const { from, to, promotion } = uciToMove(uci)
          const chosen = (chess.moves({ verbose: true }) as MoveCandidate[]).find(move =>
            move.from === from && move.to === to && (move.promotion ?? undefined) === promotion,
          )

          if (!chosen) continue

          const fen = chess.fen()
          const best = await analyzePosition(fen)
          const chosenResult = best.bestMove === uci ? best : await analyzePosition(fen, uci)
          const review = classifyWithStockfish(best, chosenResult, chosen)
          const played = chess.move({ from, to, promotion } as never)

          if (!played) continue

          reviews.push({
            ply: index + 1,
            uci,
            san: played.san,
            color: played.color === 'w' ? 'white' : 'black',
            from,
            to,
            promotion,
            ...review,
          })

          if (!cancelled) {
            setReviewProgress({ loading: true, progress: index + 1, total: moveUcis.length, error: null })
          }
        }

        if (!cancelled) {
          setMoveReviews(reviews)
          setReviewProgress({ loading: false, progress: moveUcis.length, total: moveUcis.length, error: null })
        }
      } catch (analysisError) {
        if (!cancelled) {
          setReviewProgress({
            loading: false,
            progress: 0,
            total,
            error: analysisError instanceof Error ? analysisError.message : 'Stockfish 复盘失败',
          })
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [analyzePosition, ensureAnalysisEngineReady, moveUcis, reviewOpened])

  useEffect(() => {
    if (!isReviewMode) {
      setLiveAnalysis({
        loading: false,
        bestMove: null,
        score: null,
        pv: [],
        error: null,
      })
      return
    }

    let cancelled = false
    const fen = displayedChess.fen()
    setLiveAnalysis(prev => ({
      ...prev,
      loading: true,
      error: null,
    }))

    void (async () => {
      try {
        const result = await analyzeDisplayedPosition(fen)
        if (cancelled) return
        setLiveAnalysis({
          loading: false,
          bestMove: result.bestMove,
          score: result.score,
          pv: result.pv,
          error: null,
        })
      } catch (analysisError) {
        if (!cancelled) {
          setLiveAnalysis({
            loading: false,
            bestMove: null,
            score: null,
            pv: [],
            error: analysisError instanceof Error ? analysisError.message : '局面分析失败',
          })
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [analyzeDisplayedPosition, displayedChess, isReviewMode])

  useEffect(() => {
    return () => {
      disposeEngine(playWorkerRef, playReadyPromiseRef, playRequestRef)
      disposeEngine(analysisWorkerRef, analysisReadyPromiseRef, analysisRequestRef)
      disposeEngine(liveAnalysisWorkerRef, liveAnalysisReadyPromiseRef, liveAnalysisRequestRef)
    }
  }, [])

  const moveRecords = useMemo(() => {
    const chess = new Chess()
    const records: MoveRecord[] = []

    for (let index = 0; index < moveUcis.length; index += 1) {
      const uci = moveUcis[index]
      const { from, to, promotion } = uciToMove(uci)
      const played = chess.move({ from, to, promotion } as never)
      if (!played) continue

      records.push({
        ply: index + 1,
        uci,
        san: played.san,
        color: played.color === 'w' ? 'white' : 'black',
        from,
        to,
        promotion,
      })
    }

    return records
  }, [moveUcis])

  const reviewByPly = useMemo(() => {
    return new Map(moveReviews.map(move => [move.ply, move]))
  }, [moveReviews])

  const movePairs = useMemo(() => {
    const rows: Array<{ number: number; white?: MoveRecord | MoveReview; black?: MoveRecord | MoveReview }> = []
    for (let index = 0; index < moveRecords.length; index += 2) {
      rows.push({
        number: Math.floor(index / 2) + 1,
        white: (reviewByPly.get(moveRecords[index].ply) ?? moveRecords[index]) as MoveReview,
        black: moveRecords[index + 1] ? ((reviewByPly.get(moveRecords[index + 1].ply) ?? moveRecords[index + 1]) as MoveReview) : undefined,
      })
    }
    return rows
  }, [moveRecords, reviewByPly])

  const canEnterReview = status !== 'idle' && status !== 'playing' && moveRecords.length > 0 && !reviewOpened
  const onlinePlayerColor = (online.activeRoom?.role === 'black' ? 'black' : 'white') as ChessColor
  const onlineMoveUcis = ((online.activeRoom?.state.moveUcis as string[] | undefined) ?? [])
  const onlineMoveString = useMemo(() => onlineMoveUcis.join(' '), [onlineMoveUcis])
  const onlineChess = useMemo(() => {
    try {
      return applyUciMoves(onlineMoveString)
    } catch {
      return new Chess()
    }
  }, [onlineMoveString])
  const onlineBoardRows = useMemo(() => {
    const color = onlinePlayerColor
    const files = color === 'white' ? ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] : ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a']
    const ranks = color === 'white' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8]
    return ranks.map(rank => files.map(file => `${file}${rank}`))
  }, [onlinePlayerColor])
  const onlineSelectedMoves = useMemo(() => {
    if (!onlineSelectedSquare || online.activeRoom?.status !== 'playing') return []
    return onlineChess.moves({ square: onlineSelectedSquare as never, verbose: true }) as MoveCandidate[]
  }, [online.activeRoom?.status, onlineChess, onlineSelectedSquare])
  const onlineTargets = useMemo(() => {
    const map = new Map<string, MoveCandidate[]>()
    for (const move of onlineSelectedMoves) {
      const list = map.get(move.to) ?? []
      list.push(move)
      map.set(move.to, list)
    }
    return map
  }, [onlineSelectedMoves])
  const onlineCanInteractBoard =
    online.activeRoom?.status === 'playing'
    && onlineChess.turn() === (onlinePlayerColor === 'white' ? 'w' : 'b')
  const onlineMoveRecords = useMemo(() => {
    const chess = new Chess()
    const records: MoveRecord[] = []
    for (let index = 0; index < onlineMoveUcis.length; index += 1) {
      const uci = onlineMoveUcis[index]
      const { from, to, promotion } = uciToMove(uci)
      const played = chess.move({ from, to, promotion } as never)
      if (!played) continue
      records.push({
        ply: index + 1,
        uci,
        san: played.san,
        color: played.color === 'w' ? 'white' : 'black',
        from,
        to,
        promotion,
      })
    }
    return records
  }, [onlineMoveUcis])

  useEffect(() => {
    setOnlineSelectedSquare(null)
    setOnlinePendingPromotion(null)
  }, [online.activeRoom?.id, online.activeRoom?.updatedAt])

  useEffect(() => {
    const room = online.activeRoom
    const winner = room?.state.winner as 'white' | 'black' | 'draw' | null | undefined
    if (opponentMode !== 'online' || !room || room.status !== 'finished' || !online.user || !winner) return
    const key = `${room.id}-${room.updatedAt}-${winner}`
    if (onlineRecordedRef.current === key) return
    onlineRecordedRef.current = key
    const won = winner !== 'draw' && winner === onlinePlayerColor
    hub.addRecord({
      gameKey: 'stockfish-chess',
      title: '国际象棋',
      outcome: winner === 'draw' ? '在线对战战平' : won ? '在线对战获胜' : '在线对战失利',
      detail: `${minutes}+${increment} · ${room.players.host.username} vs ${room.players.guest?.username ?? '等待加入'}`,
    })
    if (won) {
      hub.updateLeaderboard(prev => ({ ...prev, chessWins: prev.chessWins + 1 }))
    }
  }, [hub, increment, minutes, online.activeRoom, online.user, onlinePlayerColor, opponentMode])

  const submitOnlineMove = useCallback(async (move: MoveCandidate) => {
    if (!online.activeRoom) return
    const uci = `${move.from}${move.to}${move.promotion ?? ''}`
    await online.roomAction(online.activeRoom.id, 'move', { uci })
    setOnlineSelectedSquare(null)
    setOnlinePendingPromotion(null)
  }, [online])

  const handleOnlineSquareClick = useCallback(async (square: string) => {
    if (!onlineCanInteractBoard) return
    const playerTurnChar = onlinePlayerColor === 'white' ? 'w' : 'b'
    const piece = onlineChess.get(square as never) as { color: 'w' | 'b'; type: string } | null
    if (onlineSelectedSquare && onlineTargets.has(square)) {
      const options = onlineTargets.get(square) ?? []
      if (options.length > 1) {
        setOnlinePendingPromotion({ from: onlineSelectedSquare, to: square, options })
      } else if (options[0]) {
        await submitOnlineMove(options[0])
      }
      return
    }

    if (piece && piece.color === playerTurnChar) {
      if (onlineSelectedSquare === square) {
        setOnlineSelectedSquare(null)
        setOnlinePendingPromotion(null)
        return
      }
      setOnlineSelectedSquare(square)
      setOnlinePendingPromotion(null)
      return
    }

    setOnlineSelectedSquare(null)
    setOnlinePendingPromotion(null)
  }, [onlineCanInteractBoard, onlineChess, onlinePlayerColor, onlineSelectedSquare, onlineTargets, submitOnlineMove])

  if (opponentMode === 'online') {
    const onlineRoom = online.activeRoom
    const onlineWhiteClock = Number(onlineRoom?.state.whiteClockMs ?? minutes * 60 * 1000)
    const onlineBlackClock = Number(onlineRoom?.state.blackClockMs ?? minutes * 60 * 1000)
    const onlineWinner = (onlineRoom?.state.winner ?? null) as 'white' | 'black' | 'draw' | null
    const onlineStatusText = onlineWinner === 'draw'
      ? '对局结束，双方战平'
      : onlineWinner
        ? `对局结束，${onlineWinner === onlinePlayerColor ? '你获胜' : '对手获胜'}`
        : onlineCanInteractBoard
          ? '轮到你走子'
          : '等待对手走子'

    return (
      <section
        id="stockfish-chess"
        className="scroll-mt-24 rounded-3xl border border-zinc-200/70 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40"
      >
        <GameHeader title="国际象棋" badge="在线双人对战" desc="支持向当前在线玩家发起邀请或随机匹配。在线模式只保留双人棋局、计时、认输与棋谱记录。" tone="violet" />

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setOpponentMode('engine')}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm transition dark:border-zinc-800/70 dark:bg-zinc-950/40"
          >
            <BrainCircuit className="h-4 w-4" />
            Stockfish
          </button>
          <button
            type="button"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-900 px-3 text-sm text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <Users className="h-4 w-4" />
            在线对战
          </button>
        </div>

        <div className="mt-5 grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
          <div className="space-y-4 rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
            <div className="grid gap-3">
              <label className="grid gap-1 text-sm">
                <span className="text-zinc-600 dark:text-zinc-300">基础时间</span>
                <select value={minutes} onChange={event => setMinutes(Number(event.target.value))} className="h-10 rounded-xl border border-zinc-200/70 bg-white px-3 dark:border-zinc-800/70 dark:bg-zinc-950/40">
                  {[3, 5, 10, 15].map(value => <option key={value} value={value}>{value} 分钟</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                <span className="text-zinc-600 dark:text-zinc-300">每步增秒</span>
                <select value={increment} onChange={event => setIncrement(Number(event.target.value))} className="h-10 rounded-xl border border-zinc-200/70 bg-white px-3 dark:border-zinc-800/70 dark:bg-zinc-950/40">
                  {[0, 1, 2, 5].map(value => <option key={value} value={value}>+{value}</option>)}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!online.user || Boolean(online.activeRoom)}
                onClick={() => void (online.queueing ? online.cancelRandomMatch() : online.startRandomMatch({ minutes, increment }))}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-900 px-4 text-sm text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Swords className="h-4 w-4" />
                {online.queueing ? '取消匹配' : '随机匹配'}
              </button>
              {onlineRoom ? (
                <>
                  <button type="button" onClick={() => void online.roomAction(onlineRoom.id, 'restart')} className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-4 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/40">
                    <RotateCcw className="h-4 w-4" />
                    再来一局
                  </button>
                  <button type="button" onClick={() => void online.roomAction(onlineRoom.id, 'resign')} className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-4 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/40">
                    <Swords className="h-4 w-4" />
                    认输
                  </button>
                  <button type="button" onClick={() => void online.leaveRoom(onlineRoom.id)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-4 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/40">
                    离开房间
                  </button>
                </>
              ) : null}
            </div>

            {!online.user ? (
              <div className="rounded-xl border border-amber-200/70 bg-amber-50/80 p-3 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
                请先登录，再发起在线邀请或随机匹配。
              </div>
            ) : null}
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
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">{Number(invite.config.minutes ?? 5)}+{Number(invite.config.increment ?? 0)}</div>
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
              {online.onlineUsers.length > 0 ? online.onlineUsers.map(player => (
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
                    onClick={() => void online.sendInvite(player.id, { minutes, increment })}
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

          <div className="rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
            {onlineRoom ? (
              <>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold">在线棋盘</div>
                    <div className="text-sm text-zinc-500 dark:text-zinc-400">
                      {onlineStatusText} · 你执 {onlinePlayerColor === 'white' ? '白' : '黑'}
                    </div>
                  </div>
                </div>

                <div className="mb-3 flex items-center justify-between rounded-xl border border-zinc-200/70 bg-white/70 px-3 py-2 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/50">
                  <span>{onlinePlayerColor === 'white' ? '你（白方）' : onlineRoom.players.host.username}</span>
                  <span>{formatClock(onlineWhiteClock)}</span>
                </div>

                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
                  <div className="space-y-3">
                    <div className="grid grid-cols-8 overflow-hidden rounded-2xl border border-sky-300/80 shadow-[0_10px_30px_rgba(59,130,246,0.15)]">
                      <div className="relative col-span-8 grid grid-cols-8">
                        {onlineBoardRows.flatMap((row, rowIndex) =>
                          row.map((square, colIndex) => {
                            const piece = onlineChess.get(square as never) as { color: 'w' | 'b'; type: string } | null
                            const isDark = (rowIndex + colIndex) % 2 === 1
                            const isSelected = onlineSelectedSquare === square
                            const isTarget = onlineTargets.has(square)
                            return (
                              <button
                                key={square}
                                type="button"
                                disabled={!onlineCanInteractBoard}
                                onClick={() => void handleOnlineSquareClick(square)}
                                className={`relative flex aspect-square items-center justify-center text-3xl transition ${
                                  isSelected ? 'bg-violet-300/85' : isTarget ? 'bg-emerald-300/85' : isDark ? 'bg-sky-600' : 'bg-[#edf4ff]'
                                } ${onlineCanInteractBoard ? 'cursor-pointer' : 'cursor-default'}`}
                              >
                                <ChessPieceIcon piece={piece} className="h-[82%] w-[82%] drop-shadow-[0_2px_2px_rgba(15,23,42,0.28)]" />
                                <span className={`absolute left-1 top-1 text-[10px] ${isDark ? 'text-white/75' : 'text-sky-900/55'}`}>{square}</span>
                              </button>
                            )
                          }),
                        )}
                      </div>
                    </div>

                    {onlinePendingPromotion ? (
                      <div className="rounded-xl border border-violet-200/70 bg-violet-50/80 p-3 dark:border-violet-900/40 dark:bg-violet-950/20">
                        <div className="text-sm font-medium text-violet-700 dark:text-violet-200">请选择升变棋子</div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {onlinePendingPromotion.options.map(option => {
                            const promotion = (option.promotion ?? 'q') as PromotionPiece
                            return (
                              <button key={`${option.from}-${option.to}-${promotion}`} type="button" onClick={() => void submitOnlineMove(option)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-violet-200/70 bg-white px-3 text-sm text-violet-700 transition hover:bg-violet-100 dark:border-violet-900/40 dark:bg-zinc-950/50 dark:text-violet-200 dark:hover:bg-violet-950/40">
                                <ChessPieceIcon piece={{ color: onlinePlayerColor === 'white' ? 'w' : 'b', type: promotion }} className="h-6 w-6 shrink-0" />
                                升变为{promotionPieceName(promotion)}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ) : null}

                    <div className="mt-3 flex items-center justify-between rounded-xl border border-zinc-200/70 bg-white/70 px-3 py-2 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/50">
                      <span>{onlinePlayerColor === 'black' ? '你（黑方）' : onlineRoom.players.guest?.username ?? '对手（黑方）'}</span>
                      <span>{formatClock(onlineBlackClock)}</span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-3 dark:border-zinc-800/70 dark:bg-zinc-950/50">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div className="text-sm font-medium">棋谱记录</div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">共 {onlineMoveRecords.length} 手</div>
                      </div>
                      <div className="max-h-[430px] space-y-2 overflow-y-auto pr-1">
                        {onlineMoveRecords.length > 0 ? onlineMoveRecords.map(record => (
                          <div key={record.ply} className="flex items-center justify-between rounded-xl border border-zinc-200/70 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/40">
                            <span>{record.ply}. {record.san}</span>
                            <span className="text-xs text-zinc-500 dark:text-zinc-400">{record.uci}</span>
                          </div>
                        )) : (
                          <div className="rounded-xl border border-dashed border-zinc-300/70 p-3 text-sm text-zinc-500 dark:border-zinc-700/70 dark:text-zinc-400">
                            对局开始后，这里会记录完整棋谱。
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-300/70 p-4 text-sm text-zinc-500 dark:border-zinc-700/70 dark:text-zinc-400">
                还没有进入在线房间。你可以邀请当前在线玩家，或按当前时间设置进行随机匹配。
              </div>
            )}
          </div>
        </div>
      </section>
    )
  }

  return (
    <section
      id="stockfish-chess"
      className="scroll-mt-24 rounded-3xl border border-zinc-200/70 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40"
    >
      <GameHeader title="国际象棋" badge="站内 Stockfish 对弈" desc="完全在站内与 Stockfish 对战，棋谱记录、复盘和引擎应手都由本地引擎完成。" tone="violet" />

      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-900 px-3 text-sm text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          <BrainCircuit className="h-4 w-4" />
          Stockfish
        </button>
        <button
          type="button"
          onClick={() => setOpponentMode('online')}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:hover:bg-zinc-900"
        >
          <Users className="h-4 w-4" />
          在线对战
        </button>
      </div>

      <div className="mt-5 grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4 rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
          <div>
            <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">引擎状态</div>
            <div className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {engineThinking
                ? 'Stockfish 思考中…'
                : status === 'idle'
                  ? '等待开始新对局'
                  : reviewOpened && reviewProgress.loading
                    ? `复盘分析 ${reviewProgress.progress}/${reviewProgress.total}`
                    : canEnterReview
                      ? '对局结束，可进入复盘分析'
                    : '就绪'}
            </div>
          </div>

          <div className="grid gap-3">
            <label className="grid gap-1 text-sm">
              <span className="text-zinc-600 dark:text-zinc-300">引擎等级</span>
              <select value={engineLevel} onChange={event => setEngineLevel(Number(event.target.value))} className="h-10 rounded-xl border border-zinc-200/70 bg-white px-3 dark:border-zinc-800/70 dark:bg-zinc-950/40">
                {Array.from({ length: 8 }, (_, index) => index + 1).map(value => (
                  <option key={value} value={value}>{value} 级</option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 text-sm">
              <span className="text-zinc-600 dark:text-zinc-300">基础时间</span>
              <select value={minutes} onChange={event => setMinutes(Number(event.target.value))} className="h-10 rounded-xl border border-zinc-200/70 bg-white px-3 dark:border-zinc-800/70 dark:bg-zinc-950/40">
                {[3, 5, 10, 15].map(value => (
                  <option key={value} value={value}>{value} 分钟</option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 text-sm">
              <span className="text-zinc-600 dark:text-zinc-300">每步增秒</span>
              <select value={increment} onChange={event => setIncrement(Number(event.target.value))} className="h-10 rounded-xl border border-zinc-200/70 bg-white px-3 dark:border-zinc-800/70 dark:bg-zinc-950/40">
                {[0, 1, 2, 5].map(value => (
                  <option key={value} value={value}>+{value}</option>
                ))}
              </select>
            </label>

            <label className="grid gap-1 text-sm">
              <span className="text-zinc-600 dark:text-zinc-300">执子颜色</span>
              <select value={preferredColor} onChange={event => setPreferredColor(event.target.value as 'white' | 'black' | 'random')} className="h-10 rounded-xl border border-zinc-200/70 bg-white px-3 dark:border-zinc-800/70 dark:bg-zinc-950/40">
                <option value="random">随机</option>
                <option value="white">白方</option>
                <option value="black">黑方</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={startGame}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-900 px-4 text-sm text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Play className="h-4 w-4" />
              {status === 'idle' ? '开始对局' : '新对局'}
            </button>

            <button
              type="button"
              disabled={status !== 'playing'}
              onClick={resign}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-4 text-sm text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              <Swords className="h-4 w-4" />
              认输
            </button>

            <button
              type="button"
              onClick={() => {
                disposeEngine(playWorkerRef, playReadyPromiseRef, playRequestRef)
                disposeEngine(analysisWorkerRef, analysisReadyPromiseRef, analysisRequestRef)
                setStatus('idle')
                setWinner(null)
                setMoveUcis([])
                setReviewOpened(false)
                setSelectedSquare(null)
                setPendingPromotion(null)
                setReviewPly(null)
                setMoveReviews([])
                setReviewProgress({ loading: false, progress: 0, total: 0, error: null })
                setWhiteClockMs(minutes * 60 * 1000)
                setBlackClockMs(minutes * 60 * 1000)
                setEngineThinking(false)
                setError(null)
              }}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-4 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              <RotateCcw className="h-4 w-4" />
              清空棋局
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <StatPill icon={<BrainCircuit className="h-3.5 w-3.5" />} label={`等级 ${engineLevel}`} />
            <StatPill icon={<Shield className="h-3.5 w-3.5" />} label={`${minutes}+${increment}`} />
            <StatPill icon={<Trophy className="h-3.5 w-3.5" />} label={`胜场 ${hub.leaderboard.chessWins}`} />
          </div>

          {canEnterReview ? (
            <button
              type="button"
              onClick={() => {
                setReviewOpened(true)
                setReviewPly(moveRecords.length)
              }}
              className="inline-flex h-10 items-center justify-center rounded-xl bg-violet-600 px-4 text-sm text-white transition hover:bg-violet-500"
            >
              进入复盘
            </button>
          ) : null}

          {status === 'playing' ? (
            <div className="rounded-xl border border-zinc-200/70 bg-white/70 p-3 text-sm text-zinc-600 dark:border-zinc-800/70 dark:bg-zinc-950/50 dark:text-zinc-300">
              对局中仅记录棋谱，不显示复盘分析；对局结束后可进入复盘界面。
            </div>
          ) : null}

          {isReviewMode ? (
            <>
              <div className="rounded-xl border border-zinc-200/70 bg-white/70 p-3 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/50">
                <div className="mb-2 font-medium">复盘标记</div>
                <div className="flex flex-wrap gap-2">
                  {(['brilliant', 'great', 'best', 'mistake', 'blunder'] as ReviewTag[]).map(tag => (
                    <span key={tag} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${REVIEW_BADGE_STYLES[tag]}`}>
                      <span>{REVIEW_LABELS[tag].symbol}</span>
                      <span>{REVIEW_LABELS[tag].label}</span>
                    </span>
                  ))}
                </div>
                <div className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                  由站内 Stockfish Worker 直接分析生成，不再依赖外部棋服。
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/70 bg-white/70 p-3 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/50">
                <div className="mb-1 font-medium">当前局面分析</div>
                <div className="text-zinc-500 dark:text-zinc-400">
                  {liveAnalysis.loading
                    ? '正在更新最佳着与分数…'
                    : liveAnalysis.error
                      ? '分析失败'
                      : liveAnalysis.bestMove
                        ? `最佳着 ${liveAnalysis.bestMove}`
                        : '等待分析'}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full border border-zinc-200/70 px-2.5 py-1 dark:border-zinc-800/70">
                    分数 {formatEngineScore(liveAnalysis.score, displayedTurn)}
                  </span>
                  <span className="rounded-full border border-zinc-200/70 px-2.5 py-1 dark:border-zinc-800/70">
                    白方胜率 {displayedWinRate.toFixed(0)}%
                  </span>
                </div>
              </div>
            </>
          ) : null}

          {reviewOpened && reviewProgress.error ? (
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/80 p-3 text-sm text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
              Stockfish 复盘失败：{reviewProgress.error}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-xl border border-rose-200/70 bg-rose-50/80 p-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          ) : null}
          {isReviewMode && liveAnalysis.error ? (
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/80 p-3 text-sm text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
              局面分析失败：{liveAnalysis.error}
            </div>
          ) : null}
        </div>

        <div className="rounded-2xl border border-zinc-200/70 bg-zinc-50/80 p-4 dark:border-zinc-800/70 dark:bg-zinc-950/40">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-lg font-semibold">棋盘</div>
              <div className="text-sm text-zinc-500 dark:text-zinc-400">
                {isReviewMode
                  ? `复盘中 · 第 ${reviewPly} 手 / 共 ${moveRecords.length} 手`
                  : `${statusText(status, winner)} · 你执 ${playerColor === 'white' ? '白' : '黑'} 对阵 Stockfish`}
              </div>
            </div>
          </div>

          <div className="mb-3 flex items-center justify-between rounded-xl border border-zinc-200/70 bg-white/70 px-3 py-2 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/50">
            <span>{playerColor === 'white' ? '你（白方）' : 'Stockfish（白方）'}</span>
            <span>{formatClock(whiteClockMs)}</span>
          </div>

          <div className={`grid gap-4 ${isReviewMode ? 'xl:grid-cols-[36px_minmax(0,1fr)_300px]' : 'xl:grid-cols-[minmax(0,1fr)_300px]'}`}>
            {isReviewMode ? (
              <div className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200/70 bg-white/70 dark:border-zinc-800/70 dark:bg-zinc-950/50">
                <div
                  className="flex items-start justify-center bg-zinc-950 px-1 pt-2 text-[10px] font-semibold text-white dark:bg-zinc-50 dark:text-zinc-950"
                  style={{ height: `${displayedWinRate}%` }}
                >
                  {displayedWinRate >= 62 ? `${displayedWinRate.toFixed(0)}%` : ''}
                </div>
                <div
                  className="flex flex-1 items-end justify-center bg-zinc-100 px-1 pb-2 text-[10px] font-semibold text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                  style={{ height: `${100 - displayedWinRate}%` }}
                >
                  {displayedWinRate <= 38 ? `${(100 - displayedWinRate).toFixed(0)}%` : ''}
                </div>
              </div>
            ) : null}

            <div className="space-y-3">
              {isReviewMode ? (
                <div className="rounded-xl border border-zinc-200/70 bg-white/70 p-3 dark:border-zinc-800/70 dark:bg-zinc-950/50">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium">局面分数条</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">当前为复盘位置</div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-semibold">{formatEngineScore(liveAnalysis.score, displayedTurn)}</div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">对白方视角约 {displayedWhiteCp == null ? '--' : `${(displayedWhiteCp / 100).toFixed(1)}`}</div>
                    </div>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-zinc-900 transition-all dark:bg-zinc-100"
                      style={{ width: `${displayedWinRate}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                    <span>白方 {displayedWinRate.toFixed(0)}%</span>
                    <span>黑方 {(100 - displayedWinRate).toFixed(0)}%</span>
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-8 overflow-hidden rounded-2xl border border-sky-300/80 shadow-[0_10px_30px_rgba(59,130,246,0.15)]">
                <div className="relative col-span-8 grid grid-cols-8">
                  {boardRows.flatMap((row, rowIndex) =>
                    row.map((square, colIndex) => {
                      const piece = displayedChess.get(square as never) as { color: 'w' | 'b'; type: string } | null
                      const isDark = (rowIndex + colIndex) % 2 === 1
                      const isSelected = !isReviewMode && selectedSquare === square
                      const isTarget = !isReviewMode && selectedTargets.has(square)
                      const isLastMove = activeMove && (activeMove.from === square || activeMove.to === square)
                      const isBestFrom = isReviewMode && arrowMove?.from === square
                      const isBestTo = isReviewMode && arrowMove?.to === square

                      return (
                        <button
                          key={square}
                          type="button"
                          disabled={!canInteractBoard}
                          onClick={() => void handleSquareClick(square)}
                          className={`relative flex aspect-square items-center justify-center text-3xl transition ${
                            isSelected
                              ? 'bg-violet-300/85'
                              : isTarget
                                ? 'bg-emerald-300/85'
                                : isBestFrom
                                ? 'bg-emerald-300/85'
                                  : isBestTo
                                    ? 'bg-emerald-200/90'
                                    : isLastMove
                                      ? 'bg-amber-300/80'
                                      : isDark
                                        ? 'bg-sky-600'
                                        : 'bg-[#edf4ff]'
                          } ${canInteractBoard ? 'cursor-pointer' : 'cursor-default'}`}
                        >
                          <ChessPieceIcon piece={piece} className="h-[82%] w-[82%] drop-shadow-[0_2px_2px_rgba(15,23,42,0.28)]" />
                          <span className={`absolute left-1 top-1 text-[10px] ${isDark ? 'text-white/75' : 'text-sky-900/55'}`}>{square}</span>
                        </button>
                      )
                    }),
                  )}

                  {isReviewMode && arrowGeometry ? (
                    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                      <defs>
                        <marker id="best-move-arrowhead" markerWidth="6" markerHeight="6" refX="5.2" refY="3" orient="auto">
                          <path d="M0,0 L6,3 L0,6 Z" fill="rgb(34 197 94)" />
                        </marker>
                      </defs>
                      <line
                        x1={arrowGeometry.x1}
                        y1={arrowGeometry.y1}
                        x2={arrowGeometry.x2}
                        y2={arrowGeometry.y2}
                        stroke="rgb(34 197 94)"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        markerEnd="url(#best-move-arrowhead)"
                        opacity="0.9"
                      />
                    </svg>
                  ) : null}
                </div>
              </div>

              {pendingPromotion ? (
                <div className="rounded-xl border border-violet-200/70 bg-violet-50/80 p-3 dark:border-violet-900/40 dark:bg-violet-950/20">
                  <div className="text-sm font-medium text-violet-700 dark:text-violet-200">请选择升变棋子</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {pendingPromotion.options.map(option => {
                      const promotion = (option.promotion ?? 'q') as PromotionPiece

                      return (
                        <button
                          key={`${option.from}-${option.to}-${promotion}`}
                          type="button"
                          onClick={() => void submitMove(option)}
                          className="inline-flex h-10 items-center gap-2 rounded-xl border border-violet-200/70 bg-white px-3 text-sm text-violet-700 transition hover:bg-violet-100 dark:border-violet-900/40 dark:bg-zinc-950/50 dark:text-violet-200 dark:hover:bg-violet-950/40"
                        >
                          <ChessPieceIcon
                            piece={{ color: playerColor === 'white' ? 'w' : 'b', type: promotion }}
                            className="h-6 w-6 shrink-0"
                          />
                          升变为{promotionPieceName(promotion)}
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      onClick={() => setPendingPromotion(null)}
                      className="inline-flex h-10 items-center rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="mt-3 flex items-center justify-between rounded-xl border border-zinc-200/70 bg-white/70 px-3 py-2 text-sm dark:border-zinc-800/70 dark:bg-zinc-950/50">
                <span>{playerColor === 'black' ? '你（黑方）' : 'Stockfish（黑方）'}</span>
                <span>{formatClock(blackClockMs)}</span>
              </div>

              {isReviewMode ? (
                <div className="rounded-xl border border-zinc-200/70 bg-white/70 p-3 text-sm text-zinc-600 dark:border-zinc-800/70 dark:bg-zinc-950/50 dark:text-zinc-300">
                  {reviewPly === 0
                    ? '复盘起始局面。'
                    : reviewMove
                      ? `${reviewMove.label}${reviewMove.symbol}：${reviewMove.explanation}`
                      : '复盘中。'}
                  <div className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {liveAnalysis.bestMove
                      ? `最佳着箭头：${liveAnalysis.bestMove}${liveAnalysis.pv.length > 1 ? ` · 后续 ${liveAnalysis.pv.slice(0, 3).join(' ')}` : ''}`
                      : '等待最佳着分析…'}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="space-y-3">
              <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-3 dark:border-zinc-800/70 dark:bg-zinc-950/50">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="text-sm font-medium">{reviewOpened ? '棋谱与复盘' : '棋谱记录'}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    共 {moveRecords.length} 手
                  </div>
                </div>

                {reviewOpened ? (
                  <>
                    <div className="mb-3 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        disabled={!moveRecords.length}
                        onClick={() => setReviewPly(0)}
                        className="inline-flex h-9 items-center justify-center rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      >
                        开局
                      </button>
                      <button
                        type="button"
                        disabled={!moveRecords.length}
                        onClick={() => setReviewPly(prev => Math.max(0, (prev ?? moveRecords.length) - 1))}
                        className="inline-flex h-9 items-center justify-center rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      >
                        上一步
                      </button>
                      <button
                        type="button"
                        disabled={!moveRecords.length}
                        onClick={() => setReviewPly(prev => Math.min(moveRecords.length, (prev ?? moveRecords.length) + 1))}
                        className="inline-flex h-9 items-center justify-center rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      >
                        下一步
                      </button>
                    </div>

                    <div className="mb-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!moveRecords.length}
                        onClick={() => setReviewPly(moveRecords.length)}
                        className="inline-flex h-9 items-center justify-center rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      >
                        终局
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewOpened(false)
                          setReviewPly(null)
                        }}
                        className="inline-flex h-9 items-center justify-center rounded-xl bg-zinc-900 px-3 text-sm text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                      >
                        退出复盘
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="mb-3 rounded-xl border border-dashed border-zinc-300/70 p-3 text-sm text-zinc-500 dark:border-zinc-700/70 dark:text-zinc-400">
                    {status === 'playing'
                      ? '当前仅记录棋谱。对局结束后可点击“进入复盘”开始 Stockfish 分析。'
                      : moveRecords.length > 0
                        ? '对局已结束。点击左侧“进入复盘”即可开始分析这盘棋。'
                        : '开始一盘对局后，这里会先记录完整棋谱。'}
                  </div>
                )}

                <div className="max-h-[430px] space-y-2 overflow-y-auto pr-1">
                  {movePairs.length > 0 ? movePairs.map(row => (
                    <div key={row.number} className="grid grid-cols-[40px_1fr_1fr] gap-2">
                      <div className="flex items-center justify-center rounded-xl border border-zinc-200/70 bg-zinc-50 text-xs text-zinc-500 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-400">
                        {row.number}
                      </div>

                      {row.white ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (reviewOpened) setReviewPly(row.white?.ply ?? null)
                          }}
                          className={`rounded-xl border px-3 py-2 text-left transition ${
                            reviewOpened && reviewPly === row.white.ply
                              ? 'border-violet-300 bg-violet-50 dark:border-violet-900/40 dark:bg-violet-950/30'
                              : 'border-zinc-200/70 bg-white/80 hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:hover:bg-zinc-900'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">{row.white.san}</span>
                            {'tag' in row.white ? (
                              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] ${REVIEW_BADGE_STYLES[row.white.tag]}`}>
                                {row.white.symbol}
                              </span>
                            ) : null}
                          </div>
                          {'label' in row.white ? (
                            <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{row.white.label}</div>
                          ) : null}
                        </button>
                      ) : (
                        <div />
                      )}

                      {row.black ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (reviewOpened) setReviewPly(row.black?.ply ?? null)
                          }}
                          className={`rounded-xl border px-3 py-2 text-left transition ${
                            reviewOpened && reviewPly === row.black.ply
                              ? 'border-violet-300 bg-violet-50 dark:border-violet-900/40 dark:bg-violet-950/30'
                              : 'border-zinc-200/70 bg-white/80 hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:hover:bg-zinc-900'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">{row.black.san}</span>
                            {'tag' in row.black ? (
                              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] ${REVIEW_BADGE_STYLES[row.black.tag]}`}>
                                {row.black.symbol}
                              </span>
                            ) : null}
                          </div>
                          {'label' in row.black ? (
                            <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{row.black.label}</div>
                          ) : null}
                        </button>
                      ) : (
                        <div />
                      )}
                    </div>
                  )) : (
                    <div className="rounded-xl border border-dashed border-zinc-300/70 p-4 text-center text-sm text-zinc-500 dark:border-zinc-700/70 dark:text-zinc-400">
                      开始一盘对局后，这里会先记录棋谱；对局结束并进入复盘后，才会生成 Stockfish 分析标记。
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
