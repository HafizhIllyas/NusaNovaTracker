import fs from 'node:fs'
import path from 'node:path'
import cookieParser from 'cookie-parser'
import express, { type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'
import { createAuthMiddleware } from './auth'
import { createAuthRouter } from './routes/auth.routes'
import { createClaimsRouter } from './routes/claims.routes'
import { createOverviewRouter } from './routes/overview.routes'
import { createUsersRouter } from './routes/users.routes'
import type { SeedUserInput } from './seedConfig'
import { createLocalReceiptStorage, type ReceiptStorage } from './storage'
import { createStore, type Store } from './store'

export interface CreateAppOptions {
  readonly dataDir?: string
  readonly store?: Store
  readonly storage?: ReceiptStorage
  readonly seedUsers?: readonly SeedUserInput[]
  readonly sessionSecret: string
  readonly disableRateLimit?: boolean
  readonly staticDistDir?: string
}

export async function createApp(options: CreateAppOptions) {
  const app = express()
  app.set('trust proxy', 1)

  const resolvedDataDir = options.dataDir ?? path.resolve(process.cwd(), 'data')
  const store = options.store ?? createStore(resolvedDataDir, options.seedUsers ?? [])
  const storage =
    options.storage ??
    createLocalReceiptStorage(path.join(resolvedDataDir, 'uploads'))

  await store.init()

  const { requireAuth, requireAdmin } = createAuthMiddleware(options.sessionSecret)

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'same-origin')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    next()
  })

  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok' } })
  })

  app.use(
    '/api/auth',
    createAuthRouter({
      store,
      sessionSecret: options.sessionSecret,
      requireAuth,
      disableRateLimit: options.disableRateLimit,
    }),
  )
  app.use(
    '/api/claims',
    createClaimsRouter({
      store,
      storage,
      requireAuth,
      requireAdmin,
    }),
  )
  app.use(
    '/api/overview',
    createOverviewRouter({
      store,
      requireAdmin,
    }),
  )
  app.use(
    '/api/users',
    createUsersRouter({
      store,
      requireAdmin,
    }),
  )

  // Serve built Vite client if present
  const distDir = options.staticDistDir ?? path.resolve(process.cwd(), 'dist')
  const indexHtmlPath = path.join(distDir, 'index.html')
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(distDir))
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(indexHtmlPath)
    })
  }

  // Global error handler — never expose internal stack traces
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      const msg =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Receipt image exceeds the 10MB limit'
          : err.message
      res.status(400).json({ success: false, error: msg })
      return
    }

    const status =
      typeof (err as { statusCode?: unknown })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500
    const message =
      status < 500 && err instanceof Error ? err.message : 'Internal server error'

    res.status(status).json({ success: false, error: message })
  })

  return app
}
