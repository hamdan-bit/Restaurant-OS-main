import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

export default function PublicOnlyRoute() {
  const { user, loading, isPasswordRecovery: authRecovery } = useAuth()
  const location = useLocation()

  if (loading) {
    return <div className="fp-pending" role="status" aria-live="polite"><p>Loading…</p></div>
  }

  const hasRecoveryParam = location.pathname === '/login'
    && new URLSearchParams(location.search).get('recovery') === '1'

  if (authRecovery && location.pathname !== '/login') {
    return <Navigate to="/login?recovery=1" replace />
  }

  if (user && !authRecovery && !hasRecoveryParam) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}
