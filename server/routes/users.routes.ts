import { Router, type NextFunction, type Response } from 'express'
import { registerSchema } from '../../shared/types'
import type { AuthenticatedRequest } from '../auth'
import type { Store } from '../store'

export function createUsersRouter(options: {
  store: Store
  requireAdmin: (req: AuthenticatedRequest, res: Response, next: NextFunction) => void
}) {
  const router = Router()

  router.post('/', options.requireAdmin, async (req, res) => {
    const parsed = registerSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid member details',
      })
      return
    }

    const user = await options.store.createUser({
      username: parsed.data.username,
      password: parsed.data.password,
      displayName: parsed.data.displayName,
      role: 'user',
    })

    res.status(201).json({ success: true, data: { user } })
  })

  return router
}
