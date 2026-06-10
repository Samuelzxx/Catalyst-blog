import type { ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

export type GameRecord = {
  id: string
  gameKey: string
  title: string
  outcome: string
  detail: string
  playedAt: string
}

export type LeaderboardState = {
  ticTacToeWins: number
  dinoBest: number
  tile2048Best: number
  minesweeperBestSeconds: number | null
  memoryWins: number
  chessWins: number
}

export type GameHubActions = {
  addRecord: (record: Omit<GameRecord, 'id' | 'playedAt'>) => void
  updateLeaderboard: (recipe: (prev: LeaderboardState) => LeaderboardState) => void
  leaderboard: LeaderboardState
}

export const RECENT_RECORDS_KEY = 'blog_games:recent_records'
export const LEADERBOARD_KEY = 'blog_games:leaderboard'

export const defaultLeaderboard: LeaderboardState = {
  ticTacToeWins: 0,
  dinoBest: 0,
  tile2048Best: 0,
  minesweeperBestSeconds: null,
  memoryWins: 0,
  chessWins: 0,
}

export function randomId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeStorage<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value))
}

export function useGameHub() {
  const [records, setRecords] = useState<GameRecord[]>(() => readStorage(RECENT_RECORDS_KEY, [] as GameRecord[]))
  const [leaderboard, setLeaderboard] = useState<LeaderboardState>(() => {
    const raw = readStorage(LEADERBOARD_KEY, {} as Partial<LeaderboardState> & { snakeBest?: number })
    return {
      ...defaultLeaderboard,
      ...raw,
      memoryWins: typeof raw.memoryWins === 'number' ? raw.memoryWins : 0,
    }
  })

  useEffect(() => {
    writeStorage(RECENT_RECORDS_KEY, records)
  }, [records])

  useEffect(() => {
    writeStorage(LEADERBOARD_KEY, leaderboard)
  }, [leaderboard])

  const addRecord = useCallback((record: Omit<GameRecord, 'id' | 'playedAt'>) => {
    setRecords(prev => [
      { ...record, id: randomId(), playedAt: new Date().toISOString() },
      ...prev,
    ].slice(0, 14))
  }, [])

  const updateLeaderboard = useCallback((recipe: (prev: LeaderboardState) => LeaderboardState) => {
    setLeaderboard(prev => recipe(prev))
  }, [])

  const hub = useMemo<GameHubActions>(() => ({ addRecord, updateLeaderboard, leaderboard }), [addRecord, updateLeaderboard, leaderboard])

  return { records, leaderboard, hub }
}

export function formatPlayedAt(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function GameHeader({
  title,
  badge,
  desc,
  tone,
}: {
  title: string
  badge: string
  desc: string
  tone: 'rose' | 'emerald' | 'amber' | 'sky' | 'lime' | 'violet'
}) {
  const toneClasses: Record<typeof tone, string> = {
    rose: 'bg-[radial-gradient(circle_at_top_right,rgba(244,63,94,0.16),transparent_38%),linear-gradient(135deg,rgba(255,255,255,0.94),rgba(244,244,245,0.92))] dark:bg-[radial-gradient(circle_at_top_right,rgba(244,63,94,0.2),transparent_38%),linear-gradient(135deg,rgba(39,39,42,0.95),rgba(9,9,11,0.98))]',
    emerald: 'bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_35%),linear-gradient(135deg,rgba(255,255,255,0.94),rgba(244,244,245,0.92))] dark:bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.2),transparent_35%),linear-gradient(135deg,rgba(39,39,42,0.95),rgba(9,9,11,0.98))]',
    amber: 'bg-[radial-gradient(circle_at_top_right,rgba(245,158,11,0.16),transparent_35%),linear-gradient(135deg,rgba(255,255,255,0.94),rgba(244,244,245,0.92))] dark:bg-[radial-gradient(circle_at_top_right,rgba(245,158,11,0.2),transparent_35%),linear-gradient(135deg,rgba(39,39,42,0.95),rgba(9,9,11,0.98))]',
    sky: 'bg-[radial-gradient(circle_at_top_right,rgba(14,165,233,0.16),transparent_35%),linear-gradient(135deg,rgba(255,255,255,0.94),rgba(244,244,245,0.92))] dark:bg-[radial-gradient(circle_at_top_right,rgba(14,165,233,0.2),transparent_35%),linear-gradient(135deg,rgba(39,39,42,0.95),rgba(9,9,11,0.98))]',
    lime: 'bg-[radial-gradient(circle_at_top_right,rgba(132,204,22,0.16),transparent_35%),linear-gradient(135deg,rgba(255,255,255,0.94),rgba(244,244,245,0.92))] dark:bg-[radial-gradient(circle_at_top_right,rgba(132,204,22,0.2),transparent_35%),linear-gradient(135deg,rgba(39,39,42,0.95),rgba(9,9,11,0.98))]',
    violet: 'bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.16),transparent_35%),linear-gradient(135deg,rgba(255,255,255,0.94),rgba(244,244,245,0.92))] dark:bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.2),transparent_35%),linear-gradient(135deg,rgba(39,39,42,0.95),rgba(9,9,11,0.98))]',
  }

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-zinc-200/70 p-4 dark:border-zinc-800/70 ${toneClasses[tone]}`}>
      <div className="relative max-w-xl space-y-2">
        <div className="inline-flex rounded-full border border-zinc-200/70 bg-white/70 px-3 py-1 text-xs text-zinc-700 dark:border-zinc-700/70 dark:bg-zinc-950/40 dark:text-zinc-200">
          {badge}
        </div>
        <div className="text-2xl font-semibold">{title}</div>
        <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-300">{desc}</p>
      </div>
    </div>
  )
}

export function GameCover({
  to,
  title,
  desc,
  badge,
  tone,
  children,
}: {
  to: string
  title: string
  desc: string
  badge: string
  tone: 'rose' | 'emerald' | 'amber' | 'sky' | 'lime' | 'violet'
  children?: ReactNode
}) {
  const toneClass: Record<typeof tone, string> = {
    rose: 'from-rose-500 to-fuchsia-500',
    emerald: 'from-emerald-500 to-teal-500',
    amber: 'from-amber-500 to-orange-500',
    sky: 'from-sky-500 to-cyan-500',
    lime: 'from-lime-500 to-green-500',
    violet: 'from-violet-500 to-indigo-500',
  }

  return (
    <Link
      to={to}
      className="group relative overflow-hidden rounded-3xl border border-zinc-200/70 bg-white/70 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-800/70 dark:bg-zinc-950/40"
    >
      <div className={`absolute inset-0 bg-gradient-to-br ${toneClass[tone]} opacity-[0.16] transition group-hover:opacity-[0.2]`} />
      <div className="absolute inset-0">{children}</div>
      <div className="relative space-y-3">
        <div className="inline-flex rounded-full border border-white/50 bg-white/70 px-3 py-1 text-xs text-zinc-700 dark:border-white/10 dark:bg-zinc-950/40 dark:text-zinc-200">
          {badge}
        </div>
        <div className="text-2xl font-semibold">{title}</div>
        <p className="max-w-sm text-sm leading-6 text-zinc-600 dark:text-zinc-300">{desc}</p>
      </div>
    </Link>
  )
}

export function ModeButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? 'inline-flex h-10 items-center gap-2 rounded-xl bg-zinc-900 px-3 text-sm text-white dark:bg-zinc-50 dark:text-zinc-950'
          : 'inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900'
      }
    >
      {icon}
      {label}
    </button>
  )
}

export function StatPill({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-3 text-sm text-zinc-700 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200">
      {icon}
      {label}
    </span>
  )
}

export function LeaderboardCard({ title, value, icon }: { title: string; value: string; icon: ReactNode }) {
  return (
    <div className="rounded-xl border border-zinc-200/70 bg-white/80 p-3 dark:border-zinc-800/70 dark:bg-zinc-950/50">
      <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        {icon}
        {title}
      </div>
      <div className="mt-2 text-lg font-semibold">{value}</div>
    </div>
  )
}

export function ActionButton({ onClick, label, icon }: { onClick: () => void; label: string; icon: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200/70 bg-white px-4 text-sm text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800/70 dark:bg-zinc-950/40 dark:text-zinc-200 dark:hover:bg-zinc-900"
    >
      {icon}
      {label}
    </button>
  )
}
