import { Router, type Request, type Response } from 'express'
import { ok, fail } from '../../lib/apiResponse.js'
import { getUserId } from '../../middleware/auth.js'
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

export default router
