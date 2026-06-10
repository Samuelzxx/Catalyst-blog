import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { fail } from '../lib/apiResponse.js'
import { UsersRepo } from '../repositories/usersRepo.js'
import type { UserRole } from '../repositories/types.js'

type JwtPayload = { userId: string; role?: UserRole }

function getTokenFromRequest(req: Request): string | null {
  const header = req.headers.authorization
  if (header && header.startsWith('Bearer ')) {
    return header.slice('Bearer '.length).trim()
  }

  const cookie = (req as any).cookies?.blog_token as string | undefined
  return cookie ?? null
}

export function getUserId(req: Request): string | null {
  const token = getTokenFromRequest(req)
  if (!token) return null

  const secret = process.env.JWT_SECRET
  if (!secret) return null

  try {
    const payload = jwt.verify(token, secret) as JwtPayload
    return payload.userId
  } catch {
    return null
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const userId = getUserId(req)
  if (!userId) {
    fail(res, 40101, '未登录或登录已失效', 401)
    return
  }

  ;(req as any).userId = userId
  next()
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = getTokenFromRequest(req)
  if (!token) {
    fail(res, 40101, '未登录或登录已失效', 401)
    return
  }

  const secret = process.env.JWT_SECRET
  if (!secret) {
    fail(res, 50001, '服务端未配置 JWT_SECRET', 500)
    return
  }

  let userId: string | null = null
  try {
    const payload = jwt.verify(token, secret) as JwtPayload
    userId = payload.userId
  } catch {
    fail(res, 40101, '未登录或登录已失效', 401)
    return
  }

  const usersRepo = new UsersRepo()
  const user = await usersRepo.getById(userId)
  if (!user) {
    fail(res, 40101, '未登录或登录已失效', 401)
    return
  }

  if (user.role !== 'admin' && user.role !== 'owner') {
    fail(res, 40301, '无管理员权限', 403)
    return
  }

  ;(req as any).userId = userId
  ;(req as any).userRole = user.role
  next()
}

export async function requireNotMuted(req: Request, res: Response, next: NextFunction): Promise<void> {
  const userId = (req as any).userId as string | undefined
  if (!userId) {
    fail(res, 40101, '未登录或登录已失效', 401)
    return
  }

  const usersRepo = new UsersRepo()
  const user = await usersRepo.getById(userId)
  if (!user) {
    fail(res, 40101, '未登录或登录已失效', 401)
    return
  }

  if (user.mutedUntil) {
    const exp = Date.parse(user.mutedUntil)
    if (exp && exp > Date.now()) {
      fail(res, 40311, `已被禁言至 ${new Date(exp).toLocaleString()}`, 403)
      return
    }
  }

  next()
}
