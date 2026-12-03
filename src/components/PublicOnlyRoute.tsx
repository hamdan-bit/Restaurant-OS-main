import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import FoodLoader from './FoodLoader'

export default function PublicOnlyRoute() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <div className="auth-loading" role="status" aria-live="polite"><FoodLoader /><p>Loading…</p></div>
  }

  const isPasswordRecovery = location.pathname === '/login'
    && new URLSearchParams(location.search).get('recovery') === '1'

  if (user && !isPasswordRecovery) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}
