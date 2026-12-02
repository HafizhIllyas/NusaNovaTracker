import { useState, type FormEvent } from 'react'
import { AlertCircle, Lock, LogIn, Receipt } from 'lucide-react'
import type { UserPublic } from '../../shared/types'
import { login } from '../lib/api'

interface LoginViewProps {
  readonly onSuccess: (user: UserPublic) => void
}

export function LoginView({ onSuccess }: LoginViewProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      const result = await login(username.trim(), password)
      onSuccess(result.user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="card auth-card">
        <div className="brand-wrap" style={{ marginBottom: '1.5rem' }}>
          <div className="brand-mark" aria-hidden="true">
            <Receipt size={19} />
          </div>
          <div>
            <h1 className="brand-title" style={{ fontSize: '1.25rem' }}>
              ClaimProof
            </h1>
            <div className="brand-sub">Receipt Reimbursement &amp; Owed Tally</div>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <label className="field">
            <span className="field-label">Username</span>
            <input
              className="input"
              name="username"
              autoComplete="username"
              placeholder="Enter your username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </label>

          <label className="field">
            <span className="field-label">Password</span>
            <input
              className="input"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: '0.3rem' }}>
            <LogIn size={16} />
            <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>

        <div
          style={{
            marginTop: '1.25rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--border-hairline)',
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
          }}
        >
          <Lock size={13} />
          <span>Accounts are managed by your administrator.</span>
        </div>
      </div>
    </div>
  )
}
