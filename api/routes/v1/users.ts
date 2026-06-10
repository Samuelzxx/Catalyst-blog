import { Router, type Request, type Response } from 'express'
import { ok, fail } from '../../lib/apiResponse.js'
import { getUserId, requireAuth } from '../../middleware/auth.js'
import { UsersRepo } from '../../repositories/usersRepo.js'

const router = Router()
const usersRepo = new UsersRepo()

router.get('/me', async (req: Request, res: Response): Promise<void> => {
  const userId = getUserId(req)
  if (!userId) {
    fail(res, 40101, '未登录或登录已失效', 401)
    return
  }

  const user = await usersRepo.getById(userId)
  if (!user) {
    fail(res, 40401, '用户不存在', 404)
    return
  }

  ok(res, {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    mutedUntil: user.mutedUntil,
  })
})

router.patch('/me', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = getUserId(req)
  if (!userId) {
    fail(res, 40101, '未登录或登录已失效', 401)
    return
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : ''
  if (!username) {
    fail(res, 40001, '昵称不能为空')
    return
  }

  try {
    const user = await usersRepo.updateProfile(userId, { username })
    ok(res, {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      mutedUntil: user.mutedUntil,
    })
  } catch (e) {
    if (e instanceof Error && e.message === 'DUPLICATE_USERNAME') {
      fail(res, 40911, '用户名已存在', 409)
      return
    }
    fail(res, 50000, '修改失败', 500)
  }
})

export default router
