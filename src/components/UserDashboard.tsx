import { useCallback, useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import type { ClaimRecord, UserPublic, UserTally } from '../../shared/types'
import { deleteClaim, fetchClaims } from '../lib/api'
import { ClaimsList } from './ClaimsList'
import { ProofModal } from './ProofModal'
import { ReceiptUploadCard } from './ReceiptUploadCard'
import { SummaryCards } from './SummaryCards'

interface UserDashboardProps {
  readonly user: UserPublic
}

export function UserDashboard({ user }: UserDashboardProps) {
  const [claims, setClaims] = useState<ClaimRecord[]>([])
  const [tally, setTally] = useState<UserTally | null>(null)
  const [selectedClaim, setSelectedClaim] = useState<ClaimRecord | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    try {
      setError(null)
      const data = await fetchClaims()
      setClaims(data.claims)
      setTally(data.tally)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load your claims')
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  async function handleDelete(claimId: string) {
    try {
      setError(null)
      await deleteClaim(claimId)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete claim')
    }
  }

  return (
    <main className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome back, {user.displayName}</h1>
          <p className="page-subtitle">
            Upload your receipts to automatically read amounts and track what is owed to you.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <SummaryCards
        owedLabel="Owed to You"
        metrics={{
          owedTotal: tally?.owedTotal ?? 0,
          pendingTotal: tally?.pendingTotal ?? 0,
          pendingCount: tally?.pendingCount ?? 0,
          approvedTotal: tally?.approvedTotal ?? 0,
          approvedCount: tally?.approvedCount ?? 0,
          reimbursedTotal: tally?.reimbursedTotal ?? 0,
          reimbursedCount: tally?.reimbursedCount ?? 0,
        }}
      />

      <div className="workspace-grid">
        <ReceiptUploadCard onClaimCreated={() => void loadData()} />
        <ClaimsList
          claims={claims}
          title="My Claims"
          onSelectClaim={setSelectedClaim}
          onDeleteClaim={(id) => void handleDelete(id)}
        />
      </div>

      <ProofModal
        claim={selectedClaim}
        isAdmin={false}
        onClose={() => setSelectedClaim(null)}
      />
    </main>
  )
}
