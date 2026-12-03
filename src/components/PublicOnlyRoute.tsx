import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import FoodLoader from './FoodLoader'

export default function PublicOnlyRoute() {
  const { user, loading } = useAuth()

  if (loading) {
    return <div className="auth-loading" role="status" aria-live="polite"><FoodLoader /><p>Loading…</p></div>
  }

  if (user) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}
