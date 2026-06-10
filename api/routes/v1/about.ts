import { Router, type Request, type Response } from 'express'
import fs from 'fs/promises'
import path from 'path'
import { ok, fail } from '../../lib/apiResponse.js'
import { requireAdmin } from '../../middleware/auth.js'
import { AboutRepo } from '../../repositories/aboutRepo.js'

const router = Router()
const aboutRepo = new AboutRepo()
const ABOUT_AVATAR_FILE = 'about-avatar.png'

function ensureOwner(req: Request, res: Response): boolean {
  const role = (req as any).userRole as string | undefined
  if (role !== 'owner') {
    fail(res, 40302, '只有站长可以修改关于我内容', 403)
    return false
  }
  return true
}

router.get('/', async (_req: Request, res: Response): Promise<void> => {
  const data = await aboutRepo.get()
  ok(res, data)
})

router.patch('/', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  if (!ensureOwner(req, res)) {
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
    imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : undefined,
    githubUrl: typeof req.body?.githubUrl === 'string' ? req.body.githubUrl : undefined,
    websiteUrl: typeof req.body?.websiteUrl === 'string' ? req.body.websiteUrl : undefined,
  })
  ok(res, saved)
})

router.post('/avatar', requireAdmin, async (req: Request, res: Response): Promise<void> => {
  if (!ensureOwner(req, res)) {
    return
  }

  const imageData = typeof req.body?.imageData === 'string' ? req.body.imageData.trim() : ''
  const matched = imageData.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/)

  if (!matched) {
    fail(res, 40010, '请上传有效的 PNG 图片数据', 400)
    return
  }

  const buffer = Buffer.from(matched[1], 'base64')
  if (!buffer.length || buffer.length > 5 * 1024 * 1024) {
    fail(res, 40011, '头像文件过大，请换一张更小的图片', 400)
    return
  }

  const uploadsDir = path.join(process.cwd(), 'data', 'uploads')
  await fs.mkdir(uploadsDir, { recursive: true })
  await fs.writeFile(path.join(uploadsDir, ABOUT_AVATAR_FILE), buffer)

  const saved = await aboutRepo.save({
    imageUrl: `/uploads/${ABOUT_AVATAR_FILE}?v=${Date.now()}`,
  })
  ok(res, saved)
})

export default router
