import { nanoid } from 'nanoid'
import bcrypt from 'bcryptjs'
import { JsonDb } from './jsonDb.js'
import type { User, UserRole } from './types.js'

const USERS_FILE = 'users.json'

export class UsersRepo {
  private db: JsonDb

  constructor(db = new JsonDb()) {
    this.db = db
  }

  async list(): Promise<User[]> {
    const users = await this.db.read<any[]>(USERS_FILE, [])
    return users.map((u, idx) => {
      const role: UserRole =
        u?.role === 'owner' || u?.role === 'admin' || u?.role === 'user' ? u.role : idx === 0 ? 'admin' : 'user'

      const emailVerified = typeof u?.emailVerified === 'boolean' ? u.emailVerified : false
      const emailVerifyTokenHash = typeof u?.emailVerifyTokenHash === 'string' ? u.emailVerifyTokenHash : null
      const emailVerifyExpiresAt = typeof u?.emailVerifyExpiresAt === 'string' ? u.emailVerifyExpiresAt : null
      const passwordResetTokenHash = typeof u?.passwordResetTokenHash === 'string' ? u.passwordResetTokenHash : null
      const passwordResetExpiresAt = typeof u?.passwordResetExpiresAt === 'string' ? u.passwordResetExpiresAt : null
      const mutedUntil = typeof u?.mutedUntil === 'string' ? u.mutedUntil : null

      return {
        ...u,
        role,
        emailVerified,
        emailVerifyTokenHash,
        emailVerifyExpiresAt,
        passwordResetTokenHash,
        passwordResetExpiresAt,
        mutedUntil,
      }
    }) as User[]
  }

  async getById(id: string): Promise<User | null> {
    const users = await this.list()
    return users.find(u => u.id === id) ?? null
  }

  async getByAccount(account: string): Promise<User | null> {
    const q = account.trim().toLowerCase()
    const users = await this.list()
    return users.find(u => u.username.toLowerCase() === q || u.email.toLowerCase() === q) ?? null
  }

  async getByEmail(email: string): Promise<User | null> {
    const q = email.trim().toLowerCase()
    const users = await this.list()
    return users.find(u => u.email.toLowerCase() === q) ?? null
  }

  async create(input: { username: string; email: string; password: string }): Promise<User> {
    const users = await this.list()
    const usernameKey = input.username.trim().toLowerCase()
    const emailKey = input.email.trim().toLowerCase()

    const dupUsername = users.some(u => u.username.toLowerCase() === usernameKey)
    if (dupUsername) throw new Error('DUPLICATE_USERNAME')
    const dupEmail = users.some(u => u.email.toLowerCase() === emailKey)
    if (dupEmail) throw new Error('DUPLICATE_EMAIL')

    const now = new Date().toISOString()
    const ownerUsername = (process.env.OWNER_USERNAME || '').trim().toLowerCase()
    const ownerEmail = (process.env.OWNER_EMAIL || '').trim().toLowerCase()

    const isOwner =
      (ownerUsername && usernameKey === ownerUsername) || (ownerEmail && emailKey === ownerEmail)

    const role: UserRole = isOwner ? 'owner' : users.length === 0 ? 'admin' : 'user'
    const user: User = {
      id: nanoid(),
      username: input.username.trim(),
      email: input.email.trim(),
      passwordHash: await bcrypt.hash(input.password, 10),
      role,
      emailVerified: false,
      emailVerifyTokenHash: null,
      emailVerifyExpiresAt: null,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
      mutedUntil: null,
      createdAt: now,
    }

    await this.db.write(USERS_FILE, [...users, user])
    return user
  }

  async verifyPassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.passwordHash)
  }

  async setPassword(userId: string, password: string): Promise<User> {
    const pwd = password
    if (pwd.length < 6) throw new Error('WEAK_PASSWORD')

    const users = await this.list()
    const idx = users.findIndex(u => u.id === userId)
    if (idx === -1) throw new Error('NOT_FOUND')

    const next = users.slice()
    next[idx] = {
      ...next[idx],
      passwordHash: await bcrypt.hash(pwd, 10),
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
    }
    await this.db.write(USERS_FILE, next)
    return next[idx]
  }

  async updateProfile(userId: string, input: { username?: string }): Promise<User> {
    const users = await this.list()
    const idx = users.findIndex(u => u.id === userId)
    if (idx === -1) throw new Error('NOT_FOUND')

    const next = users.slice()
    const current = next[idx]
    const username = input.username?.trim()

    if (username && username.toLowerCase() !== current.username.toLowerCase()) {
      const duplicate = users.some(u => u.id !== userId && u.username.toLowerCase() === username.toLowerCase())
      if (duplicate) throw new Error('DUPLICATE_USERNAME')
      current.username = username
    }

    next[idx] = current
    await this.db.write(USERS_FILE, next)
    return next[idx]
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<User> {
    const user = await this.getById(userId)
    if (!user) throw new Error('NOT_FOUND')

    const matched = await this.verifyPassword(user, currentPassword)
    if (!matched) throw new Error('WRONG_PASSWORD')

    return this.setPassword(userId, newPassword)
  }

  async setRole(userId: string, role: UserRole): Promise<User> {
    const users = await this.list()
    const idx = users.findIndex(u => u.id === userId)
    if (idx === -1) {
      throw new Error('NOT_FOUND')
    }

    const next = users.slice()
    next[idx] = { ...next[idx], role }
    await this.db.write(USERS_FILE, next)
    return next[idx]
  }

  async setMutedUntil(userId: string, mutedUntil: string | null): Promise<User> {
    const users = await this.list()
    const idx = users.findIndex(u => u.id === userId)
    if (idx === -1) throw new Error('NOT_FOUND')

    const next = users.slice()
    next[idx] = { ...next[idx], mutedUntil }
    await this.db.write(USERS_FILE, next)
    return next[idx]
  }

  async ensureOwnerFromEnv(): Promise<void> {
    const ownerUsername = (process.env.OWNER_USERNAME || '').trim().toLowerCase()
    const ownerEmail = (process.env.OWNER_EMAIL || '').trim().toLowerCase()
    if (!ownerUsername && !ownerEmail) return

    const users = await this.list()
    const idx = users.findIndex(
      u =>
        (ownerUsername && u.username.toLowerCase() === ownerUsername) ||
        (ownerEmail && u.email.toLowerCase() === ownerEmail),
    )
    if (idx === -1) return
    if (users[idx].role === 'owner') return

    const next = users.slice()
    next[idx] = { ...next[idx], role: 'owner' }
    await this.db.write(USERS_FILE, next)
  }

  async setEmailVerifyToken(userId: string, tokenHash: string, expiresAt: string): Promise<void> {
    const users = await this.list()
    const idx = users.findIndex(u => u.id === userId)
    if (idx === -1) throw new Error('NOT_FOUND')

    const next = users.slice()
    next[idx] = {
      ...next[idx],
      emailVerifyTokenHash: tokenHash,
      emailVerifyExpiresAt: expiresAt,
    }
    await this.db.write(USERS_FILE, next)
  }

  async verifyEmailByTokenHash(tokenHash: string): Promise<User> {
    const users = await this.list()
    const now = Date.now()

    const idx = users.findIndex(u => u.emailVerifyTokenHash === tokenHash)
    if (idx === -1) throw new Error('INVALID_TOKEN')

    const exp = users[idx].emailVerifyExpiresAt ? Date.parse(users[idx].emailVerifyExpiresAt) : 0
    if (!exp || exp < now) throw new Error('TOKEN_EXPIRED')

    const next = users.slice()
    next[idx] = {
      ...next[idx],
      emailVerified: true,
      emailVerifyTokenHash: null,
      emailVerifyExpiresAt: null,
    }
    await this.db.write(USERS_FILE, next)
    return next[idx]
  }

  async setPasswordResetToken(userId: string, tokenHash: string, expiresAt: string): Promise<void> {
    const users = await this.list()
    const idx = users.findIndex(u => u.id === userId)
    if (idx === -1) throw new Error('NOT_FOUND')

    const next = users.slice()
    next[idx] = {
      ...next[idx],
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: expiresAt,
    }
    await this.db.write(USERS_FILE, next)
  }

  async resetPasswordByTokenHash(tokenHash: string, password: string): Promise<User> {
    const users = await this.list()
    const now = Date.now()

    const idx = users.findIndex(u => u.passwordResetTokenHash === tokenHash)
    if (idx === -1) throw new Error('INVALID_TOKEN')

    const exp = users[idx].passwordResetExpiresAt ? Date.parse(users[idx].passwordResetExpiresAt) : 0
    if (!exp || exp < now) throw new Error('TOKEN_EXPIRED')

    if (password.length < 6) throw new Error('WEAK_PASSWORD')

    const next = users.slice()
    next[idx] = {
      ...next[idx],
      passwordHash: await bcrypt.hash(password, 10),
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
    }
    await this.db.write(USERS_FILE, next)
    return next[idx]
  }
}
