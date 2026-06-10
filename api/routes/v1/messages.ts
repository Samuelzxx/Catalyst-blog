import { Router, type Request, type Response } from 'express'
import { ok, fail } from '../../lib/apiResponse.js'
import { requireAuth } from '../../middleware/auth.js'
import { UsersRepo } from '../../repositories/usersRepo.js'
import { MessagesRepo } from '../../repositories/messagesRepo.js'

const router = Router()
const usersRepo = new UsersRepo()
const messagesRepo = new MessagesRepo()

router.get('/inbox', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const items = await messagesRepo.inbox(userId)

  const users = await usersRepo.list()
  const byId = new Map(users.map(u => [u.id, u] as const))

  ok(
    res,
    items.map(m => ({
      id: m.id,
      fromUserId: m.fromUserId,
      fromName: m.fromUserId ? byId.get(m.fromUserId)?.username ?? m.fromName : m.fromName,
      toUserId: m.toUserId,
      content: m.content,
      createdAt: m.createdAt,
      readAt: m.readAt,
    })),
  )
})

router.get('/outbox', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const items = await messagesRepo.outbox(userId)

  const users = await usersRepo.list()
  const byId = new Map(users.map(u => [u.id, u] as const))

  ok(
    res,
    items.map(m => ({
      id: m.id,
      fromUserId: m.fromUserId,
      fromName: m.fromUserId ? byId.get(m.fromUserId)?.username ?? m.fromName : m.fromName,
      toUserId: m.toUserId,
      toName: byId.get(m.toUserId)?.username ?? '',
      content: m.content,
      createdAt: m.createdAt,
      readAt: m.readAt,
    })),
  )
})

router.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const to = String(req.body?.to ?? '').trim()
  const content = String(req.body?.content ?? '').trim()

  if (!to || !content) {
    fail(res, 40001, '收件人和内容不能为空')
    return
  }
  if (content.length > 2000) {
    fail(res, 40002, '内容过长')
    return
  }

  const target = await usersRepo.getByAccount(to)
  if (!target) {
    fail(res, 40401, '收件人不存在', 404)
    return
  }
  if (target.id === userId) {
    fail(res, 40003, '不能给自己发私信')
    return
  }

  const sender = await usersRepo.getById(userId)
  const fromName = sender?.username ?? '未知用户'

  try {
    const msg = await messagesRepo.create({ fromUserId: userId, fromName, toUserId: target.id, content })
    ok(res, msg)
  } catch (e) {
    if (e instanceof Error && e.message === 'EMPTY') {
      fail(res, 40004, '内容不能为空')
      return
    }
    if (e instanceof Error && e.message === 'TOO_LONG') {
      fail(res, 40002, '内容过长')
      return
    }
    fail(res, 50000, '发送失败', 500)
  }
})

router.post('/:id/read', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const id = String(req.params.id)
  try {
    const msg = await messagesRepo.markRead(id, userId)
    ok(res, msg)
  } catch (e) {
    if (e instanceof Error && e.message === 'NOT_FOUND') {
      fail(res, 40401, '消息不存在', 404)
      return
    }
    if (e instanceof Error && e.message === 'FORBIDDEN') {
      fail(res, 40301, '无权限', 403)
      return
    }
    fail(res, 50000, '更新失败', 500)
  }
})

export default router

