import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { CheckCircle2, Clock3, Info, AlertCircle, RefreshCw } from 'lucide-react'
import './Onboarding.css'
import { useAuth } from '../contexts/AuthContext'
import {
  getAccountDestination,
  getMyPendingManagerInvitations,
  type AccountDestination,
  type PendingManagerInvitation,
} from '../lib/data-services'
import { ErrorState, LoadingState } from './StatePage'

export default function Dashboard() {
  const { user } = useAuth()
  const [destination, setDestination] = useState<AccountDestination | null>(null)
  const [pendingInvitations, setPendingInvitations] = useState<PendingManagerInvitation[]>([])
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const pendingRefresh = useRef(false)

  const resolveDestination = async () => {
    if (pendingRefresh.current) return
    pendingRefresh.current = true
    setRefreshing(true)
    setError(null)
    try {
      const [dest, invites] = await Promise.all([
        getAccountDestination(),
        getMyPendingManagerInvitations().catch(() => [] as PendingManagerInvitation[]),
      ])
      setDestination(dest)
      setPendingInvitations(invites)
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Unable to resolve your workspace.')
    } finally {
      pendingRefresh.current = false
      setRefreshing(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([
      getAccountDestination(),
      getMyPendingManagerInvitations().catch(() => [] as PendingManagerInvitation[]),
    ])
      .then(([result, invites]) => {
        if (!active) return
        setDestination(result)
        setPendingInvitations(invites)
      })
      .catch((reason: unknown) => active && setError(reason instanceof Error ? reason.message : 'Unable to resolve your workspace.'))
      .finally(() => active && setRefreshing(false))
    return () => { active = false }
  }, [])

  if (error && destination?.kind !== 'application') {
    return <ErrorState title="Workspace unavailable" message={error} action={{ label: 'Sign out and try again', to: '/login' }} />
  }
  if (!destination) return <LoadingState message="Finding your FairPrice workspace…" />

  const metadataInviteId =
    typeof user?.user_metadata?.manager_invitation_id === 'string'
      ? user.user_metadata.manager_invitation_id
      : ''

  if (destination.kind === 'empty' && (pendingInvitations.length > 0 || metadataInviteId)) {
    const inviteId = pendingInvitations[0]?.id || metadataInviteId
    return <Navigate to={`/accept-invite?invitationId=${encodeURIComponent(inviteId)}`} replace />
  }

  if (destination.kind === 'application') {
    const application = destination.application
    const status = application.status
    const details = {
      PENDING_VERIFICATION: { title: 'Verification pending', message: 'Your restaurant application is awaiting platform verification.', icon: Clock3 },
      PENDING_APPROVAL: { title: 'Approval pending', message: 'Your restaurant application is awaiting platform approval.', icon: Clock3 },
      MORE_INFORMATION_REQUIRED: { title: 'More information required', message: 'The platform team needs more information. Contact the platform team for the requested next steps.', icon: Info },
      APPROVED: { title: 'Application approved', message: 'Your tenant is being provisioned. Refresh to check for workspace access.', icon: CheckCircle2 },
      REJECTED: { title: 'Application not approved', message: 'Your application was not approved.', icon: AlertCircle },
    }[status]
    const StatusIcon = details.icon
    const formatDate = (value: string | null) => {
      if (!value) return 'Not recorded'
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleString()
    }
    return <AppShell>
      <section className="fp-onboarding fp-application-status">
        <header className="fp-onboarding-header"><h1>Application status</h1><p>Review the latest status recorded by the platform.</p></header>
        <div className="fp-application-grid">
          <section className="fp-onboarding-card fp-application-result">
            <div className="fp-application-indicator" data-status={status}><StatusIcon size={30} aria-hidden="true" /></div>
            <h2>{details.title}</h2><p>{details.message}</p>
            {application.decision_reason && (status === 'REJECTED' || status === 'MORE_INFORMATION_REQUIRED') && <div className="fp-application-reason"><strong>Platform decision</strong><p>{application.decision_reason}</p></div>}
            {error && <div className="fp-onboarding-error" role="alert"><strong>Could not refresh status</strong><p>{error}</p><p>Showing the last loaded application status.</p></div>}
            <button className="fp-onboarding-primary" disabled={refreshing} onClick={() => void resolveDestination()} type="button"><RefreshCw size={17} aria-hidden="true" /> {refreshing ? 'Checking status…' : 'Refresh status'}</button>
            {refreshing && <p role="status" className="fp-onboarding-hint">Checking the latest application status.</p>}
          </section>
          <section className="fp-onboarding-card"><h2>Application details</h2><dl className="fp-onboarding-summary"><div><dt>Restaurant</dt><dd>{application.business_name}</dd></div><div><dt>Public URL slug</dt><dd><code>/r/{application.public_slug}</code></dd></div><div><dt>Owner</dt><dd>{application.owner_name}</dd></div><div><dt>Submitted record</dt><dd>{formatDate(application.created_at)}</dd></div><div><dt>Last updated</dt><dd>{formatDate(application.updated_at)}</dd></div><div><dt>Reviewed</dt><dd>{formatDate(application.reviewed_at)}</dd></div></dl></section>
        </div>
      </section>
    </AppShell>
  }
  if (destination.kind === 'empty') {
    return <AppShell><section className="fp-onboarding"><header className="fp-onboarding-header"><h1>No workspace yet</h1><p>Your account is ready, but it is not linked to a restaurant workspace or application.</p></header><section className="fp-onboarding-card fp-application-result"><h2>Register your restaurant</h2><p>Enter your restaurant details and submit them for platform review.</p><Link className="fp-onboarding-primary" to="/register">Register your restaurant</Link></section></section></AppShell>
  }
  return <Navigate to={destination.path} replace />
}
