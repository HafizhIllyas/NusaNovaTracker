import { Router, type Response } from 'express'
import { loginSchema } from '../../shared/types'
import {
  SESSION_COOKIE_NAME,
  createAuthRateLimiter,
  signSessionToken,
  verifyPassword,
  type AuthenticatedRequest,
} from '../auth'
import { toPublicUser, type Store } from '../store'

const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_MAX_AGE_MS,
    path: '/',
  })
}

export function createAuthRouter(options: {
  store: Store
  sessionSecret: string
  requireAuth: (req: AuthenticatedRequest, res: Response, next: () => void) => void
  disableRateLimit?: boolean
}) {
  const router = Router()
  const rateLimiter = createAuthRateLimiter({ disabled: options.disableRateLimit })

  router.post('/login', rateLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid login credentials',
      })
      return
    }

    const user = await options.store.findUserByUsername(parsed.data.username)
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({
        success: false,
        error: 'Invalid username or password',
      })
      return
    }

    const publicUser = toPublicUser(user)
    const token = signSessionToken(
      { userId: publicUser.id, username: publicUser.username, role: publicUser.role },
      options.sessionSecret,
    )
    setSessionCookie(res, token)

    res.json({ success: true, data: { user: publicUser } })
  })

  router.post('/register', rateLimiter, (_req, res) => {
    res.status(403).json({
      success: false,
      error: 'Public registration is disabled. Contact an administrator.',
    })
  })

  router.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' })
    res.json({ success: true, data: { loggedOut: true } })
  })

  router.get('/me', options.requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.sessionUser
      ? await options.store.findUserById(req.sessionUser.userId)
      : undefined
    if (!user) {
      res.status(401).json({ success: false, error: 'Session no longer valid' })
      return
    }
    res.json({ success: true, data: { user } })
  })

  return router
}
