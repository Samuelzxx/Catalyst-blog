import { Github, Link as LinkIcon } from 'lucide-react'
import { MASCOT_AVATAR_URL } from '@/config/site'

export default function About() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <h1 className="font-['Fraunces'] text-3xl font-semibold tracking-tight">关于</h1>

        <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <div className="flex items-start gap-4">
            <img
              src={MASCOT_AVATAR_URL}
              alt="站娘头像"
              className="h-14 w-14 rounded-2xl object-cover"
              loading="lazy"
            />
            <div className="space-y-2">
              <div className="text-lg font-semibold">你的名字</div>
              <div className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                这里可以写一段简短介绍：你关注的方向、写作主题、希望读者从这里带走什么。
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="rounded-full border border-zinc-200/70 bg-white/70 px-2 py-1 dark:border-zinc-800/70 dark:bg-zinc-950/30">
                  Backend
                </span>
                <span className="rounded-full border border-zinc-200/70 bg-white/70 px-2 py-1 dark:border-zinc-800/70 dark:bg-zinc-950/30">
                  Frontend
                </span>
                <span className="rounded-full border border-zinc-200/70 bg-white/70 px-2 py-1 dark:border-zinc-800/70 dark:bg-zinc-950/30">
                  AI
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">链接</div>
          <div className="mt-3 space-y-2 text-sm">
            <a
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800/60"
              href="https://github.com/"
              target="_blank"
              rel="noreferrer"
            >
              <Github className="h-4 w-4" />
              GitHub
            </a>
            <a
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800/60"
              href="https://example.com"
              target="_blank"
              rel="noreferrer"
            >
              <LinkIcon className="h-4 w-4" />
              个人主页
            </a>
          </div>
        </div>
      </aside>
    </div>
  )
}
