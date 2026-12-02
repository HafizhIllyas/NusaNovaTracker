import { useEffect, useState } from 'react'
import { Check, DollarSign, X, XCircle, ZoomIn, ZoomOut } from 'lucide-react'
import type { ClaimRecord, ClaimStatus } from '../../shared/types'
import { receiptImageUrl } from '../lib/api'
import { formatMoney, formatShortDate, statusLabel } from '../lib/format'

interface ProofModalProps {
  readonly claim: ClaimRecord | null
  readonly isAdmin: boolean
  readonly onClose: () => void
  readonly onUpdateStatus?: (claimId: string, status: ClaimStatus, adminNote: string) => Promise<void>
}

export function ProofModal({ claim, isAdmin, onClose, onUpdateStatus }: ProofModalProps) {
  const [zoomed, setZoomed] = useState(false)
  const [adminNote, setAdminNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!claim) return
    setZoomed(false)
    setAdminNote(claim.adminNote || '')

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [claim, onClose])

  if (!claim) return null

  async function handleAction(status: ClaimStatus) {
    if (!claim || !onUpdateStatus) return
    setSaving(true)
    try {
      await onUpdateStatus(claim.id, status, adminNote.trim())
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proof-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-panel">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1rem 1.35rem',
            borderBottom: '1px solid var(--border-hairline)',
          }}
        >
          <div>
            <h3 id="proof-modal-title" style={{ margin: 0, fontSize: '1.1rem', fontWeight: 650 }}>
              Receipt Proof — {claim.merchant}
            </h3>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Submitted by @{claim.username} on {formatShortDate(claim.createdAt)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setZoomed((z) => !z)}
            >
              {zoomed ? <ZoomOut size={14} /> : <ZoomIn size={14} />}
              <span>{zoomed ? 'Fit' : 'Zoom'}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onClose}
              aria-label="Close modal"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="modal-body-grid">
          <div className="proof-frame">
            <img
              src={receiptImageUrl(claim.id)}
              alt={`Receipt proof for ${claim.merchant}`}
              className={zoomed ? 'zoomed' : ''}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="tabular" style={{ fontSize: '1.65rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                {formatMoney(claim.amount, claim.currency)}
              </span>
              <span className={`status-pill status-${claim.status}`}>
                {statusLabel(claim.status)}
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '0.75rem',
                padding: '0.85rem',
                borderRadius: '12px',
                background: 'var(--bg-subtle)',
                fontSize: '0.84rem',
              }}
            >
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Receipt Date</div>
                <div style={{ fontWeight: 600 }}>{formatShortDate(claim.receiptDate)}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Category</div>
                <div style={{ fontWeight: 600 }}>{claim.category}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>OCR Detected</div>
                <div className="tabular" style={{ fontWeight: 600 }}>
                  {claim.ocrDetectedAmount !== null
                    ? formatMoney(claim.ocrDetectedAmount, claim.currency)
                    : 'Manual entry'}
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Reviewed By</div>
                <div style={{ fontWeight: 600 }}>{claim.reviewedBy ?? 'Not yet reviewed'}</div>
              </div>
            </div>

            {claim.notes && (
              <div>
                <div className="field-label" style={{ marginBottom: '0.25rem' }}>Employee Notes</div>
                <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>{claim.notes}</div>
              </div>
            )}

            {claim.ocrRawText && (
              <details>
                <summary style={{ cursor: 'pointer', fontSize: '0.82rem', fontWeight: 550, color: 'var(--text-secondary)' }}>
                  View OCR Extracted Text
                </summary>
                <pre
                  style={{
                    marginTop: '0.45rem',
                    padding: '0.65rem',
                    borderRadius: '10px',
                    background: 'var(--bg-subtle)',
                    fontSize: '0.74rem',
                    maxHeight: '140px',
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {claim.ocrRawText}
                </pre>
              </details>
            )}

            {isAdmin && onUpdateStatus ? (
              <div style={{ marginTop: 'auto', paddingTop: '0.5rem', borderTop: '1px solid var(--border-hairline)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <label className="field">
                  <span className="field-label">Admin Review Note</span>
                  <input
                    className="input"
                    placeholder="Optional payout reference or rejection reason"
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                  />
                </label>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={saving || claim.status === 'approved'}
                    onClick={() => void handleAction('approved')}
                  >
                    <Check size={14} />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    disabled={saving || claim.status === 'reimbursed'}
                    onClick={() => void handleAction('reimbursed')}
                  >
                    <DollarSign size={14} />
                    <span>Mark Reimbursed</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ color: 'var(--rejected-fg)' }}
                    disabled={saving || claim.status === 'rejected'}
                    onClick={() => void handleAction('rejected')}
                  >
                    <XCircle size={14} />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ) : (
              claim.adminNote && (
                <div className="alert alert-info">
                  <span>Admin note: {claim.adminNote}</span>
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
