import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import { AuthProvider } from './contexts/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import PublicOnlyRoute from './components/PublicOnlyRoute'
import ForgotPassword from './pages/ForgotPassword'
import Login from './pages/Login'
import Signup from './pages/Signup'
import AcceptInvite from './pages/AcceptInvite'
import Dashboard from './pages/Dashboard'
import {
  LoadingState,
  NotFoundPage,
  PermissionDeniedPage,
  SessionExpiredPage,
  StatePage,
  WorkspaceLoadingState,
} from './pages/StatePage'
import { PublicOrderingRoutes } from './pages/PublicOrdering'
import ManagerOverview from './pages/ManagerOverview'
import ManagerWorkspaceSection from './pages/ManagerWorkspaceSection'
import PlatformConsole from './pages/PlatformConsole'
import WorkspaceAccessRoute from './components/WorkspaceAccessRoute'
import RegistrationPage from './pages/RegistrationPage'
import OwnerWorkspaceSection from './pages/OwnerWorkspaceSection'
import Landing from './pages/Landing'
import './index.css'
import './internal/theme/glass-motion.css'
import './internal/theme/system-motion.css'
import { useSystemMotion } from './internal/hooks/useSystemMotion'

const Documentation = lazy(() => import('./pages/Documentation'))

const OwnerOverview = lazy(() => import('./pages/OwnerOverview'))

function App() {
  useSystemMotion()
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/r/:restaurantSlug/*" element={<PublicOrderingRoutes />} />
          <Route path="/docs/:topic?" element={<Suspense fallback={<LoadingState message="Loading documentation…" />}><Documentation /></Suspense>} />
          <Route element={<PublicOnlyRoute />}>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/signup" element={<Signup />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/accept-invite" element={<AcceptInvite />} />
            <Route path="/register" element={<RegistrationPage />} />
            <Route path="/application-status" element={<Dashboard />} />
            <Route element={<WorkspaceAccessRoute role="owner" />}>
              <Route path="/owner" element={<Suspense fallback={<WorkspaceLoadingState message="Loading restaurant overview." />}><OwnerOverview /></Suspense>} />
              <Route path="/owner/*" element={<OwnerWorkspaceSection />} />
            </Route>
            <Route element={<WorkspaceAccessRoute role="manager" />}>
              <Route path="/manager" element={<ManagerOverview />} />
              <Route path="/manager/*" element={<ManagerWorkspaceSection />} />
            </Route>
            <Route element={<WorkspaceAccessRoute role="platform" />}>
              <Route path="/platform/*" element={<PlatformConsole />} />
            </Route>
            <Route
              path="/restricted"
              element={
                <StatePage
                  title="Account access is restricted"
                  message="Normal restaurant operations are currently unavailable. You can still review permitted account and support options."
                />
              }
            />
            <Route
              path="/not-live"
              element={
                <StatePage
                  title="Restaurant is not live yet"
                  message="Your owner is still completing setup. Operations will become available when the restaurant is activated."
                  role="manager"
                />
              }
            />
            <Route path="/permission-denied" element={<PermissionDeniedPage />} />
            <Route
              path="/maintenance"
              element={
                <StatePage
                  title="Temporarily unavailable"
                  message="FairPrice is undergoing maintenance. Please try again shortly."
                />
              }
            />
            <Route path="/session-expired" element={<SessionExpiredPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
