import { Router, type Request, type Response } from 'express'
import { ok, fail } from '../../lib/apiResponse.js'

const router = Router()

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

type Provider = 'dashscope' | 'openai'

function pickProvider(): Provider | null {
  if (process.env.DASHSCOPE_API_KEY) return 'dashscope'
  if (process.env.OPENAI_API_KEY) return 'openai'
  return null
}

router.post('/', async (req: Request, res: Response): Promise<void> => {
  const { messages, context } = req.body ?? {}

  if (!Array.isArray(messages) || messages.length === 0) {
    fail(res, 40001, 'messages 不能为空')
    return
  }

  const provider = pickProvider()
  if (!provider) {
    fail(res, 50010, '未配置 DASHSCOPE_API_KEY 或 OPENAI_API_KEY，Agent 暂不可用', 500)
    return
  }

  const systemPrefix =
    '你是一个个人博客的站内助手。你需要用清晰、克制、可执行的方式回答问题，并在不确定时主动说明边界。'

  const extraContextParts: string[] = []
  if (context?.postTitle) extraContextParts.push(`文章标题：${String(context.postTitle)}`)
  if (context?.postExcerpt) extraContextParts.push(`文章摘要：${String(context.postExcerpt)}`)
  if (context?.postSlug) extraContextParts.push(`文章标识：${String(context.postSlug)}`)

  const systemMessage: ChatMessage = {
    role: 'system',
    content: extraContextParts.length
      ? `${systemPrefix}\n\n当前文章上下文：\n${extraContextParts.join('\n')}`
      : systemPrefix,
  }

  const inputMessages: ChatMessage[] = [systemMessage, ...messages.map((m: any) => ({
    role: m.role,
    content: String(m.content ?? ''),
  }))]

  try {
    const { url, apiKey, model } =
      provider === 'dashscope'
        ? {
            url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
            apiKey: process.env.DASHSCOPE_API_KEY as string,
            model: process.env.DASHSCOPE_MODEL || 'qwen-turbo',
          }
        : {
            url: 'https://api.openai.com/v1/chat/completions',
            apiKey: process.env.OPENAI_API_KEY as string,
            model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          }

    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: inputMessages,
        temperature: 0.6,
      }),
    })

    if (!resp.ok) {
      const text = await resp.text()
      fail(res, 50201, 'Agent 服务调用失败', 502, { status: resp.status, body: text })
      return
    }

    const data = (await resp.json()) as any
    const reply = String(data?.choices?.[0]?.message?.content ?? '').trim()
    if (!reply) {
      fail(res, 50202, 'Agent 返回为空', 502)
      return
    }

    ok(res, { reply })
  } catch {
    fail(res, 50200, 'Agent 服务异常', 502)
  }
})

export default router
