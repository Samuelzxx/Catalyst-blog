import { Router, type Request, type Response } from 'express'
import jwt from 'jsonwebtoken'
import { ok, fail } from '../../lib/apiResponse.js'
import { UsersRepo } from '../../repositories/usersRepo.js'
import { createToken, sha256 } from '../../lib/token.js'
import { sendResetPasswordEmail, sendVerifyEmail } from '../../lib/mailer.js'
import { getUserId, requireAuth } from '../../middleware/auth.js'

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

type IssuePasswordResetResult =
  | { emailSent: true }
  | { emailSent: false; url: string; devToken: string }

function isDevPasswordResetResult(input: IssuePasswordResetResult): input is { emailSent: false; url: string; devToken: string } {
  return input.emailSent === false
}

async function issuePasswordReset(userId: string, email: string, baseUrl: string): Promise<IssuePasswordResetResult> {
  const token = createToken(24)
  const tokenHash = sha256(token)
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
  await usersRepo.setPasswordResetToken(userId, tokenHash, expiresAt)

  const url = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`
  try {
    await sendResetPasswordEmail(email, url)
    return { emailSent: true }
  } catch (e) {
    if (e instanceof Error && e.message === 'MAILER_NOT_CONFIGURED') {
      return { emailSent: false, url, devToken: token }
    }
    throw e
  }
}

function sanitizeUser(user: Awaited<ReturnType<UsersRepo['getById']>> extends infer T ? Exclude<T, null> : never) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    mutedUntil: user.mutedUntil,
  }
}

router.post('/register', async (req: Request, res: Response): Promise<void> => {
  const { username, email, password, confirmPassword } = req.body ?? {}

  if (!username || !email || !password || !confirmPassword) {
    fail(res, 40001, '参数不完整')
    return
  }
  if (String(password) !== String(confirmPassword)) {
    fail(res, 40003, '两次输入的密码不一致')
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
    const baseUrl = getBaseUrl(req)
    const verify = await issueEmailVerify(user.id, user.email, baseUrl)
    let emailVerifyUrl: string | undefined
    let devEmailVerifyToken: string | undefined
    if (isDevEmailVerifyResult(verify)) {
      emailVerifyUrl = verify.url
      devEmailVerifyToken = verify.devToken
    }

    ok(res, {
      user: sanitizeUser(user),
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
  if (!user.emailVerified) {
    fail(res, 40311, '邮箱未验证，请先激活账户', 403, { email: user.email })
    return
  }

  try {
    const accessToken = signToken({ userId: user.id, role: user.role })
    setAuthCookie(res, accessToken)
    ok(res, {
      user: sanitizeUser(user),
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
    ok(res, { ok: true, user: sanitizeUser(user) })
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

router.post('/resend-verify-email', async (req: Request, res: Response): Promise<void> => {
  const authUserId = getUserId(req) ?? undefined
  const account = typeof req.body?.account === 'string' ? req.body.account : ''
  const user = account.trim()
    ? await usersRepo.getByAccount(account)
    : authUserId
      ? await usersRepo.getById(authUserId)
      : null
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

router.post('/forgot-password', async (req: Request, res: Response): Promise<void> => {
  const account = typeof req.body?.account === 'string' ? req.body.account : ''
  if (!account.trim()) {
    fail(res, 40001, '请输入用户名或邮箱')
    return
  }

  const user = await usersRepo.getByAccount(account)
  if (!user) {
    ok(res, { ok: true, emailSent: true })
    return
  }

  try {
    const baseUrl = getBaseUrl(req)
    const result = await issuePasswordReset(user.id, user.email, baseUrl)
    let resetUrl: string | undefined
    let devResetToken: string | undefined
    if (isDevPasswordResetResult(result)) {
      resetUrl = result.url
      devResetToken = result.devToken
    }
    ok(res, {
      ok: true,
      emailSent: result.emailSent,
      resetUrl,
      devResetToken,
    })
  } catch {
    fail(res, 50000, '发送失败', 500)
  }
})

router.post('/reset-password', async (req: Request, res: Response): Promise<void> => {
  const token = typeof req.body?.token === 'string' ? req.body.token : ''
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : ''

  if (!token || !password || !confirmPassword) {
    fail(res, 40001, '参数不完整')
    return
  }
  if (password !== confirmPassword) {
    fail(res, 40003, '两次输入的密码不一致')
    return
  }

  try {
    await usersRepo.resetPasswordByTokenHash(sha256(token), password)
    ok(res, { ok: true })
  } catch (e) {
    if (e instanceof Error && e.message === 'INVALID_TOKEN') {
      fail(res, 40011, 'token 无效', 400)
      return
    }
    if (e instanceof Error && e.message === 'TOKEN_EXPIRED') {
      fail(res, 40012, 'token 已过期', 400)
      return
    }
    if (e instanceof Error && e.message === 'WEAK_PASSWORD') {
      fail(res, 40002, '密码长度至少 6 位')
      return
    }
    fail(res, 50000, '重置失败', 500)
  }
})

router.post('/change-password', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = (req as any).userId as string
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : ''
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : ''
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : ''

  if (!currentPassword || !newPassword || !confirmPassword) {
    fail(res, 40001, '参数不完整')
    return
  }
  if (newPassword !== confirmPassword) {
    fail(res, 40003, '两次输入的密码不一致')
    return
  }

  try {
    await usersRepo.changePassword(userId, currentPassword, newPassword)
    ok(res, { ok: true })
  } catch (e) {
    if (e instanceof Error && e.message === 'WRONG_PASSWORD') {
      fail(res, 40021, '当前密码不正确')
      return
    }
    if (e instanceof Error && e.message === 'WEAK_PASSWORD') {
      fail(res, 40002, '密码长度至少 6 位')
      return
    }
    fail(res, 50000, '修改失败', 500)
  }
})

router.post('/logout', async (_req: Request, res: Response): Promise<void> => {
  res.clearCookie('blog_token')
  ok(res, { ok: true })
})

export default router
