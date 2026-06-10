import { Router, type Request, type Response } from 'express'
import { ok, fail } from '../../lib/apiResponse.js'
import { requireAdmin } from '../../middleware/auth.js'
import { UsersRepo } from '../../repositories/usersRepo.js'
import { CommentsRepo } from '../../repositories/commentsRepo.js'
import { MessagesRepo } from '../../repositories/messagesRepo.js'
import type { UserRole } from '../../repositories/types.js'

const router = Router()
const usersRepo = new UsersRepo()
const commentsRepo = new CommentsRepo()
const messagesRepo = new MessagesRepo()

router.get('/users', requireAdmin, async (_req: Request, res: Response): Promise<void> => {
  const users = await usersRepo.list()
  ok(
    res,
    users.map(u => ({
      id: u.id,
      username: u.username,
      email: u.email,
      role: u.role,
      mutedUntil: u.mutedUntil,
      createdAt: u.createdAt,
    })),
  )
})

router.patch('/users/:id/password', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const actorId = (req as any).userId as string | undefined
  const actorRole = (req as any).userRole as UserRole | undefined
  const id = String(req.params.id)
  const password = String(req.body?.password ?? '')

  if (!actorId || !actorRole) {
    fail(res, 40101, '未登录或登录已失效', 401)
    return
  }

  if (password.length < 6) {
    fail(res, 40001, '密码长度至少 6 位')
    return
  }

  const target = await usersRepo.getById(id)
  if (!target) {
    fail(res, 40401, '用户不存在', 404)
    return
  }

  if (actorRole !== 'owner') {
    if (target.role !== 'user') {
      fail(res, 40302, '仅站长可修改管理员密码', 403)
      return
    }
  }

  try {
    const updated = await usersRepo.setPassword(id, password)
    ok(res, { id: updated.id, username: updated.username, role: updated.role })
  } catch (e) {
    if (e instanceof Error && e.message === 'WEAK_PASSWORD') {
      fail(res, 40001, '密码长度至少 6 位')
      return
    }
    if (e instanceof Error && e.message === 'NOT_FOUND') {
      fail(res, 40401, '用户不存在', 404)
      return
    }
    fail(res, 50000, '更新失败', 500)
  }
})

router.patch('/users/:id/role', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = String(req.params.id)
  const { role } = req.body ?? {}

  if (role !== 'admin' && role !== 'user') {
    fail(res, 40001, 'role 必须是 admin 或 user')
    return
  }

  try {
    const current = await usersRepo.getById(id)
    if (current?.role === 'owner') {
      fail(res, 40303, '不可修改站长角色')
      return
    }
    const user = await usersRepo.setRole(id, role as UserRole)
    ok(res, { id: user.id, username: user.username, email: user.email, role: user.role, createdAt: user.createdAt })
  } catch (e) {
    if (e instanceof Error && e.message === 'NOT_FOUND') {
      fail(res, 40401, '用户不存在', 404)
      return
    }
    fail(res, 50000, '更新失败', 500)
  }
})

router.patch('/users/:id/mute', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const actorId = (req as any).userId as string | undefined
  const actorRole = (req as any).userRole as UserRole | undefined
  const id = String(req.params.id)
  const raw = req.body?.mutedUntil
  const mutedUntil = raw ? String(raw).trim() : ''

  let next: string | null = null
  if (mutedUntil) {
    const ms = Date.parse(mutedUntil)
    if (!ms) {
      fail(res, 40002, 'mutedUntil 必须是可解析的时间字符串（ISO 推荐）')
      return
    }
    next = new Date(ms).toISOString()
  }

  try {
    const current = await usersRepo.getById(id)
    if (current?.role === 'owner') {
      fail(res, 40303, '不可禁言站长')
      return
    }
    if (actorRole !== 'owner' && current?.role !== 'user') {
      fail(res, 40304, '管理员仅可禁言普通用户', 403)
      return
    }
    const user = await usersRepo.setMutedUntil(id, next)
    if (actorId && actorRole) {
      const actorName = actorRole === 'owner' ? '站长' : '管理员'
      const content =
        user.mutedUntil && Date.parse(user.mutedUntil) > Date.now()
          ? `已被${actorName}禁言至 ${new Date(user.mutedUntil).toLocaleString()}`
          : `已被${actorName}解除禁言`
      await messagesRepo.create({ fromUserId: null, fromName: '椰绒酱', toUserId: user.id, content })
    }
    ok(res, { id: user.id, username: user.username, email: user.email, role: user.role, mutedUntil: user.mutedUntil })
  } catch (e) {
    if (e instanceof Error && e.message === 'NOT_FOUND') {
      fail(res, 40401, '用户不存在', 404)
      return
    }
    fail(res, 50000, '更新失败', 500)
  }
})

router.delete('/comments/:id', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = String(req.params.id)
  try {
    await commentsRepo.softDelete(id)
    ok(res, { ok: true })
  } catch (e) {
    if (e instanceof Error && e.message === 'NOT_FOUND') {
      fail(res, 40401, '评论不存在', 404)
      return
    }
    fail(res, 50000, '删除失败', 500)
  }
})

export default router
