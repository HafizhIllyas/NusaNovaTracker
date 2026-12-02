import { Router, type NextFunction, type Response } from 'express'
import type { AuthenticatedRequest } from '../auth'
import type { Store } from '../store'
import { computeAdminOverview } from '../tally'

export function createOverviewRouter(options: {
  store: Store
  requireAdmin: (req: AuthenticatedRequest, res: Response, next: NextFunction) => void
}) {
  const router = Router()

  router.get('/', options.requireAdmin, async (_req, res) => {
    const [users, claims] = await Promise.all([
      options.store.listUsers(),
      options.store.listClaims(),
    ])
    const overview = computeAdminOverview(users, claims)
    res.json({ success: true, data: overview })
  })

  return router
}
