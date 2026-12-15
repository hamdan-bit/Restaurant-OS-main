import { Link, useLocation } from 'react-router-dom'
import { Button, Header, Segment } from 'semantic-ui-react'
import AppShell, { type AppRole } from '../components/AppShell'
import FoodLoader from '../components/FoodLoader'
import './StatePage.css'

type StatePageProps = {
  title: string
  message: string
  action?: { label: string; to: string; onClick?: () => void }
  role?: AppRole
}

export function LoadingState({ message = 'Loading…' }: { message?: string }) {
  return <div className="shared-state shared-state-loading" role="status" aria-live="polite"><FoodLoader /><p>{message}</p></div>
}

export function WorkspaceLoadingState({ message }: { message: string }) {
  const { pathname } = useLocation()
  const list = /^\/(manager|owner)\/(orders|customers|payments|staff|tables|menu|qr-codes)/.test(pathname)
  const history = pathname === '/manager/orders/history'
  return (
    <section className="workspace-loading" role="status" aria-live="polite">
      <div className="workspace-loading-heading">
        <FoodLoader />
        <p>{message}</p>
      </div>
      {(!list || history) && <div className="workspace-skeleton-metrics" style={history ? { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' } : undefined} aria-hidden="true">
        {Array.from({ length: history ? 3 : 4 }, (_, index) => <span className="workspace-skeleton-card" key={index} />)}
      </div>}
      {list ? <div className="fp-loading-rows" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => <span className="workspace-skeleton-card" key={index} />)}
      </div> : <div className="workspace-skeleton-panels" aria-hidden="true">
        <span className="workspace-skeleton-panel" />
        <span className="workspace-skeleton-panel" />
      </div>}
    </section>
  )
}

export function ErrorState({ title = 'Something went wrong', message, action }: StatePageProps) {
  return <StatePage title={title} message={message} action={action} />
}

export function EmptyState({ title, message, action }: StatePageProps) {
  return <Segment className="shared-state shared-state-empty"><span className="empty-mark">—</span><h2>{title}</h2><p>{message}</p>{action && <Button as={Link} to={action.to} primary className="state-action">{action.label}</Button>}</Segment>
}

export function StatePage({ title, message, action, role = 'owner' }: StatePageProps) {
  return (
    <AppShell role={role}>
      <Segment className="state-page">
        <span className="state-mark">i</span>
        <p className="state-eyebrow">FairPrice Restaurant OS</p>
        <Header as="h1">{title}</Header>
        <p>{message}</p>
        {action && (action.onClick
          ? <Button primary className="state-action state-button" onClick={action.onClick}>{action.label}</Button>
          : <Button as={Link} to={action.to} primary className="state-action">{action.label}</Button>)}
      </Segment>
    </AppShell>
  )
}

export function WorkspacePlaceholder({ role = 'owner' }: { role?: AppRole }) {
  const location = useLocation()
  const title = location.pathname === `/${role}` ? 'Workspace overview' : 'Workspace section'
  return (
    <AppShell role={role}>
      <Segment className="workspace-placeholder">
        <p className="state-eyebrow">{role === 'platform' ? 'FAIRPRICE PLATFORM' : 'SAVANNA TABLE'}</p>
        <Header as="h1">{title}</Header>
        <p>This shared workspace is ready for the next feature module.</p>
        <span className="prototype-badge">Foundation route</span>
      </Segment>
    </AppShell>
  )
}

export function NotFoundPage() {
  return (
    <StatePage
      title="Page not found"
      message="The page you requested does not exist or is no longer available."
      action={{ label: 'Go to dashboard', to: '/dashboard' }}
    />
  )
}

export function PermissionDeniedPage() {
  return (
    <StatePage
      title="Permission denied"
      message="You do not have permission to view this area. Ask the workspace owner if you need access."
      action={{ label: 'Return to dashboard', to: '/dashboard' }}
    />
  )
}

export function SessionExpiredPage() {
  return (
    <StatePage
      title="Your session expired"
      message="For your security, please sign in again to continue."
      action={{ label: 'Sign in again', to: '/login' }}
    />
  )
}
