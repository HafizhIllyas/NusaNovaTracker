import type { CurrencyCode } from '../../shared/types'
import { formatMoney } from '../lib/format'

export interface SummaryMetrics {
  readonly owedTotal: number
  readonly pendingTotal: number
  readonly pendingCount: number
  readonly approvedTotal: number
  readonly approvedCount: number
  readonly reimbursedTotal: number
  readonly reimbursedCount: number
}

interface SummaryCardsProps {
  readonly metrics: SummaryMetrics
  readonly currency?: CurrencyCode
  readonly owedLabel?: string
}

export function SummaryCards({
  metrics,
  currency = 'RM',
  owedLabel = 'Total Owed',
}: SummaryCardsProps) {
  return (
    <section className="kpi-grid" aria-label="Reimbursement summary">
      <div className="card kpi-card highlight">
        <span className="kpi-label">{owedLabel}</span>
        <span className="kpi-value tabular" style={{ color: 'var(--accent)' }}>
          {formatMoney(metrics.owedTotal, currency)}
        </span>
        <span className="kpi-meta">
          {metrics.pendingCount + metrics.approvedCount} unpaid claim
          {metrics.pendingCount + metrics.approvedCount === 1 ? '' : 's'}
        </span>
      </div>

      <div className="card kpi-card">
        <span className="kpi-label">Pending Review</span>
        <span className="kpi-value tabular">
          {formatMoney(metrics.pendingTotal, currency)}
        </span>
        <span className="kpi-meta">
          {metrics.pendingCount} awaiting approval
        </span>
      </div>

      <div className="card kpi-card">
        <span className="kpi-label">Approved</span>
        <span className="kpi-value tabular">
          {formatMoney(metrics.approvedTotal, currency)}
        </span>
        <span className="kpi-meta">
          {metrics.approvedCount} ready for payout
        </span>
      </div>

      <div className="card kpi-card">
        <span className="kpi-label">Reimbursed</span>
        <span className="kpi-value tabular" style={{ color: 'var(--reimbursed-fg)' }}>
          {formatMoney(metrics.reimbursedTotal, currency)}
        </span>
        <span className="kpi-meta">
          {metrics.reimbursedCount} paid out
        </span>
      </div>
    </section>
  )
}
