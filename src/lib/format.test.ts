import { describe, expect, it } from 'vitest'
import type { ClaimRecord } from '../../shared/types'
import { claimsToCsv, formatMoney, formatShortDate, statusLabel } from './format'

describe('format helpers', () => {
  it('formats money with currency symbol and 2 decimal places', () => {
    expect(formatMoney(42.5, 'RM')).toBe('RM 42.50')
    expect(formatMoney(1234.5, 'USD')).toBe('$1,234.50')
    expect(formatMoney(9.9, 'SGD')).toBe('S$9.90')
    expect(formatMoney(100, 'EUR')).toBe('€100.00')
    expect(formatMoney(50, 'GBP')).toBe('£50.00')
  })

  it('formats short dates and status labels', () => {
    expect(formatShortDate('2026-12-01')).toContain('2026')
    expect(formatShortDate('')).toBe('—')
    expect(statusLabel('pending')).toBe('Pending')
    expect(statusLabel('approved')).toBe('Approved')
    expect(statusLabel('reimbursed')).toBe('Reimbursed')
    expect(statusLabel('rejected')).toBe('Rejected')
  })

  it('exports claims to CSV with proper escaping', () => {
    const claims: ClaimRecord[] = [
      {
        id: 'c-1',
        userId: 'u-1',
        username: 'Hafizh',
        amount: 42.5,
        currency: 'RM',
        merchant: 'Kopi, Co. "Cafe"',
        receiptDate: '2026-12-01',
        category: 'Meals',
        notes: 'Team lunch',
        status: 'pending',
        receiptFile: 'abc.png',
        receiptMime: 'image/png',
        ocrRawText: '',
        ocrDetectedAmount: 42.5,
        adminNote: '',
        reviewedBy: null,
        reviewedAt: null,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ]

    const csv = claimsToCsv(claims)
    expect(csv).toContain('Claim ID,Employee,Date,Merchant')
    expect(csv).toContain('"Kopi, Co. ""Cafe"""')
    expect(csv).toContain('42.50')
  })
})
