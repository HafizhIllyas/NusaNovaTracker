import { useState } from 'react'
import { Check, DollarSign, Eye, Search, Trash2 } from 'lucide-react'
import { CLAIM_STATUSES, type ClaimRecord, type ClaimStatus } from '../../shared/types'
import { receiptImageUrl } from '../lib/api'
import { formatMoney, formatShortDate, statusLabel } from '../lib/format'

interface ClaimsListProps {
  readonly claims: readonly ClaimRecord[]
  readonly isAdmin?: boolean
  readonly title?: string
  readonly onSelectClaim: (claim: ClaimRecord) => void
  readonly onDeleteClaim?: (claimId: string) => void
  readonly onQuickStatus?: (claimId: string, status: ClaimStatus) => void
}

export function ClaimsList({
  claims,
  isAdmin = false,
  title = 'Claim Ledger',
  onSelectClaim,
  onDeleteClaim,
  onQuickStatus,
}: ClaimsListProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ClaimStatus>('all')
  const [searchTerm, setSearchTerm] = useState('')

  const filtered = claims.filter((claim) => {
    if (statusFilter !== 'all' && claim.status !== statusFilter) return false
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase()
      const matches =
        claim.merchant.toLowerCase().includes(q) ||
        claim.username.toLowerCase().includes(q) ||
        claim.category.toLowerCase().includes(q) ||
        claim.notes.toLowerCase().includes(q)
      if (!matches) return false
    }
    return true
  })

  return (
    <section className="card card-pad" aria-label={title}>
      <div className="filter-bar" style={{ marginBottom: '1rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 650, letterSpacing: '-0.015em' }}>
            {title}
          </h2>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            {filtered.length} claim{filtered.length === 1 ? '' : 's'} shown
          </p>
        </div>

        <div style={{ position: 'relative', minWidth: '210px' }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: '0.7rem',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            className="input"
            style={{ paddingLeft: '2.1rem', fontSize: '0.85rem' }}
            placeholder={isAdmin ? 'Search merchant, person…' : 'Search merchant, notes…'}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="pill-group" style={{ marginBottom: '1rem' }}>
        <button
          type="button"
          className={`pill-tab ${statusFilter === 'all' ? 'active' : ''}`}
          onClick={() => setStatusFilter('all')}
        >
          All
        </button>
        {CLAIM_STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            className={`pill-tab ${statusFilter === status ? 'active' : ''}`}
            onClick={() => setStatusFilter(status)}
          >
            {statusLabel(status)}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div
          style={{
            padding: '2.5rem 1rem',
            textAlign: 'center',
            color: 'var(--text-muted)',
            background: 'var(--bg-subtle)',
            borderRadius: '14px',
          }}
        >
          No matching receipt claims yet.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Proof</th>
                {isAdmin && <th>Employee</th>}
                <th>Merchant &amp; Details</th>
                <th>Amount</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((claim) => (
                <tr key={claim.id}>
                  <td>
                    <button
                      type="button"
                      className="thumb-btn"
                      onClick={() => onSelectClaim(claim)}
                      title="Inspect receipt proof"
                      aria-label={`Inspect receipt for ${claim.merchant}`}
                    >
                      <img src={receiptImageUrl(claim.id)} alt={`Receipt for ${claim.merchant}`} />
                    </button>
                  </td>
                  {isAdmin && (
                    <td>
                      <div style={{ fontWeight: 600 }}>{claim.username}</div>
                    </td>
                  )}
                  <td>
                    <div style={{ fontWeight: 600 }}>{claim.merchant}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {formatShortDate(claim.receiptDate)} · {claim.category}
                    </div>
                    {claim.notes && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                        {claim.notes}
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="tabular" style={{ fontWeight: 650 }}>
                      {formatMoney(claim.amount, claim.currency)}
                    </div>
                  </td>
                  <td>
                    <span className={`status-pill status-${claim.status}`}>
                      {statusLabel(claim.status)}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onSelectClaim(claim)}
                      >
                        <Eye size={13} />
                        <span>Proof</span>
                      </button>

                      {isAdmin && onQuickStatus && claim.status === 'pending' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onQuickStatus(claim.id, 'approved')}
                          title="Approve claim"
                        >
                          <Check size={13} />
                          <span>Approve</span>
                        </button>
                      )}

                      {isAdmin && onQuickStatus && claim.status === 'approved' && (
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          onClick={() => onQuickStatus(claim.id, 'reimbursed')}
                          title="Mark reimbursed"
                        >
                          <DollarSign size={13} />
                          <span>Reimburse</span>
                        </button>
                      )}

                      {!isAdmin && onDeleteClaim && claim.status === 'pending' && (
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          onClick={() => onDeleteClaim(claim.id)}
                          title="Delete pending claim"
                          aria-label={`Delete claim for ${claim.merchant}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
