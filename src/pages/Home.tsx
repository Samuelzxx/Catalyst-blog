import type { ReactNode } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, ArrowUpRight, CalendarCheck, Pencil, FilePlus2, Gamepad2, Bot, Zap } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import type { PostListItem } from '@/types/blog'
import { cn } from '@/lib/utils'
import { MASCOT_FULL_BODY_URL } from '@/config/site'
import { useAuthStore } from '@/stores/authStore'

const CHECKIN_LAST_KEY = 'last'
const CHECKIN_STREAK_KEY = 'streak'
const CHECKIN_FORTUNE_DATE_KEY = 'fortune_date'
const CHECKIN_FORTUNE_VALUE_KEY = 'fortune_value'
const CHECKIN_YI_KEY = 'yi'
const CHECKIN_JI_KEY = 'ji'

const FORTUNES = ['大吉', '吉', '小吉', '中平', '小凶', '凶', '大凶'] as const
type Fortune = (typeof FORTUNES)[number]

type FortuneKind = 'good' | 'bad' | 'neutral'

function checkInKey(userId: string, key: string): string {
  return `blog_checkin:${userId}:${key}`
}

function ymd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function hashString(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function pickFortune(seed: string): Fortune {
  const idx = hashString(seed) % FORTUNES.length
  return FORTUNES[idx]
}

function fortuneKindOf(f: Fortune): FortuneKind {
  if (f === '大吉' || f === '吉' || f === '小吉') return 'good'
  if (f === '小凶' || f === '凶' || f === '大凶') return 'bad'
  return 'neutral'
}

type AdviceItem = { title: string; desc: string }

const YI_POOL: AdviceItem[] = [
  { title: '抢最优解', desc: '一发就是最优解' },
  { title: '卷题', desc: '水平显著提升' },
  { title: '写点总结', desc: '思路更清晰' },
  { title: '发一篇文章', desc: '灵感刚刚好' },
  { title: '整理待办', desc: '效率翻倍' },
  { title: '小步快跑', desc: '稳稳推进' },
  { title: '整理桌面', desc: '环境越干净越专注' },
  { title: '写单测', desc: '未来的你会感谢现在的你' },
  { title: '读点源码', desc: '突然就懂了' },
  { title: '补充文档', desc: '沟通成本直线下降' },
  { title: '早睡', desc: '精力回满' },
  { title: '喝水', desc: '脑子更清醒' },
  { title: '散步十分钟', desc: '灵感自己找上门' },
  { title: '备份数据', desc: '有备无患' },
  { title: '梳理需求', desc: '少走弯路' },
  { title: '微调 UI', desc: '质感提升一点点' },
]

const JI_POOL: AdviceItem[] = [
  { title: '摸鱼', desc: '被教练制裁' },
  { title: '玩网游', desc: '匹配到一群猪队友' },
  { title: '熬夜', desc: '脑子转不动' },
  { title: '硬刚 Bug', desc: '越改越乱' },
  { title: '情绪上头', desc: '容易冲动' },
  { title: '拖延', desc: '越拖越焦虑' },
  { title: '跳过测试', desc: '线上见真章（不建议）' },
  { title: '大重构', desc: '牵一发动全身' },
  { title: '盲目加依赖', desc: '包越装越多' },
  { title: '周五发版', desc: '周末注定不平静' },
  { title: '写死配置', desc: '未来会被自己坑' },
  { title: '不看日志', desc: '排查像开盲盒' },
  { title: '一口气改完', desc: '回滚都来不及' },
  { title: '开太多标签页', desc: '注意力被掏空' },
]

function randInt(max: number): number {
  if (max <= 0) return 0
  const c = (globalThis as any).crypto as Crypto | undefined
  if (c?.getRandomValues) {
    const buf = new Uint32Array(1)
    c.getRandomValues(buf)
    return buf[0] % max
  }
  return Math.floor(Math.random() * max)
}

function pickN(pool: AdviceItem[], n: number): AdviceItem[] {
  const take = Math.min(Math.max(n, 0), pool.length)
  const used = new Set<number>()
  const out: AdviceItem[] = []
  while (out.length < take) {
    const idx = randInt(pool.length)
    if (used.has(idx)) continue
    used.add(idx)
    out.push(pool[idx])
  }
  return out
}

export default function Home() {
  const [q, setQ] = useState('')
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [items, setItems] = useState<PostListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const user = useAuthStore(s => s.user)
  const canDirectEdit = user?.role === 'owner'
  const [checkIn, setCheckIn] = useState<{
    checkedInToday: boolean
    streak: number
    fortune: Fortune | null
    yi: AdviceItem[]
    ji: AdviceItem[]
  }>({
    checkedInToday: false,
    streak: 0,
    fortune: null,
    yi: [],
    ji: [],
  })

  const tags = useMemo(() => {
    const set = new Set<string>()
    for (const p of items) for (const t of p.tags) set.add(t)
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
  }, [items])

  const load = async (next?: { q?: string; tag?: string | null }) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      const qq = (next?.q ?? q).trim()
      const tag = next?.tag ?? activeTag
      if (qq) params.set('q', qq)
      if (tag) params.set('tag', tag)

      const data = await apiFetch<PostListItem[]>(`/api/v1/posts?${params.toString()}`)
      setItems(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    if (!user) {
      setCheckIn({ checkedInToday: false, streak: 0, fortune: null, yi: [], ji: [] })
      return
    }

    const today = ymd(new Date())
    const last = localStorage.getItem(checkInKey(user.id, CHECKIN_LAST_KEY))
    const streak = Number(localStorage.getItem(checkInKey(user.id, CHECKIN_STREAK_KEY)) || '0')
    const fortuneDate = localStorage.getItem(checkInKey(user.id, CHECKIN_FORTUNE_DATE_KEY))
    const fortuneValue = localStorage.getItem(checkInKey(user.id, CHECKIN_FORTUNE_VALUE_KEY)) as Fortune | null
    const yiRaw = localStorage.getItem(checkInKey(user.id, CHECKIN_YI_KEY))
    const jiRaw = localStorage.getItem(checkInKey(user.id, CHECKIN_JI_KEY))
    let yi: AdviceItem[] = []
    let ji: AdviceItem[] = []
    try {
      yi = yiRaw ? (JSON.parse(yiRaw) as AdviceItem[]) : []
      ji = jiRaw ? (JSON.parse(jiRaw) as AdviceItem[]) : []
    } catch {
      yi = []
      ji = []
    }

    if (last === today) {
      const fortune = fortuneDate === today && fortuneValue ? fortuneValue : pickFortune(today)
      if (!fortuneValue || fortuneDate !== today) {
        localStorage.setItem(checkInKey(user.id, CHECKIN_FORTUNE_DATE_KEY), today)
        localStorage.setItem(checkInKey(user.id, CHECKIN_FORTUNE_VALUE_KEY), fortune)
      }

      if (fortune !== '大凶' && yi.length === 0) {
        yi = pickN(YI_POOL, 2)
        localStorage.setItem(checkInKey(user.id, CHECKIN_YI_KEY), JSON.stringify(yi))
      }
      if (fortune !== '大吉' && ji.length === 0) {
        ji = pickN(JI_POOL, 2)
        localStorage.setItem(checkInKey(user.id, CHECKIN_JI_KEY), JSON.stringify(ji))
      }

      setCheckIn({ checkedInToday: true, streak: Number.isFinite(streak) ? streak : 0, fortune, yi, ji })
      return
    }

    setCheckIn({ checkedInToday: false, streak: Number.isFinite(streak) ? streak : 0, fortune: null, yi: [], ji: [] })
  }, [user])

  const doCheckIn = () => {
    if (!user) return
    const today = ymd(new Date())
    const last = localStorage.getItem(checkInKey(user.id, CHECKIN_LAST_KEY))
    const yesterday = ymd(new Date(Date.now() - 24 * 60 * 60 * 1000))
    const prevStreak = Number(localStorage.getItem(checkInKey(user.id, CHECKIN_STREAK_KEY)) || '0')
    const nextStreak = last === yesterday && Number.isFinite(prevStreak) ? prevStreak + 1 : 1

    const fortune = pickFortune(today)
    const yi = fortune === '大凶' ? [] : pickN(YI_POOL, 2)
    const ji = fortune === '大吉' ? [] : pickN(JI_POOL, 2)
    localStorage.setItem(checkInKey(user.id, CHECKIN_LAST_KEY), today)
    localStorage.setItem(checkInKey(user.id, CHECKIN_STREAK_KEY), String(nextStreak))
    localStorage.setItem(checkInKey(user.id, CHECKIN_FORTUNE_DATE_KEY), today)
    localStorage.setItem(checkInKey(user.id, CHECKIN_FORTUNE_VALUE_KEY), fortune)
    localStorage.setItem(checkInKey(user.id, CHECKIN_YI_KEY), JSON.stringify(yi))
    localStorage.setItem(checkInKey(user.id, CHECKIN_JI_KEY), JSON.stringify(ji))
    setCheckIn({ checkedInToday: true, streak: nextStreak, fortune, yi, ji })
  }

  const fortuneKind: FortuneKind | null = checkIn.fortune ? fortuneKindOf(checkIn.fortune) : null
  const fortuneAccentClass =
    fortuneKind === 'good'
      ? 'text-red-600 dark:text-red-400'
      : fortuneKind === 'bad'
        ? 'text-zinc-950 dark:text-zinc-50'
        : fortuneKind === 'neutral'
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-zinc-700 dark:text-zinc-200'

  const fortuneAccentSoftClass =
    fortuneKind === 'good'
      ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200'
      : fortuneKind === 'bad'
        ? 'border-zinc-200 bg-white/60 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950/30 dark:text-zinc-50'
        : fortuneKind === 'neutral'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/40 dark:text-emerald-200'
          : 'border-zinc-200 bg-white/60 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950/30 dark:text-zinc-200'

  return (
    <div className="space-y-8 md:space-y-10">
      <section className="space-y-4 md:space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200/70 bg-white/70 px-3 py-1 text-xs text-zinc-600 dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:text-zinc-300">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          写作、阅读、思考的地方
        </div>
        <h1 className="font-['Fraunces'] text-3xl font-semibold leading-tight tracking-tight sm:text-4xl md:text-5xl">
          Catalyst的个人博客
        </h1>
        <p className="max-w-2xl text-sm leading-7 text-zinc-600 dark:text-zinc-300">
          这里会记录技术、项目与一些不那么确定的想法。文章以 Markdown 写作，支持站内 Agent 对话辅助总结、解释与延伸阅读。
        </p>
        {canDirectEdit ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              to="/admin/editor"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <FilePlus2 className="h-4 w-4" />
              新建文章
            </Link>
            <Link
              to="/admin/posts"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-zinc-200/70 bg-white/70 px-4 text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50"
            >
              <Pencil className="h-4 w-4" />
              管理内容
            </Link>
          </div>
        ) : null}
      </section>

      <section className="grid gap-5 md:grid-cols-2 md:items-start md:gap-6">
        <div className="space-y-4">
          <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
            <div className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
                <Search className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium">搜索文章</div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">标题 / 摘要 / slug</div>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="输入关键词…"
                className="h-11 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
              />
              <button
                type="button"
                onClick={() => void load({ q })}
                className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 sm:px-5 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                搜索
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
            <div className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
                <CalendarCheck className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium">签到</div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">每日一次，记录你的连续天数</div>
              </div>
            </div>

            {checkIn.checkedInToday ? (
              <div className="mt-3">
                <div className="flex items-center justify-center gap-2 text-sm">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">{user?.username || '未登录'}</span>
                  <span className="text-zinc-800 dark:text-zinc-100">的运势</span>
                </div>

                <div
                  className={cn(
                    'mt-3 text-center text-5xl font-semibold tracking-tight sm:text-6xl',
                    fortuneAccentClass,
                  )}
                >
                  § {checkIn.fortune} §
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="space-y-3">
                    {checkIn.fortune === '大凶' ? (
                      <SpecialLine tone={fortuneKind} text="诸事不宜" />
                    ) : (
                      checkIn.yi.map((it, idx) => <AdviceLine key={`yi-${idx}`} tone={fortuneKind} label="宜" item={it} />)
                    )}
                  </div>
                  <div className="space-y-3">
                    {checkIn.fortune === '大吉' ? (
                      <SpecialLine tone={fortuneKind} text="诸事皆宜" />
                    ) : (
                      checkIn.ji.map((it, idx) => <AdviceLine key={`ji-${idx}`} tone="bad" label="忌" item={it} />)
                    )}
                  </div>
                </div>

                <div className="mt-5 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  你已经连续签到 <span className="font-semibold text-zinc-800 dark:text-zinc-100">{checkIn.streak}</span> 天
                </div>

                <div className="mt-3 flex justify-center">
                  <div className={cn('rounded-full border px-3 py-1 text-xs font-medium', fortuneAccentSoftClass)}>
                    今日已签到
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-3">
                {user ? (
                  <button
                    type="button"
                    onClick={doCheckIn}
                    className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    今日签到
                  </button>
                ) : (
                  <Link
                    to="/admin/login"
                    className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-50 dark:hover:bg-zinc-900/50"
                  >
                    登录后签到
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40">
          <div className="relative flex h-[300px] items-center justify-center overflow-hidden rounded-xl bg-gradient-to-b from-white/70 to-zinc-50/40 dark:from-zinc-950/40 dark:to-zinc-900/20 sm:h-[360px] md:h-[420px]">
            <div className="pointer-events-none absolute inset-0 opacity-[0.08] [background:radial-gradient(circle_at_20%_20%,#000_0,transparent_45%),radial-gradient(circle_at_80%_60%,#000_0,transparent_45%)] dark:opacity-[0.12]" />
            <img
              src={MASCOT_FULL_BODY_URL}
              alt="站娘全身立绘"
              className="relative z-10 h-full w-full object-contain p-2 sm:p-3"
              loading="lazy"
            />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200/70 bg-white/70 px-3 py-1 text-xs text-zinc-600 dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:text-zinc-300">
              <Gamepad2 className="h-3.5 w-3.5" />
              站内小游戏
            </div>
            <h2 className="text-2xl font-semibold tracking-tight">想放松一下？</h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">现在可以从小游戏中心进入各个独立游戏页面，井字棋、小恐龙和国际象棋都能直接开玩。</p>
          </div>
          <Link
            to="/games"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-zinc-200/70 bg-white/70 px-4 text-sm text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50"
          >
            <Gamepad2 className="h-4 w-4" />
            进入小游戏
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Link
            to="/games/tic-tac-toe"
            className="group relative overflow-hidden rounded-3xl border border-zinc-200/70 bg-white/80 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-800/70 dark:bg-zinc-900/40"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(244,63,94,0.16),transparent_35%),linear-gradient(135deg,rgba(255,255,255,0.55),rgba(244,244,245,0.28))] dark:bg-[radial-gradient(circle_at_top_right,rgba(244,63,94,0.18),transparent_35%),linear-gradient(135deg,rgba(39,39,42,0.6),rgba(9,9,11,0.28))]" />
            <div className="absolute -right-2 top-2 text-8xl font-black text-rose-400/15">XO</div>
            <div className="relative flex min-h-[180px] flex-col justify-between">
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-rose-200/70 bg-rose-50/80 px-3 py-1 text-xs text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
                <Bot className="h-3.5 w-3.5" />
                新增人机模式
              </div>
              <div className="space-y-2">
                <div className="text-2xl font-semibold">井字棋</div>
                <p className="max-w-sm text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                  可以双人对战，也可以直接和 AI 下几局。
                </p>
              </div>
            </div>
          </Link>

          <Link
            to="/games/dino-jump"
            className="group relative overflow-hidden rounded-3xl border border-zinc-200/70 bg-white/80 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-800/70 dark:bg-zinc-900/40"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_35%),linear-gradient(135deg,rgba(255,255,255,0.55),rgba(244,244,245,0.28))] dark:bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.18),transparent_35%),linear-gradient(135deg,rgba(39,39,42,0.6),rgba(9,9,11,0.28))]" />
            <div className="absolute bottom-6 left-6 h-9 w-9 rounded-xl bg-emerald-500/70" />
            <div className="absolute bottom-6 right-10 h-14 w-4 rounded-t-lg bg-emerald-400/60" />
            <div className="absolute inset-x-6 bottom-6 border-t border-dashed border-emerald-500/25" />
            <div className="relative flex min-h-[180px] flex-col justify-between">
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200/70 bg-emerald-50/80 px-3 py-1 text-xs text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-200">
                <Zap className="h-3.5 w-3.5" />
                新增暂停和音效
              </div>
              <div className="space-y-2">
                <div className="text-2xl font-semibold">小恐龙 Jump</div>
                <p className="max-w-sm text-sm leading-6 text-zinc-600 dark:text-zinc-300">
                  现在支持暂停、触控按钮和音效，手机上玩也更顺手。
                </p>
              </div>
            </div>
          </Link>
        </div>
      </section>

      <section className="space-y-4">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          <TagPill
            active={!activeTag}
            onClick={() => {
              setActiveTag(null)
              void load({ tag: null })
            }}
          >
            全部
          </TagPill>
          {tags.map(t => (
            <TagPill
              key={t}
              active={activeTag === t}
              onClick={() => {
                setActiveTag(t)
                void load({ tag: t })
              }}
            >
              {t}
            </TagPill>
          ))}
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-2xl border border-zinc-200/70 bg-white/60 dark:border-zinc-800/70 dark:bg-zinc-900/30"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 text-sm text-zinc-700 dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:text-zinc-200">
            {error}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300/70 bg-white/60 p-10 text-center text-sm text-zinc-600 dark:border-zinc-700/70 dark:bg-zinc-900/30 dark:text-zinc-300">
            还没有已发布文章。登录后台创建并发布第一篇吧。
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map(p => (
              <div
                key={p.id}
                className="group relative overflow-hidden rounded-2xl border border-zinc-200/70 bg-white/70 p-4 shadow-sm transition hover:-translate-y-0.5 hover:bg-white hover:shadow-md sm:p-5 dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:hover:bg-zinc-900"
              >
                <div className="flex items-start justify-between gap-3 sm:gap-4">
                  <Link to={`/post/${p.slug}`} className="min-w-0 flex-1 space-y-2">
                    <div className="text-base font-semibold leading-snug sm:text-lg">{p.title}</div>
                    <div className="text-sm text-zinc-600 dark:text-zinc-300">{p.excerpt}</div>
                  </Link>
                  <Link
                    to={`/post/${p.slug}`}
                    className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200/70 bg-white/70 text-zinc-700 transition group-hover:border-zinc-300 group-hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:group-hover:border-zinc-700 dark:group-hover:bg-zinc-950/40"
                  >
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>{p.publishedAt ? new Date(p.publishedAt).toLocaleDateString() : '草稿'}</span>
                  <span>·</span>
                  <span>{p.views} views</span>
                  {p.tags.length ? (
                    <>
                      <span>·</span>
                      <span>{p.tags.join(' / ')}</span>
                    </>
                  ) : null}
                </div>
                {canDirectEdit ? (
                  <div className="mt-4 flex justify-end">
                    <Link
                      to={`/admin/editor/${p.id}`}
                      className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200/70 bg-white/70 px-3 text-xs text-zinc-700 transition hover:bg-white dark:border-zinc-800/70 dark:bg-zinc-950/30 dark:text-zinc-200 dark:hover:bg-zinc-950/50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      编辑本文
                    </Link>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function AdviceLine({
  tone,
  label,
  item,
}: {
  tone: FortuneKind | null
  label: '宜' | '忌'
  item: AdviceItem
}) {
  const accent =
    label === '宜'
      ? 'text-red-600 dark:text-red-400'
      : tone === 'bad'
        ? 'text-zinc-950 dark:text-zinc-50'
        : 'text-zinc-950 dark:text-zinc-50'

  return (
    <div className="grid grid-cols-[auto_1fr] items-start gap-x-2 gap-y-1">
      <div className={cn('text-base font-semibold leading-none', accent)}>{label}：</div>
      <div className={cn('text-base font-semibold leading-none', accent)}>{item.title}</div>
      <div />
      <div className="text-xs text-zinc-500 dark:text-zinc-400">{item.desc}</div>
    </div>
  )
}

function SpecialLine({ tone, text }: { tone: FortuneKind | null; text: string }) {
  const accent =
    tone === 'good'
      ? 'text-red-600 dark:text-red-400'
      : tone === 'bad'
        ? 'text-zinc-950 dark:text-zinc-50'
        : 'text-emerald-600 dark:text-emerald-400'

  return (
    <div className="flex h-full min-h-[84px] items-center justify-center">
      <div className={cn('text-base font-semibold', accent)}>{text}</div>
    </div>
  )
}

function TagPill({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'shrink-0 rounded-full border px-3 py-1.5 text-xs transition',
        active
          ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-950'
          : 'border-zinc-200/70 bg-white/70 text-zinc-600 hover:bg-white hover:text-zinc-950 dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-white',
      )}
    >
      {children}
    </button>
  )
}
