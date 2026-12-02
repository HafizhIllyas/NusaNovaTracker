import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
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

interface StoreSchema {
  readonly users: readonly UserRecord[]
  readonly claims: readonly ClaimRecord[]
}

export interface CreateClaimInput {
  readonly userId: string
  readonly username: string
  readonly amount: number
  readonly currency: CurrencyCode
  readonly merchant: string
  readonly receiptDate: string
  readonly category: ExpenseCategory
  readonly notes: string
  readonly receiptFile: string
  readonly receiptMime: string
  readonly ocrRawText: string
  readonly ocrDetectedAmount: number | null
}

export function toPublicUser(user: UserRecord): UserPublic {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
  }
}

export interface Store {
  readonly uploadsDir?: string
  init(): Promise<void>
  seedUsers(users: readonly SeedUserInput[]): Promise<{ inserted: number; skipped: number }>
  findUserByUsername(username: string): Promise<UserRecord | undefined>
  findUserById(id: string): Promise<UserPublic | undefined>
  listUsers(): Promise<readonly UserPublic[]>
  createUser(input: {
    username: string
    password: string
    displayName?: string
    role?: Role
  }): Promise<UserPublic>
  listClaims(filter?: { userId?: string; status?: ClaimStatus }): Promise<readonly ClaimRecord[]>
  findClaimById(id: string): Promise<ClaimRecord | undefined>
  createClaim(input: CreateClaimInput): Promise<ClaimRecord>
  updateClaimStatus(
    id: string,
    update: { status: ClaimStatus; adminNote?: string; reviewedBy: string },
  ): Promise<ClaimRecord | undefined>
  deleteClaim(id: string): Promise<ClaimRecord | undefined>
}

function buildSeedRecords(
  seeds: readonly SeedUserInput[],
  existingUsers: readonly UserRecord[],
): UserRecord[] {
  const existingNames = new Set(
    existingUsers.map((u) => u.username.trim().toLowerCase()),
  )
  const now = new Date().toISOString()
  const additions: UserRecord[] = []

  for (const seed of seeds) {
    const lower = seed.username.trim().toLowerCase()
    if (existingNames.has(lower)) continue
    existingNames.add(lower)
    additions.push({
      id: crypto.randomUUID(),
      username: seed.username.trim(),
      displayName: seed.displayName?.trim() || seed.username.trim(),
      role: seed.role,
      passwordHash: hashPassword(seed.password),
      createdAt: now,
    })
  }

  return additions
}

export function createStore(
  dataDir: string,
  initialSeeds: readonly SeedUserInput[] = [],
): Store {
  const storePath = path.join(dataDir, 'store.json')
  const uploadsDir = path.join(dataDir, 'uploads')

  let initialized = false
  let state: StoreSchema = { users: [], claims: [] }
  let writeChain = Promise.resolve()

  async function persistAtomic(nextState: StoreSchema): Promise<void> {
    const tmpPath = path.join(dataDir, `store.json.${crypto.randomUUID()}.tmp`)
    const serialized = JSON.stringify(nextState, null, 2)
    await fs.writeFile(tmpPath, serialized, 'utf8')
    try {
      await fs.rename(tmpPath, storePath)
    } catch {
      // Windows fallback when destination is briefly locked
      await fs.copyFile(tmpPath, storePath)
      await fs.unlink(tmpPath).catch(() => undefined)
    }
  }

  function enqueueMutation<T>(fn: () => Promise<T> | T): Promise<T> {
    const run = writeChain.then(async () => {
      await ensureInit()
      return fn()
    })
    writeChain = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  async function ensureInit(): Promise<void> {
    if (initialized) return

    await fs.mkdir(dataDir, { recursive: true })
    await fs.mkdir(uploadsDir, { recursive: true })

    try {
      const raw = await fs.readFile(storePath, 'utf8')
      const parsed = JSON.parse(raw) as Partial<StoreSchema>
      const existingUsers = Array.isArray(parsed.users) ? parsed.users : []
      const existingClaims = Array.isArray(parsed.claims) ? parsed.claims : []
      const missingSeeds = buildSeedRecords(initialSeeds, existingUsers)

      state = {
        users: [...existingUsers, ...missingSeeds],
        claims: existingClaims,
      }

      if (missingSeeds.length > 0) {
        await persistAtomic(state)
      }
    } catch {
      const seededUsers = buildSeedRecords(initialSeeds, [])
      state = {
        users: seededUsers,
        claims: [],
      }
      await persistAtomic(state)
    }

    initialized = true
  }

  return {
    uploadsDir,

    async init(): Promise<void> {
      await ensureInit()
    },

    seedUsers(users) {
      return enqueueMutation(async () => {
        const additions = buildSeedRecords(users, state.users)
        const skipped = users.length - additions.length
        if (additions.length > 0) {
          const nextState: StoreSchema = {
            ...state,
            users: [...state.users, ...additions],
          }
          await persistAtomic(nextState)
          state = nextState
        }
        return { inserted: additions.length, skipped }
      })
    },

    async findUserByUsername(username: string): Promise<UserRecord | undefined> {
      await ensureInit()
      const lower = username.trim().toLowerCase()
      const found = state.users.find((u) => u.username.toLowerCase() === lower)
      return found ? { ...found } : undefined
    },

    async findUserById(id: string): Promise<UserPublic | undefined> {
      await ensureInit()
      const found = state.users.find((u) => u.id === id)
      return found ? toPublicUser(found) : undefined
    },

    async listUsers(): Promise<readonly UserPublic[]> {
      await ensureInit()
      return state.users.map(toPublicUser)
    },

    createUser(input) {
      return enqueueMutation(async () => {
        const duplicate = state.users.some(
          (u) => u.username.toLowerCase() === input.username.trim().toLowerCase(),
        )
        if (duplicate) {
          const err = new Error('Username already exists') as Error & { statusCode?: number }
          err.statusCode = 409
          throw err
        }

        const newUser: UserRecord = {
          id: crypto.randomUUID(),
          username: input.username.trim(),
          displayName: input.displayName?.trim() || input.username.trim(),
          role: input.role ?? 'user',
          passwordHash: hashPassword(input.password),
          createdAt: new Date().toISOString(),
        }

        const nextState: StoreSchema = {
          ...state,
          users: [...state.users, newUser],
        }
        await persistAtomic(nextState)
        state = nextState

        return toPublicUser(newUser)
      })
    },

    async listClaims(filter): Promise<readonly ClaimRecord[]> {
      await ensureInit()
      return state.claims
        .filter((claim) => {
          if (filter?.userId && claim.userId !== filter.userId) return false
          if (filter?.status && claim.status !== filter.status) return false
          return true
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((c) => ({ ...c }))
    },

    async findClaimById(id: string): Promise<ClaimRecord | undefined> {
      await ensureInit()
      const found = state.claims.find((c) => c.id === id)
      return found ? { ...found } : undefined
    },

    createClaim(input: CreateClaimInput): Promise<ClaimRecord> {
      return enqueueMutation(async () => {
        const now = new Date().toISOString()
        const newClaim: ClaimRecord = {
          id: crypto.randomUUID(),
          userId: input.userId,
          username: input.username,
          amount: Math.round(input.amount * 100) / 100,
          currency: input.currency,
          merchant: input.merchant,
          receiptDate: input.receiptDate,
          category: input.category,
          notes: input.notes,
          status: 'pending',
          receiptFile: input.receiptFile,
          receiptMime: input.receiptMime,
          ocrRawText: input.ocrRawText,
          ocrDetectedAmount: input.ocrDetectedAmount,
          adminNote: '',
          reviewedBy: null,
          reviewedAt: null,
          createdAt: now,
          updatedAt: now,
        }

        const nextState: StoreSchema = {
          ...state,
          claims: [newClaim, ...state.claims],
        }
        await persistAtomic(nextState)
        state = nextState
        return { ...newClaim }
      })
    },

    updateClaimStatus(id, update) {
      return enqueueMutation(async () => {
        const target = state.claims.find((c) => c.id === id)
        if (!target) return undefined

        const now = new Date().toISOString()
        const updated: ClaimRecord = {
          ...target,
          status: update.status,
          adminNote: update.adminNote ?? target.adminNote,
          reviewedBy: update.reviewedBy,
          reviewedAt: now,
          updatedAt: now,
        }

        const nextState: StoreSchema = {
          ...state,
          claims: state.claims.map((c) => (c.id === id ? updated : c)),
        }
        await persistAtomic(nextState)
        state = nextState
        return { ...updated }
      })
    },

    deleteClaim(id) {
      return enqueueMutation(async () => {
        const target = state.claims.find((c) => c.id === id)
        if (!target) return undefined

        const nextState: StoreSchema = {
          ...state,
          claims: state.claims.filter((c) => c.id !== id),
        }
        await persistAtomic(nextState)
        state = nextState
        return { ...target }
      })
    },
  }
}
