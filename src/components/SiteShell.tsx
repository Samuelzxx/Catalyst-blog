import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Moon, Sun, Lock, LogOut } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTheme } from '@/hooks/useTheme'
import { useAuthStore } from '@/stores/authStore'
import { apiFetch } from '@/lib/api'

type Props = { children: ReactNode }

export default function SiteShell({ children }: Props) {
  const { isDark, toggleTheme } = useTheme()
  const user = useAuthStore(s => s.user)
  const clear = useAuthStore(s => s.clear)

  return (
    <div className="min-h-dvh bg-[radial-gradient(1200px_circle_at_25%_-10%,rgba(251,191,36,0.12),transparent_55%),radial-gradient(900px_circle_at_90%_0%,rgba(34,197,94,0.10),transparent_50%)] bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="sticky top-0 z-20 border-b border-zinc-200/60 bg-zinc-50/80 backdrop-blur dark:border-zinc-800/60 dark:bg-zinc-950/70">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="group inline-flex items-baseline gap-2">
              <span className="font-['Fraunces'] text-lg font-semibold tracking-tight">Catalyst的个人博客</span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">by Catalyst</span>
            </Link>
            <nav className="hidden items-center gap-4 text-sm md:flex">
              <TopNavLink to="/">文章</TopNavLink>
              <TopNavLink to="/agent">Agent</TopNavLink>
              {user ? <TopNavLink to="/messages">私信</TopNavLink> : null}
              <TopNavLink to="/about">关于我</TopNavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200/70 bg-white/70 text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user ? (
              <>
                {user.role === 'admin' || user.role === 'owner' ? (
                  <>
                    <Link
                      to="/admin/posts"
                      className="hidden rounded-md border border-zinc-200/70 bg-white/70 px-3 py-2 text-sm text-zinc-700 transition hover:bg-white md:inline-flex dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
                    >
                      后台
                    </Link>
                    <Link
                      to="/admin/users"
                      className="hidden rounded-md border border-zinc-200/70 bg-white/70 px-3 py-2 text-sm text-zinc-700 transition hover:bg-white md:inline-flex dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
                    >
                      用户
                    </Link>
                  </>
                ) : null}
                <span
                  className={cn(
                    'hidden rounded-full px-2 py-1 text-xs md:inline-flex',
                    user.role === 'owner'
                      ? 'bg-amber-200 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200'
                      : user.role === 'admin'
                        ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950'
                        : 'border border-zinc-200/70 bg-white/70 text-zinc-600 dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-300',
                  )}
                >
                  {user.role === 'owner' ? '站长' : user.role === 'admin' ? '管理员' : '用户'}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch('/api/v1/auth/logout', { method: 'POST', body: JSON.stringify({}) })
                    } finally {
                      clear()
                    }
                  }}
                  className="inline-flex h-9 items-center gap-2 rounded-md border border-zinc-200/70 bg-white/70 px-3 text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">退出</span>
                </button>
              </>
            ) : (
              <Link
                to="/admin/login"
                className="inline-flex h-9 items-center gap-2 rounded-md border border-zinc-200/70 bg-white/70 px-3 text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <Lock className="h-4 w-4" />
                <span className="hidden sm:inline">后台</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-8">{children}</main>

      <footer className="border-t border-zinc-200/60 py-10 text-sm text-zinc-500 dark:border-zinc-800/60 dark:text-zinc-400">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4">
          <span>© {new Date().getFullYear()} Catalyst的个人博客</span>
          <span className="hidden md:inline">Built for writing, reading, thinking.</span>
        </div>
      </footer>
    </div>
  )
}

function TopNavLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'rounded-md px-2 py-1 text-zinc-600 transition hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white',
          isActive && 'text-zinc-950 dark:text-white',
        )
      }
    >
      {children}
    </NavLink>
  )
}
