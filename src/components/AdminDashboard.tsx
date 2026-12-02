import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle2, Download, UserPlus, Users, X } from 'lucide-react'
import type { AdminOverview, ClaimRecord, ClaimStatus } from '../../shared/types'
import { createMember, fetchAdminOverview, fetchClaims, updateClaimStatus } from '../lib/api'
import { claimsToCsv, formatMoney } from '../lib/format'
import { ClaimsList } from './ClaimsList'
import { ProofModal } from './ProofModal'
import { SummaryCards } from './SummaryCards'

export function AdminDashboard() {
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [claims, setClaims] = useState<ClaimRecord[]>([])
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const [selectedClaim, setSelectedClaim] = useState<ClaimRecord | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [showAddMember, setShowAddMember] = useState(false)
  const [newUsername, setNewUsername] = useState('')
  const [newDisplayName, setNewDisplayName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [creatingMember, setCreatingMember] = useState(false)
  const [memberMessage, setMemberMessage] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    try {
      setError(null)
      const [ov, cl] = await Promise.all([
        fetchAdminOverview(),
        fetchClaims(selectedUserId ? { userId: selectedUserId } : undefined),
      ])
      setOverview(ov)
      setClaims(cl.claims)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin overview')
    }
  }, [selectedUserId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  async function handleStatusChange(claimId: string, status: ClaimStatus, adminNote = '') {
    try {
      setError(null)
      await updateClaimStatus(claimId, status, adminNote)
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update claim status')
    }
  }

  async function handleCreateMember(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setMemberMessage(null)
    setCreatingMember(true)

    try {
      const res = await createMember(
        newUsername.trim(),
        newPassword,
        newDisplayName.trim() || undefined,
      )
      setMemberMessage(`Added team member @${res.user.username}.`)
      setNewUsername('')
      setNewDisplayName('')
      setNewPassword('')
      setShowAddMember(false)
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create member')
    } finally {
      setCreatingMember(false)
    }
  }

  function handleExportCsv() {
    const csv = claimsToCsv(claims)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `reimbursements-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const selectedPersonName = selectedUserId
    ? overview?.users.find((u) => u.userId === selectedUserId)?.displayName
    : null

  return (
    <main className="page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Total Reimbursement Overview</h1>
          <p className="page-subtitle">
            Monitor what is owed across every employee, verify receipt proof, and record payouts.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setShowAddMember((v) => !v)
              setMemberMessage(null)
            }}
          >
            {showAddMember ? <X size={15} /> : <UserPlus size={15} />}
            <span>{showAddMember ? 'Close' : 'Add Member'}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExportCsv}
            disabled={claims.length === 0}
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {memberMessage && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={16} />
          <span>{memberMessage}</span>
        </div>
      )}

      {showAddMember && (
        <section className="card card-pad" aria-label="Add Member">
          <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.05rem', fontWeight: 650 }}>
            Add Team Member
          </h2>
          <form
            onSubmit={handleCreateMember}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '0.85rem',
              alignItems: 'end',
            }}
          >
            <label className="field">
              <span className="field-label">Username</span>
              <input
                className="input"
                placeholder="e.g. Sarah"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Display Name (optional)</span>
              <input
                className="input"
                placeholder="e.g. Sarah Ali"
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">Password</span>
              <input
                className="input"
                type="password"
                placeholder="Min 4 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={4}
                required
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={creatingMember}>
              <UserPlus size={15} />
              <span>{creatingMember ? 'Creating...' : 'Create Account'}</span>
            </button>
          </form>
        </section>
      )}

      <SummaryCards
        owedLabel="Total Owed (All)"
        metrics={{
          owedTotal: overview?.globalOwedTotal ?? 0,
          pendingTotal: overview?.globalPendingTotal ?? 0,
          pendingCount: overview?.pendingClaimsCount ?? 0,
          approvedTotal: overview?.globalApprovedTotal ?? 0,
          approvedCount: overview?.approvedClaimsCount ?? 0,
          reimbursedTotal: overview?.globalReimbursedTotal ?? 0,
          reimbursedCount: overview?.reimbursedClaimsCount ?? 0,
        }}
      />

      <section className="card card-pad" aria-label="Owed by Person">
        <div className="filter-bar" style={{ marginBottom: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={18} color="var(--accent)" />
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 650, letterSpacing: '-0.015em' }}>
              Owed by Person
            </h2>
          </div>
          {selectedUserId && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedUserId(null)}
            >
              Show All People
            </button>
          )}
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Total Owed</th>
                <th>Pending</th>
                <th>Approved</th>
                <th>Reimbursed</th>
                <th>Claims</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.users ?? []).map((row) => {
                const isSelected = selectedUserId === row.userId
                return (
                  <tr
                    key={row.userId}
                    className={`clickable-row ${isSelected ? 'selected-row' : ''}`}
                    onClick={() =>
                      setSelectedUserId((curr) => (curr === row.userId ? null : row.userId))
                    }
                  >
                    <td>
                      <div style={{ fontWeight: 600 }}>{row.displayName}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        @{row.username}
                      </div>
                    </td>
                    <td className="tabular" style={{ fontWeight: 700, color: row.owedTotal > 0 ? 'var(--accent)' : 'var(--text-primary)' }}>
                      {formatMoney(row.owedTotal)}
                    </td>
                    <td className="tabular">{formatMoney(row.pendingTotal)}</td>
                    <td className="tabular">{formatMoney(row.approvedTotal)}</td>
                    <td className="tabular" style={{ color: 'var(--reimbursed-fg)' }}>
                      {formatMoney(row.reimbursedTotal)}
                    </td>
                    <td className="tabular">{row.claimCount}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <ClaimsList
        claims={claims}
        isAdmin
        title={selectedPersonName ? `Claims for ${selectedPersonName}` : 'All Receipt Claims'}
        onSelectClaim={setSelectedClaim}
        onQuickStatus={(id, status) => void handleStatusChange(id, status)}
      />

      <ProofModal
        claim={selectedClaim}
        isAdmin
        onClose={() => setSelectedClaim(null)}
        onUpdateStatus={handleStatusChange}
      />
    </main>
  )
}
