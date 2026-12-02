import type { ClaimRecord, ClaimStatus, CurrencyCode } from '../../shared/types'

export function formatMoney(amount: number, currency: CurrencyCode = 'RM'): string {
  const safe = Number.isFinite(amount) ? amount : 0
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const prefix =
    currency === 'RM'
      ? 'RM '
      : currency === 'USD'
        ? '$'
        : currency === 'SGD'
          ? 'S$'
          : currency === 'EUR'
            ? '€'
            : '£'
  return `${prefix}${formatted}`
}

export function formatShortDate(isoOrYmd: string): string {
  if (!isoOrYmd) return '—'
  const dateOnly = isoOrYmd.slice(0, 10)
  const parsed = new Date(`${dateOnly}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return isoOrYmd
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function statusLabel(status: ClaimStatus): string {
  switch (status) {
    case 'pending':
      return 'Pending'
    case 'approved':
      return 'Approved'
    case 'reimbursed':
      return 'Reimbursed'
    case 'rejected':
      return 'Rejected'
  }
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function claimsToCsv(claims: readonly ClaimRecord[]): string {
  const header = [
    'Claim ID',
    'Employee',
    'Date',
    'Merchant',
    'Category',
    'Currency',
    'Amount',
    'OCR Detected',
    'Status',
    'Notes',
    'Admin Note',
    'Submitted At',
  ]
  const rows = claims.map((c) => [
    c.id,
    c.username,
    c.receiptDate,
    c.merchant,
    c.category,
    c.currency,
    c.amount.toFixed(2),
    c.ocrDetectedAmount !== null ? c.ocrDetectedAmount.toFixed(2) : '',
    c.status,
    c.notes,
    c.adminNote,
    c.createdAt,
  ])

  return [header, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\r\n')
}
