import { Router, type Request, type Response } from 'express'
import { ok, fail } from '../../lib/apiResponse.js'
import { requireAdmin } from '../../middleware/auth.js'
import { AboutRepo } from '../../repositories/aboutRepo.js'

const router = Router()
const aboutRepo = new AboutRepo()

router.get('/', async (_req: Request, res: Response): Promise<void> => {
  const data = await aboutRepo.get()
  ok(res, data)
})

router.patch('/', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const role = (req as any).userRole as string | undefined
  if (role !== 'owner') {
    fail(res, 40302, '只有站长可以修改关于我内容', 403)
    return
  }

  const tags =
    Array.isArray(req.body?.tags)
      ? req.body.tags
      : typeof req.body?.tags === 'string'
        ? String(req.body.tags)
            .split(',')
            .map((item: string) => item.trim())
            .filter(Boolean)
        : undefined

  const saved = await aboutRepo.save({
    displayName: typeof req.body?.displayName === 'string' ? req.body.displayName : undefined,
    bio: typeof req.body?.bio === 'string' ? req.body.bio : undefined,
    tags,
    githubUrl: typeof req.body?.githubUrl === 'string' ? req.body.githubUrl : undefined,
    websiteUrl: typeof req.body?.websiteUrl === 'string' ? req.body.websiteUrl : undefined,
  })
  ok(res, saved)
})

export default router
