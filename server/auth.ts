import crypto from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import type { Role } from '../shared/types'

export const SESSION_COOKIE_NAME = 'cp_session'
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

export interface SessionPayload {
  readonly userId: string
  readonly username: string
  readonly role: Role
}

interface InternalTokenPayload extends SessionPayload {
  readonly exp: number
}

export interface AuthenticatedRequest extends Request {
  sessionUser?: SessionPayload
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false

  const [salt, keyHex] = parts
  if (!salt || !keyHex) return false

  try {
    const keyBuffer = Buffer.from(keyHex, 'hex')
    const derived = crypto.scryptSync(password, salt, 64)
    if (keyBuffer.length !== derived.length) return false
    return crypto.timingSafeEqual(keyBuffer, derived)
  } catch {
    return false
  }
}

export function signSessionToken(
  payload: SessionPayload,
  secret: string,
  ttlMs = SESSION_TTL_MS,
): string {
  const fullPayload: InternalTokenPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  }
  const encodedPayload = Buffer.from(JSON.stringify(fullPayload)).toString('base64url')
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url')
  return `${encodedPayload}.${signature}`
}

export function verifySessionToken(
  token: string,
  secret: string,
): SessionPayload | null {
  if (!token || !secret) return null
  const parts = token.split('.')
  if (parts.length !== 2) return null

  const [encodedPayload, providedSig] = parts
  if (!encodedPayload || !providedSig) return null

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url')

  const providedBuf = Buffer.from(providedSig)
  const expectedBuf = Buffer.from(expectedSig)
  if (providedBuf.length !== expectedBuf.length) return null
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as InternalTokenPayload

    if (
      typeof parsed.userId !== 'string' ||
      typeof parsed.username !== 'string' ||
      (parsed.role !== 'user' && parsed.role !== 'admin') ||
      typeof parsed.exp !== 'number'
    ) {
      return null
    }

    if (Date.now() > parsed.exp) {
      return null
    }

    return {
      userId: parsed.userId,
      username: parsed.username,
      role: parsed.role,
    }
  } catch {
    return null
  }
}

export function createAuthMiddleware(secret: string) {
  function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined
    const session = token ? verifySessionToken(token, secret) : null

    if (!session) {
      res.status(401).json({ success: false, error: 'Authentication required' })
      return
    }

    req.sessionUser = session
    next()
  }

  function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    requireAuth(req, res, () => {
      if (req.sessionUser?.role !== 'admin') {
        res.status(403).json({ success: false, error: 'Administrator access required' })
        return
      }
      next()
    })
  }

  return { requireAuth, requireAdmin }
}

export function createAuthRateLimiter(options?: {
  readonly maxAttempts?: number
  readonly windowMs?: number
  readonly disabled?: boolean
}) {
  const maxAttempts = options?.maxAttempts ?? 30
  const windowMs = options?.windowMs ?? 15 * 60 * 1000
  const disabled = options?.disabled ?? false
  const buckets = new Map<string, { count: number; resetAt: number }>()

  return function authRateLimiter(req: Request, res: Response, next: NextFunction): void {
    if (disabled) {
      next()
      return
    }

    const ip = req.ip || 'unknown'
    const now = Date.now()
    const entry = buckets.get(ip)

    if (!entry || now > entry.resetAt) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs })
      next()
      return
    }

    if (entry.count >= maxAttempts) {
      res.status(429).json({
        success: false,
        error: 'Too many authentication attempts. Please try again later.',
      })
      return
    }

    buckets.set(ip, { count: entry.count + 1, resetAt: entry.resetAt })
    next()
  }
}
