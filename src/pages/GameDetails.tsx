import { ChevronLeft, Gamepad2, Trophy } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { TicTacToeCard, DinoJumpCard } from './Games'
import { Game2048Card, MemoryMatchCard, MinesweeperCard } from './games/ArcadeCards'
import { StockfishChessCard } from './games/StockfishChessCard'
import { GameCover, LeaderboardCard, useGameHub } from './games/shared'

function GameDetailLayout({
  title,
  desc,
  tone,
  badge,
  statTitle,
  statValue,
  statIcon,
  children,
}: {
  title: string
  desc: string
  tone: 'rose' | 'emerald' | 'amber' | 'sky' | 'lime' | 'violet'
  badge: string
  statTitle: string
  statValue: string
  statIcon: ReactNode
  children: ReactNode
}) {
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-zinc-200/70 bg-white/80 p-6 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-3">
            <Link
              to="/games"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              <ChevronLeft className="h-4 w-4" />
              返回小游戏中心
            </Link>
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200/70 bg-white/70 px-3 py-1 text-xs text-zinc-600 dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:text-zinc-300">
                <Gamepad2 className="h-3.5 w-3.5" />
                独立游戏页
              </div>
              <h1 className="mt-3 font-['Fraunces'] text-3xl font-semibold tracking-tight">{title}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-500 dark:text-zinc-400">{desc}</p>
            </div>
          </div>

          <div className="w-full max-w-xs">
            <GameCover to="/games" title={title} desc={desc} badge={badge} tone={tone}>
              <div className="pointer-events-none absolute inset-0 opacity-20" />
            </GameCover>
          </div>
        </div>

        <div className="mt-5 max-w-sm">
          <LeaderboardCard title={statTitle} value={statValue} icon={statIcon} />
        </div>
      </section>

      {children}
    </div>
  )
}

export function TicTacToePage() {
  const { hub, leaderboard } = useGameHub()
  return (
    <GameDetailLayout
      title="井字棋"
      desc="单独进入井字棋页面，支持双人对战、人机模式和难度选择。"
      tone="rose"
      badge="脑力对决"
      statTitle="井字棋胜场"
      statValue={`${leaderboard.ticTacToeWins} 场`}
      statIcon={<Trophy className="h-4 w-4" />}
    >
      <TicTacToeCard hub={hub} />
    </GameDetailLayout>
  )
}

export function DinoJumpPage() {
  const { hub, leaderboard } = useGameHub()
  return (
    <GameDetailLayout
      title="小恐龙 Jump"
      desc="单独进入小恐龙页面，支持二段跳、昼夜切换、暂停与触控按钮。"
      tone="emerald"
      badge="反应挑战"
      statTitle="恐龙最高分"
      statValue={String(leaderboard.dinoBest)}
      statIcon={<Trophy className="h-4 w-4" />}
    >
      <DinoJumpCard hub={hub} />
    </GameDetailLayout>
  )
}

export function Game2048Page() {
  const { hub, leaderboard } = useGameHub()
  return (
    <GameDetailLayout
      title="2048"
      desc="单独进入 2048 页面，专注冲击更高方块。"
      tone="amber"
      badge="数字策略"
      statTitle="2048 最高块"
      statValue={leaderboard.tile2048Best ? String(leaderboard.tile2048Best) : '暂无'}
      statIcon={<Trophy className="h-4 w-4" />}
    >
      <Game2048Card hub={hub} />
    </GameDetailLayout>
  )
}

export function MinesweeperPage() {
  const { hub, leaderboard } = useGameHub()
  return (
    <GameDetailLayout
      title="扫雷"
      desc="单独进入扫雷页面，支持揭开、插旗与计时。"
      tone="sky"
      badge="经典益智"
      statTitle="扫雷最快"
      statValue={leaderboard.minesweeperBestSeconds == null ? '暂无' : `${leaderboard.minesweeperBestSeconds}s`}
      statIcon={<Trophy className="h-4 w-4" />}
    >
      <MinesweeperCard hub={hub} />
    </GameDetailLayout>
  )
}

export function MemoryPage() {
  const { hub, leaderboard } = useGameHub()
  return (
    <GameDetailLayout
      title="神经衰弱"
      desc="单独进入神经衰弱页面，可在普通版与双重版之间切换，和电脑比拼记忆力。"
      tone="lime"
      badge="记忆翻牌"
      statTitle="神经衰弱胜局"
      statValue={`${leaderboard.memoryWins} 场`}
      statIcon={<Trophy className="h-4 w-4" />}
    >
      <MemoryMatchCard hub={hub} />
    </GameDetailLayout>
  )
}

export function ChessPage() {
  const { hub, leaderboard } = useGameHub()
  return (
    <GameDetailLayout
      title="国际象棋"
      desc="单独进入国际象棋页面，默认直接显示棋盘，可在站内与 Stockfish 对弈并复盘。"
      tone="violet"
      badge="本地引擎"
      statTitle="国际象棋胜场"
      statValue={`${leaderboard.chessWins} 场`}
      statIcon={<Trophy className="h-4 w-4" />}
    >
      <StockfishChessCard hub={hub} />
    </GameDetailLayout>
  )
}
