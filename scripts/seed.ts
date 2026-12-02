import 'dotenv/config'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { loadSeedUsers } from '../server/seedConfig'
import { createStore } from '../server/store'
import { createSupabaseStore } from '../server/supabaseStore'

async function main() {
  const users = loadSeedUsers()
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  const store =
    supabaseUrl && supabaseKey
      ? createSupabaseStore(
          createClient(supabaseUrl, supabaseKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          }),
        )
      : createStore(
          process.env.DATA_DIR
            ? path.resolve(process.env.DATA_DIR)
            : path.resolve(process.cwd(), 'data'),
        )

  await store.init()
  const result = await store.seedUsers(users)
  const targetLabel = supabaseUrl && supabaseKey ? 'Supabase' : 'Local JSON store'
  console.log(
    `[${targetLabel}] Seed complete: ${result.inserted} inserted, ${result.skipped} already existed.`,
  )
}

main().catch((err) => {
  console.error('Seed failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
