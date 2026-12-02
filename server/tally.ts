import type { AdminOverview, ClaimRecord, UserPublic, UserTally } from '../shared/types'

function toCents(amount: number): number {
  return Math.round(amount * 100)
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100
}

export function computeUserTally(
  user: UserPublic,
  claims: readonly ClaimRecord[],
): UserTally {
  let pendingCents = 0
  let approvedCents = 0
  let reimbursedCents = 0
  let rejectedCents = 0

  let pendingCount = 0
  let approvedCount = 0
  let reimbursedCount = 0
  let rejectedCount = 0

  for (const claim of claims) {
    if (claim.userId !== user.id) continue
    const cents = toCents(claim.amount)

    switch (claim.status) {
      case 'pending':
        pendingCents += cents
        pendingCount += 1
        break
      case 'approved':
        approvedCents += cents
        approvedCount += 1
        break
      case 'reimbursed':
        reimbursedCents += cents
        reimbursedCount += 1
        break
      case 'rejected':
        rejectedCents += cents
        rejectedCount += 1
        break
    }
  }

  const owedCents = pendingCents + approvedCents

  return {
    userId: user.id,
    username: user.username,
    displayName: user.displayName,
    owedTotal: fromCents(owedCents),
    pendingTotal: fromCents(pendingCents),
    approvedTotal: fromCents(approvedCents),
    reimbursedTotal: fromCents(reimbursedCents),
    rejectedTotal: fromCents(rejectedCents),
    claimCount: pendingCount + approvedCount + reimbursedCount + rejectedCount,
    pendingCount,
    approvedCount,
    reimbursedCount,
    rejectedCount,
  }
}

export function computeAdminOverview(
  users: readonly UserPublic[],
  claims: readonly ClaimRecord[],
): AdminOverview {
  const employeeUsers = users.filter((u) => u.role !== 'admin')
  const userTallies = employeeUsers
    .map((user) => computeUserTally(user, claims))
    .sort((a, b) => b.owedTotal - a.owedTotal || a.username.localeCompare(b.username))

  let pendingCents = 0
  let approvedCents = 0
  let reimbursedCents = 0
  let rejectedCents = 0

  let pendingCount = 0
  let approvedCount = 0
  let reimbursedCount = 0
  let rejectedCount = 0

  for (const claim of claims) {
    const cents = toCents(claim.amount)
    switch (claim.status) {
      case 'pending':
        pendingCents += cents
        pendingCount += 1
        break
      case 'approved':
        approvedCents += cents
        approvedCount += 1
        break
      case 'reimbursed':
        reimbursedCents += cents
        reimbursedCount += 1
        break
      case 'rejected':
        rejectedCents += cents
        rejectedCount += 1
        break
    }
  }

  return {
    globalOwedTotal: fromCents(pendingCents + approvedCents),
    globalPendingTotal: fromCents(pendingCents),
    globalApprovedTotal: fromCents(approvedCents),
    globalReimbursedTotal: fromCents(reimbursedCents),
    globalRejectedTotal: fromCents(rejectedCents),
    totalClaimsCount: claims.length,
    pendingClaimsCount: pendingCount,
    approvedClaimsCount: approvedCount,
    reimbursedClaimsCount: reimbursedCount,
    rejectedClaimsCount: rejectedCount,
    users: userTallies,
  }
}
