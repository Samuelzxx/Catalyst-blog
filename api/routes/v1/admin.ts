import { Router, type Request, type Response } from 'express'
import { ok, fail } from '../../lib/apiResponse.js'
import { requireAdmin } from '../../middleware/auth.js'
import { UsersRepo } from '../../repositories/usersRepo.js'
import { CommentsRepo } from '../../repositories/commentsRepo.js'
import type { UserRole } from '../../repositories/types.js'

const router = Router()
const usersRepo = new UsersRepo()
const commentsRepo = new CommentsRepo()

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

router.patch('/users/:id/role', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = String(req.params.id)
  const { role } = req.body ?? {}

  if (role !== 'admin' && role !== 'user') {
    fail(res, 40001, 'role 必须是 admin 或 user')
    return
  }

  try {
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
    const user = await usersRepo.setMutedUntil(id, next)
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
