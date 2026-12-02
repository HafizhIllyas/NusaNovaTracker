import { z } from 'zod'

export const ROLES = ['user', 'admin'] as const
export type Role = (typeof ROLES)[number]

export const CLAIM_STATUSES = ['pending', 'approved', 'reimbursed', 'rejected'] as const
export type ClaimStatus = (typeof CLAIM_STATUSES)[number]

export const CURRENCIES = ['RM', 'USD', 'SGD', 'EUR', 'GBP'] as const
export type CurrencyCode = (typeof CURRENCIES)[number]

export const EXPENSE_CATEGORIES = [
  'Meals',
  'Transport',
  'Supplies',
  'Software',
  'Travel',
  'Other',
] as const
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

export interface UserPublic {
  readonly id: string
  readonly username: string
  readonly displayName: string
  readonly role: Role
  readonly createdAt: string
}

export interface UserRecord extends UserPublic {
  readonly passwordHash: string
}

export interface ClaimRecord {
  readonly id: string
  readonly userId: string
  readonly username: string
  readonly amount: number
  readonly currency: CurrencyCode
  readonly merchant: string
  readonly receiptDate: string
  readonly category: ExpenseCategory
  readonly notes: string
  readonly status: ClaimStatus
  readonly receiptFile: string
  readonly receiptMime: string
  readonly ocrRawText: string
  readonly ocrDetectedAmount: number | null
  readonly adminNote: string
  readonly reviewedBy: string | null
  readonly reviewedAt: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export interface UserTally {
  readonly userId: string
  readonly username: string
  readonly displayName: string
  readonly owedTotal: number
  readonly pendingTotal: number
  readonly approvedTotal: number
  readonly reimbursedTotal: number
  readonly rejectedTotal: number
  readonly claimCount: number
  readonly pendingCount: number
  readonly approvedCount: number
  readonly reimbursedCount: number
  readonly rejectedCount: number
}

export interface AdminOverview {
  readonly globalOwedTotal: number
  readonly globalPendingTotal: number
  readonly globalApprovedTotal: number
  readonly globalReimbursedTotal: number
  readonly globalRejectedTotal: number
  readonly totalClaimsCount: number
  readonly pendingClaimsCount: number
  readonly approvedClaimsCount: number
  readonly reimbursedClaimsCount: number
  readonly rejectedClaimsCount: number
  readonly users: readonly UserTally[]
}

export interface AmountCandidate {
  readonly value: number
  readonly label: string
  readonly score: number
  readonly line: string
}

export interface ParsedReceiptResult {
  readonly amount: number | null
  readonly currency: CurrencyCode | null
  readonly merchant: string | null
  readonly receiptDate: string | null
  readonly confidence: 'high' | 'medium' | 'low'
  readonly candidates: readonly AmountCandidate[]
  readonly rawText: string
}

export interface ApiResponse<T> {
  readonly success: boolean
  readonly data?: T
  readonly error?: string
}

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required').max(64),
  password: z.string().min(1, 'Password is required').max(128),
})

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, 'Username must be at least 2 characters')
    .max(32, 'Username must be at most 32 characters')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, ., _, and -'),
  password: z.string().min(4, 'Password must be at least 4 characters').max(128),
  displayName: z.string().trim().min(1).max(64).optional(),
})

export const createClaimSchema = z.object({
  amount: z.coerce
    .number()
    .finite('Amount must be a valid number')
    .positive('Amount must be greater than 0')
    .max(1_000_000, 'Amount cannot exceed 1,000,000'),
  currency: z.enum(CURRENCIES).default('RM'),
  merchant: z.string().trim().min(1, 'Merchant name is required').max(120),
  receiptDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Receipt date must be YYYY-MM-DD')
    .optional(),
  category: z.enum(EXPENSE_CATEGORIES).default('Other'),
  notes: z.string().trim().max(500).default(''),
  ocrRawText: z.string().max(15_000).default(''),
  ocrDetectedAmount: z.preprocess(
    (val) => {
      if (val === '' || val === null || val === undefined || val === 'null') return null
      const num = Number(val)
      return Number.isFinite(num) && num > 0 ? num : null
    },
    z.number().positive().nullable(),
  ),
})

export const updateClaimStatusSchema = z.object({
  status: z.enum(CLAIM_STATUSES),
  adminNote: z.string().trim().max(500).optional(),
})
