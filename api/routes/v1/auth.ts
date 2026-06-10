import { Router, type Request, type Response } from 'express'
import jwt from 'jsonwebtoken'
import { ok, fail } from '../../lib/apiResponse.js'
import { UsersRepo } from '../../repositories/usersRepo.js'
import { createToken, sha256 } from '../../lib/token.js'
import { sendVerifyEmail } from '../../lib/mailer.js'
import { requireAuth } from '../../middleware/auth.js'

const router = Router()
const usersRepo = new UsersRepo()

function signToken(input: { userId: string; role: 'owner' | 'admin' | 'user' }): string {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error('NO_SECRET')
  }
  return jwt.sign({ userId: input.userId, role: input.role }, secret, { expiresIn: '14d' })
}

function setAuthCookie(res: Response, token: string): void {
  const isProd = process.env.NODE_ENV === 'production'
  res.cookie('blog_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 14 * 24 * 60 * 60 * 1000,
  })
}

function getBaseUrl(req: Request): string {
  const fromEnv = process.env.PUBLIC_BASE_URL
  if (fromEnv) return fromEnv.replace(/\/$/, '')
  const proto = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']) : req.protocol
  const host = req.headers['x-forwarded-host'] ? String(req.headers['x-forwarded-host']) : String(req.headers.host)
  return `${proto}://${host}`
}

type IssueEmailVerifyResult =
  | { emailSent: true }
  | { emailSent: false; url: string; devToken: string }

function isDevEmailVerifyResult(input: IssueEmailVerifyResult): input is { emailSent: false; url: string; devToken: string } {
  return input.emailSent === false
}

async function issueEmailVerify(userId: string, email: string, baseUrl: string): Promise<IssueEmailVerifyResult> {
  const token = createToken(24)
  const tokenHash = sha256(token)
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
  await usersRepo.setEmailVerifyToken(userId, tokenHash, expiresAt)

  const url = `${baseUrl}/verify-email?token=${encodeURIComponent(token)}`
  try {
    await sendVerifyEmail(email, url)
    return { emailSent: true }
  } catch (e) {
    if (e instanceof Error && e.message === 'MAILER_NOT_CONFIGURED') {
      return { emailSent: false, url, devToken: token }
    }
    throw e
  }
}

router.post('/register', async (req: Request, res: Response): Promise<void> => {
  const { username, email, password } = req.body ?? {}

  if (!username || !email || !password) {
    fail(res, 40001, '参数不完整')
    return
  }
  if (String(password).length < 6) {
    fail(res, 40002, '密码长度至少 6 位')
    return
  }

  try {
    const user = await usersRepo.create({
      username: String(username),
      email: String(email),
      password: String(password),
    })
    const accessToken = signToken({ userId: user.id, role: user.role })
    setAuthCookie(res, accessToken)

    const baseUrl = getBaseUrl(req)
    const verify = await issueEmailVerify(user.id, user.email, baseUrl)
    let emailVerifyUrl: string | undefined
    let devEmailVerifyToken: string | undefined
    if (isDevEmailVerifyResult(verify)) {
      emailVerifyUrl = verify.url
      devEmailVerifyToken = verify.devToken
    }

    ok(res, {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        emailVerified: user.emailVerified,
        mutedUntil: user.mutedUntil,
      },
      accessToken,
      emailSent: verify.emailSent,
      emailVerifyUrl,
      devEmailVerifyToken,
    })
  } catch (e) {
    if (e instanceof Error && e.message === 'NO_SECRET') {
      fail(res, 50001, '服务端未配置 JWT_SECRET', 500)
      return
    }
    if (e instanceof Error && e.message === 'DUPLICATE_USERNAME') {
      fail(res, 40911, '用户名已存在', 409)
      return
    }
    if (e instanceof Error && e.message === 'DUPLICATE_EMAIL') {
      fail(res, 40912, '邮箱已存在', 409)
      return
    }
    fail(res, 50000, '注册失败', 500)
  }
})

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const { account, password } = req.body ?? {}
  if (!account || !password) {
    fail(res, 40001, '参数不完整')
    return
  }

  const user = await usersRepo.getByAccount(String(account))
  if (!user) {
    fail(res, 40102, '账号或密码错误', 401)
    return
  }

  const okPwd = await usersRepo.verifyPassword(user, String(password))
  if (!okPwd) {
    fail(res, 40102, '账号或密码错误', 401)
    return
  }

  try {
    const accessToken = signToken({ userId: user.id, role: user.role })
    setAuthCookie(res, accessToken)
    ok(res, {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        emailVerified: user.emailVerified,
        mutedUntil: user.mutedUntil,
      },
      accessToken,
    })
  } catch (e) {
    if (e instanceof Error && e.message === 'NO_SECRET') {
      fail(res, 50001, '服务端未配置 JWT_SECRET', 500)
      return
    }
    fail(res, 50000, '登录失败', 500)
  }
})

router.get('/verify-email', async (req: Request, res: Response): Promise<void> => {
  const token = typeof req.query.token === 'string' ? req.query.token : ''
  if (!token) {
    fail(res, 40001, 'token 不能为空')
    return
  }

  try {
    const user = await usersRepo.verifyEmailByTokenHash(sha256(token))
    ok(res, { ok: true, user: { id: user.id, email: user.email, emailVerified: user.emailVerified } })
  } catch (e) {
    if (e instanceof Error && e.message === 'INVALID_TOKEN') {
      fail(res, 40011, 'token 无效', 400)
      return
    }
    if (e instanceof Error && e.message === 'TOKEN_EXPIRED') {
      fail(res, 40012, 'token 已过期', 400)
      return
    }
    fail(res, 50000, '验证失败', 500)
  }
})

router.post('/resend-verify-email', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const user = await usersRepo.getById(userId)
  if (!user) {
    fail(res, 40401, '用户不存在', 404)
    return
  }
  if (user.emailVerified) {
    ok(res, { ok: true, alreadyVerified: true })
    return
  }

  try {
    const baseUrl = getBaseUrl(req)
    const verify = await issueEmailVerify(user.id, user.email, baseUrl)
    let emailVerifyUrl: string | undefined
    let devEmailVerifyToken: string | undefined
    if (isDevEmailVerifyResult(verify)) {
      emailVerifyUrl = verify.url
      devEmailVerifyToken = verify.devToken
    }
    ok(res, {
      ok: true,
      emailSent: verify.emailSent,
      emailVerifyUrl,
      devEmailVerifyToken,
    })
  } catch {
    fail(res, 50000, '发送失败', 500)
  }
})

router.post('/logout', async (_req: Request, res: Response): Promise<void> => {
  res.clearCookie('blog_token')
  ok(res, { ok: true })
})

export default router
