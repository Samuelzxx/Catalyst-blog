import { useEffect, useMemo, useRef, useState } from 'react'
import { Send, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { apiFetch } from '@/lib/api'
import type { ChatMessage } from '@/types/blog'

type Context = { postTitle?: string; postExcerpt?: string; postSlug?: string }

type Props = {
  title?: string
  context?: Context
  storageKey?: string
  className?: string
}

type WireMessage = { role: 'system' | 'user' | 'assistant'; content: string }

function toWire(messages: ChatMessage[]): WireMessage[] {
  return messages.map(m => ({ role: m.role, content: m.content }))
}

export default function ChatPanel({ title = '对话', context, storageKey, className }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(false)
  const listRef = useRef<HTMLDivElement | null>(null)

  const key = useMemo(() => storageKey || 'blog_chat_default', [storageKey])

  useEffect(() => {
    const raw = localStorage.getItem(key)
    if (!raw) return
    try {
      const data = JSON.parse(raw) as ChatMessage[]
      if (Array.isArray(data)) setMessages(data)
    } catch {
      return
    }
  }, [key])

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(messages.slice(-50)))
  }, [key, messages])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, pending])

  const send = async () => {
    const text = input.trim()
    if (!text || pending) return
    setInput('')
    setPending(true)
    const next = [...messages, { role: 'user', content: text } satisfies ChatMessage]
    setMessages(next)

    try {
      const data = await apiFetch<{ reply: string }>('/api/v1/chat', {
        method: 'POST',
        body: JSON.stringify({ messages: toWire(next), context }),
      })
      setMessages(prev => [...prev, { role: 'assistant', content: data.reply }])
    } catch (e) {
      const msg = e instanceof Error ? e.message : '请求失败'
      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: `Agent 暂不可用：${msg}` },
      ])
    } finally {
      setPending(false)
    }
  }

  return (
    <div
      className={cn(
        'flex h-full flex-col overflow-hidden rounded-xl border border-zinc-200/70 bg-white/70 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40',
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-zinc-200/60 px-4 py-3 dark:border-zinc-800/60">
        <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">{title}</div>
        <button
          type="button"
          onClick={() => setMessages([])}
          className="inline-flex items-center gap-2 rounded-md px-2 py-1 text-xs text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-200"
        >
          <Trash2 className="h-4 w-4" />
          清空
        </button>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300/60 bg-zinc-50/70 p-4 text-sm text-zinc-600 dark:border-zinc-700/60 dark:bg-zinc-900/30 dark:text-zinc-300">
            可以试试：总结这篇文章、解释一个概念、给出延伸阅读建议。
          </div>
        ) : null}

        {messages.map((m, idx) => (
          <div
            key={idx}
            className={cn(
              'max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed',
              m.role === 'user'
                ? 'ml-auto bg-zinc-900 text-zinc-50 dark:bg-zinc-50 dark:text-zinc-950'
                : 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800/70 dark:text-zinc-100',
            )}
          >
            {m.content}
          </div>
        ))}

        {pending ? (
          <div className="max-w-[70%] animate-pulse rounded-2xl bg-zinc-100 px-4 py-3 text-sm text-zinc-500 dark:bg-zinc-800/70 dark:text-zinc-300">
            正在思考…
          </div>
        ) : null}
      </div>

      <div className="border-t border-zinc-200/60 p-3 dark:border-zinc-800/60">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            rows={2}
            placeholder="输入问题，Enter 发送，Shift+Enter 换行"
            className="min-h-[42px] flex-1 resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950/40 dark:focus:border-zinc-600"
          />
          <button
            type="button"
            disabled={pending || !input.trim()}
            onClick={() => void send()}
            className="inline-flex h-[42px] items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <Send className="h-4 w-4" />
            发送
          </button>
        </div>
      </div>
    </div>
  )
}

