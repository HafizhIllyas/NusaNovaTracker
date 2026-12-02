import { useEffect, useState } from 'react'
import type { UserPublic } from '../shared/types'
import { AdminDashboard } from './components/AdminDashboard'
import { LoginView } from './components/LoginView'
import { TopNav } from './components/TopNav'
import { UserDashboard } from './components/UserDashboard'
import { getMe, logout } from './lib/api'

export function App() {
  const [user, setUser] = useState<UserPublic | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    getMe()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingSession(false))
  }, [])

  async function handleLogout() {
    try {
      await logout()
    } finally {
      setUser(null)
    }
  }

  if (checkingSession) {
    return (
      <div className="auth-page">
        <div style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
          Loading ClaimProof…
        </div>
      </div>
    )
  }

  if (!user) {
    return <LoginView onSuccess={setUser} />
  }

  return (
    <>
      <TopNav user={user} onLogout={() => void handleLogout()} />
      {user.role === 'admin' ? (
        <AdminDashboard />
      ) : (
        <UserDashboard user={user} />
      )}
    </>
  )
}

export default App
