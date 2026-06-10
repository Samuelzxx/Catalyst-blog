import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Moon, Sun, Lock, LogOut, Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTheme } from '@/hooks/useTheme'
import { useAuthStore } from '@/stores/authStore'
import { apiFetch } from '@/lib/api'

type Props = { children: ReactNode }

export default function SiteShell({ children }: Props) {
  const { isDark, toggleTheme } = useTheme()
  const user = useAuthStore(s => s.user)
  const clear = useAuthStore(s => s.clear)
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [mobileMenuOpen])

  return (
    <div className="min-h-dvh bg-[radial-gradient(1200px_circle_at_25%_-10%,rgba(251,191,36,0.12),transparent_55%),radial-gradient(900px_circle_at_90%_0%,rgba(34,197,94,0.10),transparent_50%)] bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="sticky top-0 z-20 border-b border-zinc-200/60 bg-zinc-50/80 backdrop-blur dark:border-zinc-800/60 dark:bg-zinc-950/70">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200/70 bg-white/70 text-zinc-700 transition hover:bg-white md:hidden dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
              aria-label="打开导航菜单"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/" className="group inline-flex items-baseline gap-2">
              <span className="font-['Fraunces'] text-lg font-semibold tracking-tight">Catalyst的个人博客</span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">by Catalyst</span>
            </Link>
            <nav className="hidden items-center gap-4 text-sm md:flex">
              <TopNavLink to="/">文章</TopNavLink>
              <TopNavLink to="/agent">Agent</TopNavLink>
              <TopNavLink to="/games">小游戏</TopNavLink>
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
                <Link
                  to="/account"
                  className="hidden rounded-md border border-zinc-200/70 bg-white/70 px-3 py-2 text-sm text-zinc-700 transition hover:bg-white md:inline-flex dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  账号设置
                </Link>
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

      <div
        className={cn(
          'fixed inset-0 z-40 bg-black/45 transition md:hidden',
          mobileMenuOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden={!mobileMenuOpen}
      />
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-zinc-200/70 bg-zinc-50 p-5 shadow-2xl transition-transform md:hidden dark:border-zinc-800/70 dark:bg-zinc-950',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-hidden={!mobileMenuOpen}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="font-['Fraunces'] text-lg font-semibold tracking-tight">Catalyst的个人博客</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">移动端导航</p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-zinc-200/70 bg-white/70 text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
            aria-label="关闭导航菜单"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-6 flex flex-col gap-2 text-sm">
          <MobileNavLink to="/">文章</MobileNavLink>
          <MobileNavLink to="/agent">Agent</MobileNavLink>
          <MobileNavLink to="/games">小游戏</MobileNavLink>
          {user ? <MobileNavLink to="/messages">私信</MobileNavLink> : null}
          <MobileNavLink to="/about">关于我</MobileNavLink>
          {user && (user.role === 'admin' || user.role === 'owner') ? (
            <>
              <MobileNavLink to="/admin/posts">后台</MobileNavLink>
              <MobileNavLink to="/admin/users">用户</MobileNavLink>
            </>
          ) : null}
          {user ? <MobileNavLink to="/account">账号设置</MobileNavLink> : null}
        </nav>

        <div className="mt-6 space-y-3 border-t border-zinc-200/70 pt-4 dark:border-zinc-800/70">
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex w-full items-center gap-3 rounded-xl border border-zinc-200/70 bg-white/70 px-4 py-3 text-left text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span>{isDark ? '切换到浅色模式' : '切换到深色模式'}</span>
          </button>

          {user ? (
            <>
              <div
                className={cn(
                  'inline-flex rounded-full px-3 py-1 text-xs',
                  user.role === 'owner'
                    ? 'bg-amber-200 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200'
                    : user.role === 'admin'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950'
                      : 'border border-zinc-200/70 bg-white/70 text-zinc-600 dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-300',
                )}
              >
                {user.role === 'owner' ? '站长' : user.role === 'admin' ? '管理员' : '用户'}
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await apiFetch('/api/v1/auth/logout', { method: 'POST', body: JSON.stringify({}) })
                  } finally {
                    clear()
                  }
                }}
                className="inline-flex w-full items-center gap-3 rounded-xl border border-zinc-200/70 bg-white/70 px-4 py-3 text-left text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <LogOut className="h-4 w-4" />
                <span>退出登录</span>
              </button>
            </>
          ) : (
            <Link
              to="/admin/login"
              className="inline-flex w-full items-center gap-3 rounded-xl border border-zinc-200/70 bg-white/70 px-4 py-3 text-left text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-900/60 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              <Lock className="h-4 w-4" />
              <span>后台登录</span>
            </Link>
          )}
        </div>
      </aside>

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

function MobileNavLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'rounded-xl px-4 py-3 text-zinc-700 transition hover:bg-white hover:text-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900 dark:hover:text-white',
          isActive &&
            'bg-white text-zinc-950 shadow-sm dark:bg-zinc-900 dark:text-white',
        )
      }
    >
      {children}
    </NavLink>
  )
}
