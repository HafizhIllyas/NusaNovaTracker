import { Router, type NextFunction, type Response } from 'express'
import {
  CLAIM_STATUSES,
  createClaimSchema,
  updateClaimStatusSchema,
  type ClaimStatus,
} from '../../shared/types'
import type { AuthenticatedRequest } from '../auth'
import type { ReceiptStorage } from '../storage'
import type { Store } from '../store'
import { computeUserTally } from '../tally'
import { receiptUploadMiddleware } from '../upload'

export function createClaimsRouter(options: {
  store: Store
  storage: ReceiptStorage
  requireAuth: (req: AuthenticatedRequest, res: Response, next: NextFunction) => void
  requireAdmin: (req: AuthenticatedRequest, res: Response, next: NextFunction) => void
}) {
  const router = Router()

  router.get('/', options.requireAuth, async (req: AuthenticatedRequest, res) => {
    const sessionUser = req.sessionUser!
    const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined
    const validStatus = CLAIM_STATUSES.includes(statusParam as ClaimStatus)
      ? (statusParam as ClaimStatus)
      : undefined

    if (sessionUser.role === 'admin') {
      const userIdFilter =
        typeof req.query.userId === 'string' && req.query.userId.trim()
          ? req.query.userId.trim()
          : undefined
      const claims = await options.store.listClaims({
        userId: userIdFilter,
        status: validStatus,
      })
      res.json({ success: true, data: { claims, tally: null } })
      return
    }

    const user = await options.store.findUserById(sessionUser.userId)
    if (!user) {
      res.status(401).json({ success: false, error: 'User account not found' })
      return
    }

    const allUserClaims = await options.store.listClaims({ userId: sessionUser.userId })
    const filteredClaims = validStatus
      ? allUserClaims.filter((c) => c.status === validStatus)
      : allUserClaims
    const tally = computeUserTally(user, allUserClaims)

    res.json({ success: true, data: { claims: filteredClaims, tally } })
  })

  router.post(
    '/',
    options.requireAuth,
    receiptUploadMiddleware.single('receipt'),
    async (req: AuthenticatedRequest, res) => {
      const sessionUser = req.sessionUser!
      if (!req.file) {
        res.status(400).json({ success: false, error: 'Receipt image file is required' })
        return
      }

      const parsed = createClaimSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: parsed.error.issues[0]?.message ?? 'Invalid claim payload',
        })
        return
      }

      let savedFile: { filename: string; mime: string }
      try {
        savedFile = await options.storage.save(req.file.buffer)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid receipt image'
        res.status(400).json({ success: false, error: message })
        return
      }

      try {
        const today = new Date().toISOString().slice(0, 10)
        const claim = await options.store.createClaim({
          userId: sessionUser.userId,
          username: sessionUser.username,
          amount: parsed.data.amount,
          currency: parsed.data.currency,
          merchant: parsed.data.merchant,
          receiptDate: parsed.data.receiptDate ?? today,
          category: parsed.data.category,
          notes: parsed.data.notes,
          receiptFile: savedFile.filename,
          receiptMime: savedFile.mime,
          ocrRawText: parsed.data.ocrRawText,
          ocrDetectedAmount: parsed.data.ocrDetectedAmount,
        })

        res.status(201).json({ success: true, data: { claim } })
      } catch (err) {
        await options.storage.remove(savedFile.filename)
        throw err
      }
    },
  )

  router.get('/:id/receipt', options.requireAuth, async (req: AuthenticatedRequest, res) => {
    const sessionUser = req.sessionUser!
    const claimId = String(req.params.id ?? '')
    const claim = await options.store.findClaimById(claimId)

    if (!claim) {
      res.status(404).json({ success: false, error: 'Claim not found' })
      return
    }

    if (sessionUser.role !== 'admin' && claim.userId !== sessionUser.userId) {
      res.status(403).json({ success: false, error: 'Access denied' })
      return
    }

    try {
      const fileBuffer = await options.storage.read(claim.receiptFile)
      res.setHeader('Content-Type', claim.receiptMime)
      res.setHeader('Cache-Control', 'private, max-age=3600')
      res.send(fileBuffer)
    } catch {
      res.status(404).json({ success: false, error: 'Receipt image not found' })
    }
  })

  router.patch('/:id/status', options.requireAdmin, async (req: AuthenticatedRequest, res) => {
    const sessionUser = req.sessionUser!
    const parsed = updateClaimStatusSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid status update',
      })
      return
    }

    const claimId = String(req.params.id ?? '')
    const updated = await options.store.updateClaimStatus(claimId, {
      status: parsed.data.status,
      adminNote: parsed.data.adminNote,
      reviewedBy: sessionUser.username,
    })

    if (!updated) {
      res.status(404).json({ success: false, error: 'Claim not found' })
      return
    }

    res.json({ success: true, data: { claim: updated } })
  })

  router.delete('/:id', options.requireAuth, async (req: AuthenticatedRequest, res) => {
    const sessionUser = req.sessionUser!
    const claimId = String(req.params.id ?? '')
    const existing = await options.store.findClaimById(claimId)

    if (!existing) {
      res.status(404).json({ success: false, error: 'Claim not found' })
      return
    }

    const isOwner = existing.userId === sessionUser.userId
    if (sessionUser.role !== 'admin' && !isOwner) {
      res.status(403).json({ success: false, error: 'Access denied' })
      return
    }

    if (sessionUser.role !== 'admin' && existing.status !== 'pending') {
      res.status(409).json({
        success: false,
        error: 'Only pending claims can be deleted after submission',
      })
      return
    }

    await options.store.deleteClaim(claimId)
    await options.storage.remove(existing.receiptFile)

    res.json({ success: true, data: { deletedId: claimId } })
  })

  return router
}
