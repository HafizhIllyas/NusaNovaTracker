import 'dotenv/config'
import crypto from 'node:crypto'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { createApp } from './app'
import { loadSeedUsers } from './seedConfig'
import { createLocalReceiptStorage, createSupabaseReceiptStorage } from './storage'
import { createStore } from './store'
import { createSupabaseStore } from './supabaseStore'

const PORT = Number(process.env.PORT ?? 3001)
const IS_PROD = process.env.NODE_ENV === 'production'

function resolveSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim()
  if (IS_PROD) {
    if (!configured || configured.length < 32) {
      throw new Error(
        'SESSION_SECRET must be set to at least 32 characters in production.',
      )
    }
    return configured
  }
  return configured || crypto.randomBytes(32).toString('hex')
}

async function main() {
  const sessionSecret = resolveSessionSecret()
  const seedUsers = loadSeedUsers()

  const supabaseUrl = process.env.SUPABASE_URL?.trim()
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const supabaseBucket = process.env.SUPABASE_BUCKET?.trim() || 'receipts'

  let appMode = 'Local JSON store'
  let app: Awaited<ReturnType<typeof createApp>>

  if (supabaseUrl && supabaseKey) {
    const client = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    appMode = `Supabase (${supabaseBucket} bucket)`
    app = await createApp({
      store: createSupabaseStore(client, seedUsers),
      storage: createSupabaseReceiptStorage(client, supabaseBucket),
      sessionSecret,
    })
  } else {
    const dataDir = process.env.DATA_DIR
      ? path.resolve(process.env.DATA_DIR)
      : path.resolve(process.cwd(), 'data')
    app = await createApp({
      store: createStore(dataDir, seedUsers),
      storage: createLocalReceiptStorage(path.join(dataDir, 'uploads')),
      sessionSecret,
    })
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClaimProof API listening on http://0.0.0.0:${PORT} [${appMode}]`)
  })
}

main().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err)
  process.exit(1)
})
