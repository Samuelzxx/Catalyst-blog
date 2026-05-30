import crypto from 'crypto'

export function createToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex')
}

export function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex')
}

