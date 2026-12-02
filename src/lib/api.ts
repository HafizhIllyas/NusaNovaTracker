import type {
  AdminOverview,
  ApiResponse,
  ClaimRecord,
  ClaimStatus,
  CurrencyCode,
  ExpenseCategory,
  UserPublic,
  UserTally,
} from '../../shared/types'

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    ...init,
  })
  const payload = (await response.json()) as ApiResponse<T>
  if (!response.ok || !payload.success || payload.data === undefined) {
    throw new Error(payload.error ?? `Request failed (${response.status})`)
  }
  return payload.data
}

export function getMe(): Promise<{ user: UserPublic }> {
  return requestJson('/api/auth/me')
}

export function login(username: string, password: string): Promise<{ user: UserPublic }> {
  return requestJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
}

export function createMember(
  username: string,
  password: string,
  displayName?: string,
): Promise<{ user: UserPublic }> {
  return requestJson('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, displayName }),
  })
}

export function logout(): Promise<{ loggedOut: boolean }> {
  return requestJson('/api/auth/logout', { method: 'POST' })
}

export function fetchClaims(params?: {
  userId?: string
  status?: ClaimStatus
}): Promise<{ claims: ClaimRecord[]; tally: UserTally | null }> {
  const qs = new URLSearchParams()
  if (params?.userId) qs.set('userId', params.userId)
  if (params?.status) qs.set('status', params.status)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return requestJson(`/api/claims${suffix}`)
}

export interface SubmitClaimPayload {
  readonly file: File
  readonly amount: number
  readonly currency: CurrencyCode
  readonly merchant: string
  readonly receiptDate: string
  readonly category: ExpenseCategory
  readonly notes: string
  readonly ocrRawText: string
  readonly ocrDetectedAmount: number | null
}

export function submitClaim(payload: SubmitClaimPayload): Promise<{ claim: ClaimRecord }> {
  const form = new FormData()
  form.append('receipt', payload.file)
  form.append('amount', String(payload.amount))
  form.append('currency', payload.currency)
  form.append('merchant', payload.merchant)
  form.append('receiptDate', payload.receiptDate)
  form.append('category', payload.category)
  form.append('notes', payload.notes)
  form.append('ocrRawText', payload.ocrRawText)
  if (payload.ocrDetectedAmount !== null) {
    form.append('ocrDetectedAmount', String(payload.ocrDetectedAmount))
  }

  return requestJson('/api/claims', {
    method: 'POST',
    body: form,
  })
}

export function updateClaimStatus(
  id: string,
  status: ClaimStatus,
  adminNote?: string,
): Promise<{ claim: ClaimRecord }> {
  return requestJson(`/api/claims/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, adminNote }),
  })
}

export function deleteClaim(id: string): Promise<{ deletedId: string }> {
  return requestJson(`/api/claims/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export function fetchAdminOverview(): Promise<AdminOverview> {
  return requestJson('/api/overview')
}

export function receiptImageUrl(claimId: string): string {
  return `/api/claims/${encodeURIComponent(claimId)}/receipt`
}
