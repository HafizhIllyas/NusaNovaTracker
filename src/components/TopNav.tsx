import { LogOut, Receipt } from 'lucide-react'
import type { UserPublic } from '../../shared/types'

interface TopNavProps {
  readonly user: UserPublic
  readonly onLogout: () => void
}

export function TopNav({ user, onLogout }: TopNavProps) {
  return (
    <header className="top-nav">
      <div className="top-nav-inner">
        <div className="brand-wrap">
          <div className="brand-mark" aria-hidden="true">
            <Receipt size={18} />
          </div>
          <div>
            <div className="brand-title">ClaimProof</div>
            <div className="brand-sub">
              {user.role === 'admin' ? 'Admin Overview & Payouts' : 'Receipt Reimbursement Tracker'}
            </div>
          </div>
        </div>

        <div className="nav-user">
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, lineHeight: 1.2 }}>
              {user.displayName}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              @{user.username}
            </div>
          </div>
          <span className={`role-pill ${user.role === 'admin' ? 'admin' : ''}`}>
            {user.role === 'admin' ? 'Admin' : 'Employee'}
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onLogout}>
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  )
}
