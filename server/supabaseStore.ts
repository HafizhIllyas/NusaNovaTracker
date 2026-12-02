import crypto from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  ClaimRecord,
  ClaimStatus,
  CurrencyCode,
  ExpenseCategory,
  Role,
  UserPublic,
  UserRecord,
} from '../shared/types'
import { hashPassword } from './auth'
import type { SeedUserInput } from './seedConfig'
import type { CreateClaimInput, Store } from './store'

interface DbUserRow {
  id: string
  username: string
  display_name: string
  role: Role
  password_hash: string
  created_at: string
}

interface DbClaimRow {
  id: string
  user_id: string
  username: string
  amount: number | string
  currency: CurrencyCode
  merchant: string
  receipt_date: string
  category: ExpenseCategory
  notes: string
  status: ClaimStatus
  receipt_file: string
  receipt_mime: string
  ocr_raw_text: string
  ocr_detected_amount: number | string | null
  admin_note: string
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
  updated_at: string
}

function mapUserRecord(row: DbUserRow): UserRecord {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
  }
}

function mapUserPublic(row: Omit<DbUserRow, 'password_hash'>): UserPublic {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    createdAt: row.created_at,
  }
}

function mapClaim(row: DbClaimRow): ClaimRecord {
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    amount: Number(row.amount),
    currency: row.currency,
    merchant: row.merchant,
    receiptDate: String(row.receipt_date).slice(0, 10),
    category: row.category,
    notes: row.notes ?? '',
    status: row.status,
    receiptFile: row.receipt_file,
    receiptMime: row.receipt_mime,
    ocrRawText: row.ocr_raw_text ?? '',
    ocrDetectedAmount:
      row.ocr_detected_amount !== null && row.ocr_detected_amount !== undefined
        ? Number(row.ocr_detected_amount)
        : null,
    adminNote: row.admin_note ?? '',
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function createSupabaseStore(
  client: SupabaseClient,
  initialSeeds: readonly SeedUserInput[] = [],
): Store {
  let initialized = false

  async function seedUsersInternal(
    users: readonly SeedUserInput[],
  ): Promise<{ inserted: number; skipped: number }> {
    if (users.length === 0) return { inserted: 0, skipped: 0 }

    const { data: existingRows, error: listErr } = await client
      .from('users')
      .select('username')
    if (listErr) {
      throw new Error(`Supabase user lookup failed: ${listErr.message}`)
    }

    const existingNames = new Set(
      (existingRows ?? []).map((r: { username: string }) => r.username.trim().toLowerCase()),
    )

    const now = new Date().toISOString()
    const rowsToInsert: Array<{
      id: string
      username: string
      display_name: string
      role: Role
      password_hash: string
      created_at: string
    }> = []

    for (const seed of users) {
      const lower = seed.username.trim().toLowerCase()
      if (existingNames.has(lower)) continue
      existingNames.add(lower)
      rowsToInsert.push({
        id: crypto.randomUUID(),
        username: seed.username.trim(),
        display_name: seed.displayName?.trim() || seed.username.trim(),
        role: seed.role,
        password_hash: hashPassword(seed.password),
        created_at: now,
      })
    }

    if (rowsToInsert.length > 0) {
      const { error: insertErr } = await client.from('users').insert(rowsToInsert)
      if (insertErr) {
        throw new Error(`Supabase seed insert failed: ${insertErr.message}`)
      }
    }

    return {
      inserted: rowsToInsert.length,
      skipped: users.length - rowsToInsert.length,
    }
  }

  return {
    async init(): Promise<void> {
      if (initialized) return
      if (initialSeeds.length > 0) {
        await seedUsersInternal(initialSeeds)
      }
      initialized = true
    },

    seedUsers: seedUsersInternal,

    async findUserByUsername(username: string): Promise<UserRecord | undefined> {
      const lower = username.trim().toLowerCase()
      const { data, error } = await client
        .from('users')
        .select('id, username, display_name, role, password_hash, created_at')
        .eq('username_lower', lower)
        .maybeSingle()

      if (error) throw new Error(`Supabase query failed: ${error.message}`)
      return data ? mapUserRecord(data as DbUserRow) : undefined
    },

    async findUserById(id: string): Promise<UserPublic | undefined> {
      const { data, error } = await client
        .from('users')
        .select('id, username, display_name, role, created_at')
        .eq('id', id)
        .maybeSingle()

      if (error) throw new Error(`Supabase query failed: ${error.message}`)
      return data ? mapUserPublic(data as Omit<DbUserRow, 'password_hash'>) : undefined
    },

    async listUsers(): Promise<readonly UserPublic[]> {
      const { data, error } = await client
        .from('users')
        .select('id, username, display_name, role, created_at')
        .order('username', { ascending: true })

      if (error) throw new Error(`Supabase query failed: ${error.message}`)
      return (data ?? []).map((r) =>
        mapUserPublic(r as Omit<DbUserRow, 'password_hash'>),
      )
    },

    async createUser(input): Promise<UserPublic> {
      const newRow = {
        id: crypto.randomUUID(),
        username: input.username.trim(),
        display_name: input.displayName?.trim() || input.username.trim(),
        role: input.role ?? 'user',
        password_hash: hashPassword(input.password),
        created_at: new Date().toISOString(),
      }

      const { data, error } = await client
        .from('users')
        .insert(newRow)
        .select('id, username, display_name, role, created_at')
        .single()

      if (error) {
        if (error.code === '23505') {
          const dupErr = new Error('Username already exists') as Error & {
            statusCode?: number
          }
          dupErr.statusCode = 409
          throw dupErr
        }
        throw new Error(`Supabase createUser failed: ${error.message}`)
      }

      return mapUserPublic(data as Omit<DbUserRow, 'password_hash'>)
    },

    async listClaims(filter): Promise<readonly ClaimRecord[]> {
      let query = client
        .from('claims')
        .select('*')
        .order('created_at', { ascending: false })

      if (filter?.userId) query = query.eq('user_id', filter.userId)
      if (filter?.status) query = query.eq('status', filter.status)

      const { data, error } = await query
      if (error) throw new Error(`Supabase listClaims failed: ${error.message}`)
      return (data ?? []).map((r) => mapClaim(r as DbClaimRow))
    },

    async findClaimById(id: string): Promise<ClaimRecord | undefined> {
      const { data, error } = await client
        .from('claims')
        .select('*')
        .eq('id', id)
        .maybeSingle()

      if (error) throw new Error(`Supabase findClaimById failed: ${error.message}`)
      return data ? mapClaim(data as DbClaimRow) : undefined
    },

    async createClaim(input: CreateClaimInput): Promise<ClaimRecord> {
      const now = new Date().toISOString()
      const row = {
        id: crypto.randomUUID(),
        user_id: input.userId,
        username: input.username,
        amount: Math.round(input.amount * 100) / 100,
        currency: input.currency,
        merchant: input.merchant,
        receipt_date: input.receiptDate,
        category: input.category,
        notes: input.notes,
        status: 'pending' as ClaimStatus,
        receipt_file: input.receiptFile,
        receipt_mime: input.receiptMime,
        ocr_raw_text: input.ocrRawText,
        ocr_detected_amount: input.ocrDetectedAmount,
        admin_note: '',
        reviewed_by: null,
        reviewed_at: null,
        created_at: now,
        updated_at: now,
      }

      const { data, error } = await client
        .from('claims')
        .insert(row)
        .select('*')
        .single()

      if (error) throw new Error(`Supabase createClaim failed: ${error.message}`)
      return mapClaim(data as DbClaimRow)
    },

    async updateClaimStatus(id, update): Promise<ClaimRecord | undefined> {
      const now = new Date().toISOString()
      const patch: Record<string, unknown> = {
        status: update.status,
        reviewed_by: update.reviewedBy,
        reviewed_at: now,
        updated_at: now,
      }
      if (update.adminNote !== undefined) {
        patch.admin_note = update.adminNote
      }

      const { data, error } = await client
        .from('claims')
        .update(patch)
        .eq('id', id)
        .select('*')
        .maybeSingle()

      if (error) throw new Error(`Supabase updateClaimStatus failed: ${error.message}`)
      return data ? mapClaim(data as DbClaimRow) : undefined
    },

    async deleteClaim(id: string): Promise<ClaimRecord | undefined> {
      const { data, error } = await client
        .from('claims')
        .delete()
        .eq('id', id)
        .select('*')
        .maybeSingle()

      if (error) throw new Error(`Supabase deleteClaim failed: ${error.message}`)
      return data ? mapClaim(data as DbClaimRow) : undefined
    },
  }
}
