import ChatPanel from '@/components/ChatPanel'

export default function Agent() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <h1 className="font-['Fraunces'] text-3xl font-semibold tracking-tight">Agent</h1>
        <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
          这是站内对话入口。你可以让它帮你整理思路、润色表达、或者对某篇文章提出更尖锐的问题。
        </p>
        <div className="rounded-2xl border border-zinc-200/70 bg-white/70 p-6 text-sm text-zinc-700 shadow-sm backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:text-zinc-200">
          <div className="font-medium">提示</div>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-zinc-600 dark:text-zinc-300">
            <li>“把我这段文字改得更像一篇博客开头”</li>
            <li>“总结这篇文章的关键结论，并给出 3 个延伸问题”</li>
            <li>“为这篇文章补充一段更直白的解释，面向初学者”</li>
          </ul>
        </div>
      </div>

      <aside className="lg:sticky lg:top-20 lg:self-start">
        <ChatPanel title="站内对话" storageKey="blog_chat_main" className="h-[620px]" />
      </aside>
    </div>
  )
}
