import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createSupabaseReceiptStorage } from './storage'
import { createStore } from './store'
import { createSupabaseStore } from './supabaseStore'

const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
)

function createMockSupabaseClient() {
  const users: Array<Record<string, unknown>> = []
  const claims: Array<Record<string, unknown>> = []
  const objects = new Map<string, Buffer>()

  function buildTableQuery(table: 'users' | 'claims') {
    const storeRows = table === 'users' ? users : claims
    const filters: Array<(row: Record<string, unknown>) => boolean> = []
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select'
    let payload: Record<string, unknown> | Array<Record<string, unknown>> | null = null
    let orderCol: string | null = null
    let orderAsc = true

    function exec() {
      if (op === 'insert') {
        const items = Array.isArray(payload) ? payload : [payload!]
        for (const item of items) {
          if (table === 'users') {
            const lower = String(item.username).toLowerCase()
            if (users.some((u) => u.username_lower === lower)) {
              return { data: null, error: { code: '23505', message: 'duplicate key' } }
            }
            users.push({ ...item, username_lower: lower })
          } else {
            claims.push({ ...item })
          }
        }
        return {
          data: Array.isArray(payload) ? items : items[0],
          error: null,
        }
      }

      if (op === 'update') {
        const matched = storeRows.filter((r) => filters.every((fn) => fn(r)))
        if (matched.length === 0) return { data: null, error: null }
        Object.assign(matched[0], payload)
        return { data: { ...matched[0] }, error: null }
      }

      if (op === 'delete') {
        const idx = storeRows.findIndex((r) => filters.every((fn) => fn(r)))
        if (idx === -1) return { data: null, error: null }
        const [removed] = storeRows.splice(idx, 1)
        return { data: removed, error: null }
      }

      let rows = storeRows.filter((r) => filters.every((fn) => fn(r)))
      if (orderCol) {
        rows = [...rows].sort((a, b) => {
          const av = String(a[orderCol!] ?? '')
          const bv = String(b[orderCol!] ?? '')
          return orderAsc ? av.localeCompare(bv) : bv.localeCompare(av)
        })
      }
      return { data: rows, error: null }
    }

    const builder: Record<string, unknown> = {
      select() {
        return builder
      },
      insert(rows: Record<string, unknown> | Array<Record<string, unknown>>) {
        op = 'insert'
        payload = rows
        return builder
      },
      update(patch: Record<string, unknown>) {
        op = 'update'
        payload = patch
        return builder
      },
      delete() {
        op = 'delete'
        return builder
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val)
        return builder
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col
        orderAsc = opts?.ascending ?? true
        return builder
      },
      maybeSingle() {
        const res = exec()
        const first = Array.isArray(res.data) ? (res.data[0] ?? null) : res.data
        return Promise.resolve({ data: first, error: res.error })
      },
      single() {
        const res = exec()
        const first = Array.isArray(res.data) ? (res.data[0] ?? null) : res.data
        return Promise.resolve({ data: first, error: res.error })
      },
      then(resolve: (val: unknown) => void) {
        resolve(exec())
      },
    }

    return builder
  }

  return {
    from(table: 'users' | 'claims') {
      return buildTableQuery(table)
    },
    storage: {
      from() {
        return {
          upload(key: string, buf: Buffer) {
            objects.set(key, buf)
            return Promise.resolve({ error: null })
          },
          download(key: string) {
            const found = objects.get(key)
            if (!found) return Promise.resolve({ data: null, error: { message: 'Not found' } })
            return Promise.resolve({
              data: {
                arrayBuffer: () =>
                  Promise.resolve(
                    found.buffer.slice(found.byteOffset, found.byteOffset + found.byteLength),
                  ),
              },
              error: null,
            })
          },
          remove(keys: string[]) {
            for (const k of keys) objects.delete(k)
            return Promise.resolve({ error: null })
          },
        }
      },
    },
  }
}

describe('Supabase store & receipt storage adapters', () => {
  it('seeds users idempotently, creates users with 409 duplicate guard, and manages claims', async () => {
    const client = createMockSupabaseClient()
    const store = createSupabaseStore(client as never, [
      { username: 'Hafizh', password: 'pw1', displayName: 'Hafizh', role: 'user' },
      { username: 'admin', password: 'pw2', displayName: 'Administrator', role: 'admin' },
    ])

    await store.init()
    const secondSeed = await store.seedUsers([
      { username: 'Hafizh', password: 'pw1', role: 'user' },
      { username: 'Ameera', password: 'pw3', role: 'user' },
    ])
    expect(secondSeed).toEqual({ inserted: 1, skipped: 1 })

    const foundHafizh = await store.findUserByUsername('hafizh')
    expect(foundHafizh?.username).toBe('Hafizh')

    const byId = await store.findUserById(foundHafizh!.id)
    expect(byId?.username).toBe('Hafizh')

    const allUsers = await store.listUsers()
    expect(allUsers).toHaveLength(3)

    await expect(
      store.createUser({ username: 'Ameera', password: 'dup', role: 'user' }),
    ).rejects.toMatchObject({ statusCode: 409 })

    const claim = await store.createClaim({
      userId: foundHafizh!.id,
      username: 'Hafizh',
      amount: 42.5,
      currency: 'RM',
      merchant: 'Kopi Cafe',
      receiptDate: '2026-12-01',
      category: 'Meals',
      notes: 'Lunch',
      receiptFile: 'test.png',
      receiptMime: 'image/png',
      ocrRawText: 'TOTAL RM 42.50',
      ocrDetectedAmount: 42.5,
    })

    expect(claim.amount).toBe(42.5)
    expect((await store.findClaimById(claim.id))?.merchant).toBe('Kopi Cafe')
    expect(await store.listClaims({ userId: foundHafizh!.id, status: 'pending' })).toHaveLength(1)

    const updated = await store.updateClaimStatus(claim.id, {
      status: 'approved',
      adminNote: 'OK',
      reviewedBy: 'admin',
    })
    expect(updated?.status).toBe('approved')

    const deleted = await store.deleteClaim(claim.id)
    expect(deleted?.id).toBe(claim.id)
    expect(await store.findClaimById(claim.id)).toBeUndefined()
  })

  it('validates magic bytes and saves, reads, and removes receipt objects', async () => {
    const client = createMockSupabaseClient()
    const storage = createSupabaseReceiptStorage(client as never, 'receipts')

    await expect(storage.save(Buffer.from('not-an-image'))).rejects.toThrow(
      'Invalid receipt image',
    )

    const saved = await storage.save(VALID_PNG)
    expect(saved.mime).toBe('image/png')
    expect(saved.filename.endsWith('.png')).toBe(true)

    const readBack = await storage.read(saved.filename)
    expect(readBack.equals(VALID_PNG)).toBe(true)

    await storage.remove(saved.filename)
    await expect(storage.read(saved.filename)).rejects.toThrow('Not found')
  })

  it('handles missing records and idempotent local store seeding', async () => {
    const client = createMockSupabaseClient()
    const supaStore = createSupabaseStore(client as never)
    await supaStore.init()
    expect(await supaStore.seedUsers([])).toEqual({ inserted: 0, skipped: 0 })
    expect(await supaStore.findUserByUsername('nobody')).toBeUndefined()
    expect(await supaStore.findUserById('missing')).toBeUndefined()
    expect(await supaStore.listClaims()).toEqual([])
    expect(
      await supaStore.updateClaimStatus('missing', { status: 'approved', reviewedBy: 'admin' }),
    ).toBeUndefined()
    expect(await supaStore.deleteClaim('missing')).toBeUndefined()

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'local-seed-test-'))
    try {
      const localStore = createStore(tmpDir, [
        { username: 'Hafizh', password: 'p1', role: 'user' },
      ])
      await localStore.init()
      const res1 = await localStore.seedUsers([
        { username: 'Hafizh', password: 'p1', role: 'user' },
        { username: 'Ameera', password: 'p2', role: 'user' },
      ])
      expect(res1).toEqual({ inserted: 1, skipped: 1 })
      const res2 = await localStore.seedUsers([
        { username: 'Ameera', password: 'p2', role: 'user' },
      ])
      expect(res2).toEqual({ inserted: 0, skipped: 1 })
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true })
    }
  })
})
