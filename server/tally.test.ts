import { describe, expect, it } from 'vitest'
import type { ClaimRecord, UserPublic } from '../shared/types'
import { computeAdminOverview, computeUserTally } from './tally'

function makeUser(overrides: Partial<UserPublic> = {}): UserPublic {
  return {
    id: 'user-1',
    username: 'Hafizh',
    displayName: 'Hafizh',
    role: 'user',
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

function makeClaim(overrides: Partial<ClaimRecord> = {}): ClaimRecord {
  return {
    id: 'claim-1',
    userId: 'user-1',
    username: 'Hafizh',
    amount: 10,
    currency: 'RM',
    merchant: 'Cafe',
    receiptDate: '2026-12-01',
    category: 'Meals',
    notes: '',
    status: 'pending',
    receiptFile: 'sample.png',
    receiptMime: 'image/png',
    ocrRawText: '',
    ocrDetectedAmount: 10,
    adminNote: '',
    reviewedBy: null,
    reviewedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('tally engine', () => {
  it('sums floating point amounts with cent-accurate precision (0.1 + 0.2 === 0.3)', () => {
    const user = makeUser()
    const claims = [
      makeClaim({ id: 'c1', amount: 0.1, status: 'pending' }),
      makeClaim({ id: 'c2', amount: 0.2, status: 'approved' }),
    ]

    const tally = computeUserTally(user, claims)
    expect(tally.pendingTotal).toBe(0.1)
    expect(tally.approvedTotal).toBe(0.2)
    expect(tally.owedTotal).toBe(0.3)
  })

  it('calculates owedTotal = pendingTotal + approvedTotal and excludes reimbursed & rejected', () => {
    const user = makeUser()
    const claims = [
      makeClaim({ id: 'c1', amount: 42.5, status: 'pending' }),
      makeClaim({ id: 'c2', amount: 18.25, status: 'approved' }),
      makeClaim({ id: 'c3', amount: 100.0, status: 'reimbursed' }),
      makeClaim({ id: 'c4', amount: 55.0, status: 'rejected' }),
    ]

    const tally = computeUserTally(user, claims)
    expect(tally.pendingTotal).toBe(42.5)
    expect(tally.approvedTotal).toBe(18.25)
    expect(tally.owedTotal).toBe(60.75)
    expect(tally.reimbursedTotal).toBe(100.0)
    expect(tally.rejectedTotal).toBe(55.0)
    expect(tally.claimCount).toBe(4)
    expect(tally.pendingCount).toBe(1)
    expect(tally.approvedCount).toBe(1)
    expect(tally.reimbursedCount).toBe(1)
    expect(tally.rejectedCount).toBe(1)
  })

  it('aggregates all non-admin users including users with zero claims and sorts by owedTotal descending', () => {
    const hafizh = makeUser({ id: 'u1', username: 'Hafizh', displayName: 'Hafizh' })
    const aisha = makeUser({ id: 'u2', username: 'Aisha', displayName: 'Aisha' })
    const zeroUser = makeUser({ id: 'u3', username: 'Dan', displayName: 'Dan' })
    const admin = makeUser({ id: 'u0', username: 'admin', displayName: 'Admin', role: 'admin' })

    const claims = [
      makeClaim({ id: 'c1', userId: 'u1', username: 'Hafizh', amount: 25, status: 'pending' }),
      makeClaim({ id: 'c2', userId: 'u2', username: 'Aisha', amount: 80, status: 'approved' }),
      makeClaim({ id: 'c3', userId: 'u1', username: 'Hafizh', amount: 10, status: 'reimbursed' }),
    ]

    const usersSnapshot = Object.freeze([admin, hafizh, aisha, zeroUser])
    const claimsSnapshot = Object.freeze(claims)

    const overview = computeAdminOverview(usersSnapshot, claimsSnapshot)

    expect(overview.globalOwedTotal).toBe(105)
    expect(overview.globalPendingTotal).toBe(25)
    expect(overview.globalApprovedTotal).toBe(80)
    expect(overview.globalReimbursedTotal).toBe(10)
    expect(overview.totalClaimsCount).toBe(3)
    expect(overview.users.map((u) => u.username)).toEqual(['Aisha', 'Hafizh', 'Dan'])
    expect(overview.users[2]?.owedTotal).toBe(0)
  })
})
