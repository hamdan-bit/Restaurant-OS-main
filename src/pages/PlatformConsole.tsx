import { createPortal } from 'react-dom'
import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Segment } from 'semantic-ui-react'
import AppShell from '../components/AppShell'
import Skeleton from '../components/Skeleton'
import { useAuth } from '../contexts/AuthContext'
import {
  approveRegistration,
  getPlatformAdminDirectory,
  getPlatformConsole,
  getCurrentPlatformRole,
  invitePlatformAdmin,
  rejectRegistration,
  requestRegistrationInformation,
  saveSubscriptionPlan,
  updateTenantStatus,
  type PlatformAdminDirectoryEntry,
  type PlatformConsoleData,
  type PlatformPlanInput,
} from '../lib/data-services'
import type { Tables } from '../lib/database.types'
import './PlatformConsole.css'

type PlatformView =
  | 'overview'
  | 'registrations'
  | 'tenants'
  | 'plans'
  | 'subscriptions'
  | 'billing'
  | 'users'
  | 'support'
  | 'health'
  | 'audit'

type FilterStatus = 'all' | 'pending' | 'approved'
type SubscriptionPlan = Tables<'subscription_plans'>
const planFeatureCodes = [
  'digital_menu',
  'qr_dine_in_ordering',
  'remote_ordering',
  'sales_reports',
  'advanced_reports',
  'manager_accounts',
  'csv_export',
]

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value)
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`
  }
  return raw
}

function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ]
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

function escapeHtml(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value)
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function exportPrintablePdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
) {
  const popup = window.open('', '_blank', 'width=960,height=720')
  if (!popup) return
  const headCells = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')
  const bodyRows = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('')
  popup.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} — FairPrice Platform</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #17231f; margin: 32px; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    p { margin: 0 0 18px; color: #566860; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #d5e0d8; padding: 8px 10px; text-align: left; }
    th { background: #f4f8f4; font-weight: 700; text-transform: uppercase; font-size: 10px; }
    @media print { body { margin: 16px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(subtitle)} · Exported ${escapeHtml(new Date().toLocaleString())}</p>
  <table>
    <thead><tr>${headCells}</tr></thead>
    <tbody>${bodyRows || `<tr><td colspan="${headers.length}">No records to export.</td></tr>`}</tbody>
  </table>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`)
  popup.document.close()
}

function statusLabel(value: string) {
  return value.replaceAll('_', ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())
}

function statusTone(value: string) {
  const status = value.toUpperCase()
  if (['APPROVED', 'ACTIVE', 'PAID', 'CONFIRMED', 'TRIAL', 'OPERATIONAL'].includes(status)) return 'success'
  if (['PENDING', 'PENDING_SETUP', 'PENDING_APPROVAL', 'PENDING_VERIFICATION', 'MORE_INFORMATION_REQUIRED', 'OPEN', 'PAST_DUE', 'GRACE_PERIOD'].includes(status)) return 'pending'
  if (['REJECTED', 'SUSPENDED', 'OVERDUE', 'FAILED', 'CLOSED'].includes(status)) return 'danger'
  return 'neutral'
}

function money(value: number, currency = 'UGX') {
  return `${currency} ${new Intl.NumberFormat('en-UG', { maximumFractionDigits: 0 }).format(value)}`
}

function formatDate(value: string | null, withTime = false) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-UG', {
    dateStyle: 'medium',
    ...(withTime ? { timeStyle: 'short' as const } : {}),
  }).format(date)
}

function isCurrentSubscription(status: string) {
  return ['TRIAL', 'ACTIVE', 'PAST_DUE', 'GRACE_PERIOD'].includes(status)
}

function resolveView(pathname: string): PlatformView {
  if (pathname === '/platform') return 'overview'
  if (pathname.includes('/registrations')) return 'registrations'
  if (pathname.includes('/tenants')) return 'tenants'
  if (pathname.includes('/plans')) return 'plans'
  if (pathname.includes('/subscriptions')) return 'subscriptions'
  if (pathname.includes('/billing')) return 'billing'
  if (pathname.includes('/users')) return 'users'
  if (pathname.includes('/support')) return 'support'
  if (pathname.includes('/health')) return 'health'
  if (pathname.includes('/audit')) return 'audit'
  return 'overview'
}

export default function PlatformConsole() {
  const [data, setData] = useState<PlatformConsoleData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      setData(await getPlatformConsole())
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Unable to load platform data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void Promise.resolve()
      .then(getPlatformConsole)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load platform data.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  if (loading && !data) {
    return <AppShell role="platform"><PlatformLoadingState /></AppShell>
  }
  if (!data) {
    return <AppShell role="platform"><section className="platform-error"><h1>Platform console unavailable</h1><p>{error ?? 'Platform data could not be loaded.'}</p><button className="ui button primary" type="button" onClick={() => void refresh()}>Try again</button></section></AppShell>
  }

  return (
    <AppShell role="platform">
      {error && <p className="platform-alert" role="alert">{error}</p>}
      <ConsoleContent data={data} refresh={refresh} />
    </AppShell>
  )
}

function ConsoleContent({ data, refresh }: { data: PlatformConsoleData; refresh: () => Promise<void> }) {
  const view = resolveView(useLocation().pathname)
  const pendingApprovals = data.applications.filter((application) =>
    ['PENDING_VERIFICATION', 'PENDING_APPROVAL', 'MORE_INFORMATION_REQUIRED'].includes(application.status),
  ).length
  const activeTenants = data.restaurants.filter((restaurant) => restaurant.status === 'ACTIVE').length
  const activeSubscriptions = data.subscriptions.filter((subscription) => isCurrentSubscription(subscription.status))
  const monthlyRevenue = activeSubscriptions.reduce((sum, subscription) => {
    const plan = data.plans.find((candidate) => candidate.id === subscription.plan_id)
    return sum + (plan?.monthly_price ?? 0)
  }, 0)

  return (
    <div className="platform-page">
      {view === 'overview' && <Overview data={data} pending={pendingApprovals} activeTenants={activeTenants} activeSubscriptions={activeSubscriptions.length} monthlyRevenue={monthlyRevenue} />}
      {view === 'registrations' && <Registrations data={data} refresh={refresh} />}
      {view === 'tenants' && <Tenants data={data} refresh={refresh} />}
      {view === 'plans' && <Plans data={data} refresh={refresh} />}
      {view === 'subscriptions' && <Subscriptions data={data} />}
      {view === 'billing' && <Billing data={data} monthlyRevenue={monthlyRevenue} />}
      {view === 'users' && <PlatformUsers />}
      {view === 'support' && <Support />}
      {view === 'health' && <SystemHealth data={data} />}
      {view === 'audit' && <Audit data={data} />}
    </div>
  )
}

function PlatformHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <section className="platform-intro">
      <div>
        <p className="platform-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="platform-header-actions">{actions}</div>}
    </section>
  )
}

function Overview({
  data,
  pending,
  activeTenants,
  activeSubscriptions,
  monthlyRevenue,
}: {
  data: PlatformConsoleData
  pending: number
  activeTenants: number
  activeSubscriptions: number
  monthlyRevenue: number
}) {
  return (
    <>
      <PlatformHeader eyebrow="FAIRPRICE PLATFORM" title="Platform overview" description="Monitor tenant growth, approvals, and subscription health across FairPrice." />
      <section className="platform-metrics" aria-label="Platform key metrics">
        <Metric label="Pending approvals" value={pending} detail="Applications requiring review" primary />
        <Metric label="Active tenants" value={activeTenants} detail={`${data.restaurants.length} total restaurant accounts`} />
        <Metric label="Active subscriptions" value={activeSubscriptions} detail={`${data.plans.length} plans configured`} />
        <Metric label="Monthly recurring revenue" value={money(monthlyRevenue)} detail="Based on current subscription prices" />
      </section>
      <section className="platform-columns">
        <Segment className="platform-panel">
          <PanelHeading label="REGISTRATION PIPELINE" title="Recent applications" to="/platform/registrations" />
          {data.applications.length ? (
            <div className="platform-list">
              {data.applications.slice(0, 5).map((application) => (
                <Link to="/platform/registrations" className="platform-row" key={application.id}>
                  <span><strong>{application.business_name}</strong><small>{application.owner_name} · {application.contact_email}</small></span>
                  <StatusBadge status={application.status} />
                </Link>
              ))}
            </div>
          ) : <EmptyState title="No applications yet" detail="New restaurant applications will appear here." />}
        </Segment>
        <Segment className="platform-panel">
          <PanelHeading label="TENANT HEALTH" title="Recent tenant accounts" to="/platform/tenants" />
          {data.restaurants.length ? (
            <div className="platform-list">
              {data.restaurants.slice(0, 5).map((restaurant) => (
                <Link to="/platform/tenants" className="platform-row" key={restaurant.id}>
                  <span><strong>{restaurant.name}</strong><small>{restaurant.public_slug}</small></span>
                  <StatusBadge status={restaurant.status} />
                </Link>
              ))}
            </div>
          ) : <EmptyState title="No tenant accounts yet" detail="Approved workspaces will appear here." />}
        </Segment>
      </section>
    </>
  )
}

function Registrations({ data, refresh }: { data: PlatformConsoleData; refresh: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<FilterStatus>('all')
  const applications = useMemo(() => data.applications.filter((application) => {
    const statusMatches = filter === 'all'
      || (filter === 'pending' && ['PENDING_APPROVAL', 'PENDING_VERIFICATION', 'MORE_INFORMATION_REQUIRED'].includes(application.status))
      || (filter === 'approved' && application.status === 'APPROVED')
    const value = `${application.business_name} ${application.owner_name} ${application.contact_email} ${application.public_slug}`.toLowerCase()
    return statusMatches && value.includes(search.trim().toLowerCase())
  }), [data.applications, filter, search])
  const selected = data.applications.find((application) => application.id === selectedId) ?? null

  return (
    <>
      <PlatformHeader eyebrow="PLATFORM OPERATIONS" title="Registration approvals" description="Review applications and create tenant workspaces only after an explicit platform decision." />
      <SearchAndFilter search={search} onSearch={setSearch} filter={filter} onFilter={setFilter} label="Search applications" />
      <div className="platform-table-wrap">
        <table className="platform-table registrations-table">
          <thead><tr><th>Business</th><th>Owner</th><th>Contact</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {applications.map((application) => (
              <tr key={application.id}>
                <td><strong>{application.business_name}</strong><small>{application.public_slug}</small></td>
                <td>{application.owner_name}</td>
                <td><a href={`mailto:${application.contact_email}`}>{application.contact_email}</a></td>
                <td><StatusBadge status={application.status} /></td>
                <td><button className="ui button table-action" type="button" onClick={() => setSelectedId(application.id)}>Review</button></td>
              </tr>
            ))}
            {!applications.length && <TableEmpty colSpan={5} title="No matching applications" detail="Try changing the search or status filter." />}
          </tbody>
        </table>
      </div>
      {selected && <RegistrationReview application={selected} plans={data.plans} close={() => setSelectedId(null)} refresh={refresh} />}
    </>
  )
}

function RegistrationReview({
  application,
  plans,
  close,
  refresh,
}: {
  application: Tables<'registration_applications'>
  plans: SubscriptionPlan[]
  close: () => void
  refresh: () => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [planId, setPlanId] = useState('')
  const [trialDays, setTrialDays] = useState(14)
  const [busyAction, setBusyAction] = useState<'approve' | 'reject' | 'info' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const decide = async (action: 'approve' | 'reject' | 'info') => {
    setBusyAction(action)
    setError(null)
    try {
      if (action === 'approve') await approveRegistration(application.id, planId || null, trialDays)
      if (action === 'reject') await rejectRegistration(application.id, reason)
      if (action === 'info') await requestRegistrationInformation(application.id, reason)
      close()
      await refresh()
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'The application decision could not be saved.')
    } finally {
      setBusyAction(null)
    }
  }

  return (
    <div className="platform-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="platform-modal" role="dialog" aria-modal="true" aria-labelledby="review-title">
        <button className="platform-modal-close" type="button" aria-label="Close application review" onClick={close}>×</button>
        <p className="platform-eyebrow">APPLICATION DETAIL</p>
        <h2 id="review-title">{application.business_name}</h2>
        <p className="modal-description">{application.owner_name} · {application.contact_email} · {application.contact_phone ?? 'No phone provided'}</p>
        <label className="platform-field">Plan
          <select value={planId} onChange={(event) => setPlanId(event.target.value)}>
            <option value="">No subscription</option>
            {plans.filter((plan) => plan.is_active).map((plan) => <option key={plan.id} value={plan.id}>{plan.name} · {money(plan.monthly_price)}</option>)}
          </select>
        </label>
        <label className="platform-field">Trial days
          <input type="number" min="0" max="365" value={trialDays} onChange={(event) => setTrialDays(Number(event.target.value))} />
        </label>
        <label className="platform-field">Decision note
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required for rejection or information requests" />
        </label>
        {error && <p className="platform-alert" role="alert">{error}</p>}
        <div className="decision-actions">
          <AsyncButton primary loading={busyAction === 'approve'} disabled={busyAction !== null} onClick={() => void decide('approve')}>Approve & create tenant</AsyncButton>
          <AsyncButton basic loading={busyAction === 'info'} disabled={busyAction !== null} onClick={() => void decide('info')}>Request information</AsyncButton>
          <AsyncButton negative loading={busyAction === 'reject'} disabled={busyAction !== null} onClick={() => void decide('reject')}>Reject application</AsyncButton>
        </div>
      </section>
    </div>
  )
}

function Tenants({ data, refresh }: { data: PlatformConsoleData; refresh: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PENDING_SETUP' | 'SUSPENDED' | 'CLOSED'>('ALL')
  const [updatingStatus, setUpdatingStatus] = useState<PlatformConsoleData['restaurants'][number]['status'] | null>(null)
  const [modalError, setModalError] = useState<string | null>(null)

  const tenants = useMemo(() => data.restaurants.filter((restaurant) => {
    const statusMatches = statusFilter === 'ALL' || restaurant.status === statusFilter
    const value = `${restaurant.name} ${restaurant.public_slug} ${restaurant.address ?? ''} ${restaurant.phone ?? ''}`.toLowerCase()
    return statusMatches && value.includes(search.trim().toLowerCase())
  }), [data.restaurants, statusFilter, search])
  const selected = data.restaurants.find((restaurant) => restaurant.id === selectedId) ?? null

  const tenantExportHeaders = ['Restaurant', 'Slug', 'Phone', 'Location', 'Status', 'Currency', 'Created']
  const tenantExportRows = tenants.map((r) => [
    r.name,
    r.public_slug,
    r.phone ?? '',
    r.address ?? '',
    r.status,
    r.currency,
    formatDate(r.created_at),
  ])

  const changeStatus = async (nextStatus: PlatformConsoleData['restaurants'][number]['status']) => {
    if (!selected) return
    if (nextStatus === 'CLOSED' && !window.confirm(`Close "${selected.name}"? Customers and staff will no longer be able to operate this workspace.`)) {
      return
    }
    setUpdatingStatus(nextStatus)
    setModalError(null)
    try {
      await updateTenantStatus(selected.id, nextStatus)
      await refresh()
    } catch (reason) {
      setModalError(reason instanceof Error ? reason.message : 'Unable to update tenant status.')
    } finally {
      setUpdatingStatus(null)
    }
  }

  return (
    <>
      <PlatformHeader
        eyebrow="PLATFORM OPERATIONS"
        title="Tenant accounts"
        description="Review restaurant workspaces, manage operational status, and export tenant records."
        actions={(
          <>
            <button
              className="ui button"
              type="button"
              onClick={() => downloadCsv('fairprice-tenants.csv', tenantExportHeaders, tenantExportRows)}
            >
              Export CSV
            </button>
            <button
              className="ui button"
              type="button"
              onClick={() => exportPrintablePdf('Tenant Accounts', `${tenants.length} restaurant workspace(s)`, tenantExportHeaders, tenantExportRows)}
            >
              Export PDF
            </button>
          </>
        )}
      />
      <div className="platform-toolbar">
        <label className="platform-search">
          <span className="sr-only">Search tenants</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tenants" />
        </label>
        <div className="filter-tabs" role="group" aria-label="Tenant status filter">
          {(['ALL', 'ACTIVE', 'PENDING_SETUP', 'SUSPENDED', 'CLOSED'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={statusFilter === item ? 'is-selected' : ''}
              onClick={() => setStatusFilter(item)}
            >
              {item === 'ALL' ? 'All' : statusLabel(item)}
            </button>
          ))}
        </div>
      </div>
      <div className="platform-table-wrap">
        <table className="platform-table tenants-table">
          <thead><tr><th>Restaurant</th><th>Slug</th><th>Location</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
          <tbody>
            {tenants.map((restaurant) => (
              <tr key={restaurant.id}>
                <td><strong>{restaurant.name}</strong><small>{restaurant.phone ?? 'No phone provided'}</small></td>
                <td>{restaurant.public_slug}</td>
                <td>{restaurant.address ?? 'Not set'}</td>
                <td><StatusBadge status={restaurant.status} /></td>
                <td className="tabular-numbers">{formatDate(restaurant.created_at)}</td>
                <td>
                  <button
                    className="ui button table-action"
                    type="button"
                    onClick={() => { setModalError(null); setSelectedId(restaurant.id) }}
                  >
                    Manage
                  </button>
                </td>
              </tr>
            ))}
            {!tenants.length && <TableEmpty colSpan={6} title="No matching tenants" detail="Try changing the search or status filter." />}
          </tbody>
        </table>
      </div>
      {selected && createPortal(
        <div className="platform-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setSelectedId(null)}>
          <section className="platform-modal tenant-detail" role="dialog" aria-modal="true" aria-labelledby="tenant-detail-title">
            <button className="platform-modal-close" type="button" aria-label="Close tenant details" onClick={() => setSelectedId(null)}>×</button>
            <p className="platform-eyebrow">TENANT ACCOUNT</p>
            <h2 id="tenant-detail-title">{selected.name}</h2>
            <StatusBadge status={selected.status} />
            {modalError && <p className="platform-form-error" style={{ marginTop: 10 }}>{modalError}</p>}
            <dl>
              <div><dt>Public slug</dt><dd>{selected.public_slug}</dd></div>
              <div><dt>Phone</dt><dd>{selected.phone ?? 'Not provided'}</dd></div>
              <div><dt>Location</dt><dd>{selected.address ?? 'Not provided'}</dd></div>
              <div><dt>Currency</dt><dd>{selected.currency}</dd></div>
              <div><dt>Created</dt><dd>{formatDate(selected.created_at)}</dd></div>
            </dl>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
              <AsyncButton
                className="ui button primary"
                loading={updatingStatus === 'ACTIVE'}
                disabled={Boolean(updatingStatus) || selected.status === 'ACTIVE'}
                onClick={() => changeStatus('ACTIVE')}
              >
                Activate
              </AsyncButton>
              <AsyncButton
                className="ui button"
                loading={updatingStatus === 'SUSPENDED'}
                disabled={Boolean(updatingStatus) || selected.status === 'SUSPENDED'}
                onClick={() => changeStatus('SUSPENDED')}
              >
                Suspend
              </AsyncButton>
              <AsyncButton
                className="ui button"
                loading={updatingStatus === 'CLOSED'}
                disabled={Boolean(updatingStatus) || selected.status === 'CLOSED'}
                onClick={() => changeStatus('CLOSED')}
              >
                Close tenant
              </AsyncButton>
              <Link className="platform-button platform-button--secondary" to={`/r/${selected.public_slug}`} target="_blank" rel="noreferrer">View public restaurant</Link>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </>
  )
}

function Plans({ data, refresh }: { data: PlatformConsoleData; refresh: () => Promise<void> }) {
  const [billingPeriod, setBillingPeriod] = useState<'monthly' | 'annual'>('monthly')
  const [editing, setEditing] = useState<SubscriptionPlan | null | undefined>(undefined)

  return (
    <>
      <PlatformHeader
        eyebrow="REVENUE CONFIGURATION"
        title="Subscription plans"
        description="Review plan features and pricing for restaurant workspaces."
        actions={<button className="ui button primary" type="button" onClick={() => setEditing(null)}>+ New plan</button>}
      />
      <div className="plan-toolbar">
        <div className="billing-period" aria-label="Billing period">
          <button type="button" className={billingPeriod === 'monthly' ? 'is-selected' : ''} aria-pressed={billingPeriod === 'monthly'} onClick={() => setBillingPeriod('monthly')}>Monthly</button>
          <button type="button" className={billingPeriod === 'annual' ? 'is-selected' : ''} aria-pressed={billingPeriod === 'annual'} onClick={() => setBillingPeriod('annual')}>Annual</button>
        </div>
      </div>
      <section className="plan-grid" aria-label="Subscription plans">
        {data.plans.map((plan) => {
          const features = data.planEntitlements.filter((item) => item.plan_id === plan.id && item.enabled).slice(0, 4)
          const activeTenants = new Set(data.subscriptions.filter((subscription) => subscription.plan_id === plan.id && isCurrentSubscription(subscription.status)).map((subscription) => subscription.restaurant_id)).size
          const price = billingPeriod === 'monthly' ? plan.monthly_price : plan.annual_price
          return (
            <article className="plan-card" key={plan.id}>
              <div className="plan-card-heading"><StatusBadge status={plan.is_active ? 'ACTIVE' : 'SUSPENDED'} /><span>{activeTenants} active {activeTenants === 1 ? 'tenant' : 'tenants'}</span></div>
              <h2>{plan.name}</h2>
              <p className="plan-description">{plan.description ?? 'No description provided.'}</p>
              <p className="plan-price tabular-numbers">{money(price)}<small>/{billingPeriod === 'monthly' ? 'month' : 'year'}</small></p>
              <ul className="plan-features">
                {features.length ? features.map((feature) => (
                  <li key={feature.feature_code}>
                    <span aria-hidden="true">✓</span>
                    {featureLabel(feature.feature_code, feature.limit_value)}
                  </li>
                )) : <li className="plan-no-features">No enabled features configured</li>}
              </ul>
              <button className="ui button basic" type="button" onClick={() => setEditing(plan)}>Edit plan</button>
            </article>
          )
        })}
        {!data.plans.length && <EmptyState title="No subscription plans" detail="Create a plan to make it available for tenant subscriptions." />}
      </section>
      {editing !== undefined && (
        <PlanEditor
          plan={editing}
          initialFeatures={editing ? data.planEntitlements.filter((item) => item.plan_id === editing.id && item.enabled).map((item) => item.feature_code) : ['digital_menu', 'qr_dine_in_ordering', 'sales_reports', 'manager_accounts']}
          close={() => setEditing(undefined)}
          onSaved={refresh}
        />
      )}
    </>
  )
}

function featureLabel(code: string, limit: number | null) {
  const labels: Record<string, string> = {
    digital_menu: 'Digital menu',
    qr_dine_in_ordering: 'QR dine-in ordering',
    remote_ordering: 'Remote ordering',
    sales_reports: 'Sales reports',
    advanced_reports: 'Advanced reports',
    manager_accounts: 'Manager accounts',
    csv_export: 'CSV exports',
  }
  const label = labels[code] ?? statusLabel(code)
  return limit === null ? label : `${label} (up to ${limit})`
}

function PlanEditor({
  plan,
  initialFeatures,
  close,
  onSaved,
}: {
  plan: SubscriptionPlan | null
  initialFeatures: string[]
  close: () => void
  onSaved: () => Promise<void>
}) {
  const [name, setName] = useState(plan?.name ?? '')
  const [description, setDescription] = useState(plan?.description ?? '')
  const [monthlyPrice, setMonthlyPrice] = useState(String(plan?.monthly_price ?? 0))
  const [annualPrice, setAnnualPrice] = useState(String(plan?.annual_price ?? 0))
  const [active, setActive] = useState(plan?.is_active ?? true)
  const [features, setFeatures] = useState(initialFeatures)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const input: PlatformPlanInput = {
        name: name.trim(),
        description: description.trim() || null,
        monthly_price: Number(monthlyPrice),
        annual_price: Number(annualPrice),
        is_active: active,
      }
      if (!input.name || !Number.isFinite(input.monthly_price) || !Number.isFinite(input.annual_price) || input.monthly_price < 0 || input.annual_price < 0) {
        throw new Error('Enter a plan name and valid non-negative prices.')
      }
      await saveSubscriptionPlan(input, plan?.id, features)
      await onSaved()
      close()
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'The plan could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="platform-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && !saving && close()}>
      <form className="platform-modal" onSubmit={(event) => void submit(event)} aria-labelledby="plan-editor-title">
        <button className="platform-modal-close" type="button" aria-label="Close plan editor" disabled={saving} onClick={close}>×</button>
        <p className="platform-eyebrow">PLAN CONFIGURATION</p>
        <h2 id="plan-editor-title">{plan ? 'Edit plan' : 'Create a plan'}</h2>
        <label className="platform-field">Plan name<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={60} /></label>
        <label className="platform-field">Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={240} /></label>
        <div className="plan-price-fields">
          <label className="platform-field">Monthly price (UGX)<input type="number" min="0" step="1" value={monthlyPrice} onChange={(event) => setMonthlyPrice(event.target.value)} required /></label>
          <label className="platform-field">Annual price (UGX)<input type="number" min="0" step="1" value={annualPrice} onChange={(event) => setAnnualPrice(event.target.value)} required /></label>
        </div>
        <fieldset className="plan-feature-editor">
          <legend>Included features</legend>
          <div>
            {planFeatureCodes.map((code) => (
              <label key={code}>
                <input
                  type="checkbox"
                  checked={features.includes(code)}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked
                    setFeatures((current) => checked
                      ? [...current, code]
                      : current.filter((feature) => feature !== code))
                  }}
                />
                <span>{featureLabel(code, null)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="platform-checkbox"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /> Available for new subscriptions</label>
        {error && <p className="platform-alert" role="alert">{error}</p>}
        <AsyncButton primary type="submit" loading={saving}>Save plan</AsyncButton>
      </form>
    </div>
  )
}

function Subscriptions({ data }: { data: PlatformConsoleData }) {
  const activeSubscriptions = data.subscriptions.filter((subscription) => isCurrentSubscription(subscription.status))
  if (!activeSubscriptions.length) {
    return (
      <>
        <PlatformHeader eyebrow="REVENUE OPERATIONS" title="Subscriptions" description="Monitor subscription lifecycle across restaurant accounts." />
        <Segment className="platform-empty-subscriptions">
          <span className="empty-icon" aria-hidden="true">↻</span>
          <h2>No active tenant subscriptions yet</h2>
          <p>Once a restaurant starts a plan, its current subscription and billing period will appear here.</p>
          <Link className="platform-button" to="/platform/plans">View subscription plans</Link>
        </Segment>
      </>
    )
  }

  return (
    <>
      <PlatformHeader eyebrow="REVENUE OPERATIONS" title="Subscriptions" description="Monitor current tenant plans and their billing periods." />
      <div className="platform-table-wrap">
        <table className="platform-table subscriptions-table">
          <thead><tr><th>Restaurant</th><th>Plan</th><th>Status</th><th>Started</th><th>Period end</th></tr></thead>
          <tbody>
            {activeSubscriptions.map((subscription) => (
              <tr key={subscription.id}>
                <td>{data.restaurants.find((restaurant) => restaurant.id === subscription.restaurant_id)?.name ?? 'Unknown tenant'}</td>
                <td>{data.plans.find((plan) => plan.id === subscription.plan_id)?.name ?? 'Unknown plan'}</td>
                <td><StatusBadge status={subscription.status} /></td>
                <td className="tabular-numbers">{formatDate(subscription.starts_at)}</td>
                <td className="tabular-numbers">{formatDate(subscription.current_period_end)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Billing({ data, monthlyRevenue }: { data: PlatformConsoleData; monthlyRevenue: number }) {
  const collected = data.invoices.filter((invoice) => invoice.paid_at || ['PAID', 'CONFIRMED'].includes(invoice.status.toUpperCase())).reduce((sum, invoice) => sum + invoice.amount, 0)
  const pending = data.invoices.filter((invoice) => !invoice.paid_at && !['PAID', 'CONFIRMED', 'CANCELLED', 'VOID'].includes(invoice.status.toUpperCase())).reduce((sum, invoice) => sum + invoice.amount, 0)
  const subscriptionById = new Map(data.subscriptions.map((subscription) => [subscription.id, subscription]))

  return (
    <>
      <PlatformHeader
        eyebrow="REVENUE OPERATIONS"
        title="Billing & revenue"
        description="Track recurring revenue, invoice collections, and outstanding tenant balances."
        actions={(
          <>
            <button
              className="ui button"
              type="button"
              onClick={() => downloadCsv(
                'fairprice-billing-invoices.csv',
                ['Invoice Ref', 'Restaurant', 'Amount', 'Currency', 'Status', 'Issued', 'Due'],
                data.invoices.map((inv) => {
                  const sub = subscriptionById.get(inv.subscription_id)
                  const rest = sub ? data.restaurants.find((r) => r.id === sub.restaurant_id) : undefined
                  return [
                    inv.provider_reference ?? inv.id.slice(0, 8).toUpperCase(),
                    rest?.name ?? inv.subscription_id,
                    inv.amount,
                    inv.currency,
                    inv.status,
                    formatDate(inv.created_at),
                    formatDate(inv.due_at),
                  ]
                }),
              )}
            >
              Export CSV
            </button>
            <button
              className="ui button"
              type="button"
              onClick={() => exportPrintablePdf(
                'Billing & Revenue Invoices',
                `${data.invoices.length} invoice(s)`,
                ['Invoice Ref', 'Restaurant', 'Amount', 'Currency', 'Status', 'Issued', 'Due'],
                data.invoices.map((inv) => {
                  const sub = subscriptionById.get(inv.subscription_id)
                  const rest = sub ? data.restaurants.find((r) => r.id === sub.restaurant_id) : undefined
                  return [
                    inv.provider_reference ?? inv.id.slice(0, 8).toUpperCase(),
                    rest?.name ?? inv.subscription_id,
                    inv.amount,
                    inv.currency,
                    inv.status,
                    formatDate(inv.created_at),
                    formatDate(inv.due_at),
                  ]
                }),
              )}
            >
              Export PDF
            </button>
          </>
        )}
      />
      <section className="platform-metrics" aria-label="Billing metrics">
        <Metric label="MRR (UGX)" value={money(monthlyRevenue)} detail="Current billable subscription value" primary />
        <Metric label="Collected" value={money(collected)} detail="Paid tenant invoices" />
        <Metric label="Pending" value={money(pending)} detail="Outstanding invoice balance" />
      </section>
      <section className="platform-panel">
        <PanelHeading label="BILLING LEDGER" title="Tenant invoices" />
        <div className="platform-table-wrap">
          <table className="platform-table invoices-table">
            <thead><tr><th>Invoice</th><th>Restaurant</th><th>Amount</th><th>Status</th><th>Issued</th><th>Due</th></tr></thead>
            <tbody>
              {data.invoices.map((invoice) => {
                const subscription = subscriptionById.get(invoice.subscription_id)
                const restaurant = data.restaurants.find((item) => item.id === subscription?.restaurant_id)
                return (
                  <tr key={invoice.id}>
                    <td><span className="mono-text">{invoice.id.slice(0, 8).toUpperCase()}</span></td>
                    <td>{restaurant?.name ?? 'Unknown tenant'}</td>
                    <td className="tabular-numbers">{money(invoice.amount, invoice.currency)}</td>
                    <td><StatusBadge status={invoice.paid_at ? 'PAID' : invoice.status} /></td>
                    <td className="tabular-numbers">{formatDate(invoice.created_at)}</td>
                    <td className="tabular-numbers">{formatDate(invoice.due_at)}</td>
                  </tr>
                )
              })}
              {!data.invoices.length && <TableEmpty colSpan={6} title="No tenant invoices yet" detail="Invoices will appear here when subscription billing begins." />}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

function PlatformUsers() {
  const { user } = useAuth()
  const userId = user?.id
  const [users, setUsers] = useState<PlatformAdminDirectoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [canInvite, setCanInvite] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'PLATFORM_ADMIN' | 'SUPPORT_STAFF'>('PLATFORM_ADMIN')
  const [inviting, setInviting] = useState(false)

  const loadUsers = useCallback(async (id: string | undefined) => {
    if (!id) throw new Error('Sign in to view platform users.')
    const currentRole = await getCurrentPlatformRole(id)
    if (!currentRole) throw new Error('An active platform account is required to view this directory.')
    if (currentRole !== 'SUPER_ADMIN') throw new Error('Only Super Administrators can view the platform user directory.')
    return { currentRole, users: await getPlatformAdminDirectory() }
  }, [])

  useEffect(() => {
    let active = true
    void Promise.resolve()
      .then(() => loadUsers(userId))
      .then(({ currentRole, users: directory }) => {
        if (!active) return
        setCanInvite(currentRole === 'SUPER_ADMIN')
        setUsers(directory)
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Platform users could not be loaded.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [loadUsers, userId])

  const submitInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setInviting(true)
    setError(null)
    try {
      const invited = await invitePlatformAdmin({ email, fullName, role })
      setUsers((current) => [invited, ...current])
      setInviteOpen(false)
      setFullName('')
      setEmail('')
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'The invitation could not be sent.')
    } finally {
      setInviting(false)
    }
  }

  return (
    <>
      <PlatformHeader
        eyebrow="PLATFORM ACCESS"
        title="Platform users"
        description="Review platform administrators, support roles, and account activity."
        actions={canInvite && <button className="ui button primary" type="button" onClick={() => setInviteOpen(true)}>+ Invite admin</button>}
      />
      {error && <p className="platform-alert" role="alert">{error}</p>}
      {loading ? <TableSkeleton /> : (
        <div className="platform-table-wrap">
          <table className="platform-table users-table">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last Active</th></tr></thead>
            <tbody>
              {users.map((entry) => (
                <tr key={entry.user_id}>
                  <td><strong>{entry.full_name}</strong><small className="mono-text">{entry.user_id.slice(0, 12)}</small></td>
                  <td>{entry.email || 'Email unavailable'}</td>
                  <td><span className="role-badge">{statusLabel(entry.role)}</span></td>
                  <td><StatusBadge status={entry.is_active ? 'ACTIVE' : 'SUSPENDED'} /></td>
                  <td className="tabular-numbers">{formatDate(entry.last_active_at, true)}</td>
                </tr>
              ))}
              {!users.length && <TableEmpty colSpan={5} title="No platform users found" detail="Invite a platform administrator to add them to the directory." />}
            </tbody>
          </table>
        </div>
      )}
      {inviteOpen && canInvite && (
        <div className="platform-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && !inviting && setInviteOpen(false)}>
          <form className="platform-modal" onSubmit={(event) => void submitInvite(event)} aria-labelledby="invite-title">
            <button className="platform-modal-close" type="button" aria-label="Close invitation form" disabled={inviting} onClick={() => setInviteOpen(false)}>×</button>
            <p className="platform-eyebrow">PLATFORM ACCESS</p>
            <h2 id="invite-title">Invite an administrator</h2>
            <p className="modal-description">They’ll receive a secure email invitation to join the FairPrice platform.</p>
            <label className="platform-field">Full name<input value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" required maxLength={120} /></label>
            <label className="platform-field">Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label>
            <label className="platform-field">Role
              <select value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
                <option value="PLATFORM_ADMIN">Platform admin</option>
                <option value="SUPPORT_STAFF">Support staff</option>
              </select>
            </label>
            <AsyncButton primary type="submit" loading={inviting}>Send invitation</AsyncButton>
          </form>
        </div>
      )}
    </>
  )
}

function Support() {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'open' | 'pending' | 'resolved'>('all')

  return (
    <>
      <PlatformHeader eyebrow="TENANT CARE" title="Support" description="Review and triage restaurant support requests." />
      <div className="platform-toolbar">
        <label className="platform-search"><span className="sr-only">Search support tickets</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tickets" /></label>
        <div className="filter-tabs" role="group" aria-label="Filter support tickets">
          {(['all', 'open', 'pending', 'resolved'] as const).map((item) => (
            <button type="button" className={filter === item ? 'is-selected' : ''} aria-pressed={filter === item} key={item} onClick={() => setFilter(item)}>{item === 'all' ? 'All' : statusLabel(item)}</button>
          ))}
        </div>
      </div>
      <div className="platform-table-wrap">
        <table className="platform-table support-table">
          <thead><tr><th>Ticket ID</th><th>Restaurant</th><th>Subject</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead>
          <tbody><TableEmpty colSpan={6} title={search || filter !== 'all' ? 'No matching support tickets' : 'No support tickets yet'} detail="New tenant requests will appear here when submitted." /></tbody>
        </table>
      </div>
    </>
  )
}

function SystemHealth({ data }: { data: PlatformConsoleData }) {
  const enabledPos = data.posConnections.filter((conn) => conn.enabled)
  const connectedPos = enabledPos.filter((conn) => conn.status === 'CONNECTED')
  const erroredPos = enabledPos.filter((conn) => conn.status === 'ERROR')
  const confirmedPayments = data.payments.filter((payment) => payment.status === 'CONFIRMED')

  const posStatus = enabledPos.length === 0
    ? { status: 'Standalone', healthy: true, detail: 'No tenants have enabled an external POS connector; running standalone.' }
    : erroredPos.length > 0
      ? { status: `${erroredPos.length} error(s)`, healthy: false, detail: `${connectedPos.length}/${enabledPos.length} enabled POS connectors healthy. Check tenant settings.` }
      : { status: `${connectedPos.length}/${enabledPos.length} connected`, healthy: connectedPos.length > 0, detail: `${enabledPos.length} tenant POS connector(s) enabled.` }

  const services = [
    { name: 'API Gateway', status: 'Operational', healthy: true, detail: 'Platform services are responding.' },
    { name: 'Database', status: 'Operational', healthy: true, detail: `${data.restaurants.length} restaurant tenant(s) loaded from Postgres.` },
    { name: 'POS Sync', ...posStatus },
    { name: 'Payment Webhooks', status: data.payments.length ? 'Active' : 'Deployed', healthy: true, detail: `${confirmedPayments.length} confirmed of ${data.payments.length} recent payment(s).` },
  ]

  return (
    <>
      <PlatformHeader eyebrow="PLATFORM OPERATIONS" title="System health" description="Current service connectivity and recent platform activity." />
      <section className="service-grid" aria-label="Service status">
        {services.map((service) => (
          <article className="service-card" key={service.name}>
            <div className="service-card-heading"><h2>{service.name}</h2><span className={`service-dot${service.healthy ? ' is-healthy' : ''}`} aria-hidden="true" /></div>
            <StatusBadge status={service.healthy ? 'OPERATIONAL' : 'PENDING'} label={service.status} />
            <p>{service.detail}</p>
          </article>
        ))}
      </section>
      <Segment className="platform-panel system-events">
        <PanelHeading label="AUDIT ACTIVITY" title="Recent system events" to="/platform/audit" />
        {data.auditLogs.length ? (
          <ol className="event-list">
            {data.auditLogs.slice(0, 8).map((entry) => (
              <li key={entry.id}>
                <span className="event-marker" aria-hidden="true" />
                <div><strong>{statusLabel(entry.action)}</strong><small>{statusLabel(entry.entity_type)} · {entry.actor_user_id ? `Actor ${entry.actor_user_id.slice(0, 8)}` : 'System'}</small></div>
                <time dateTime={entry.created_at}>{formatDate(entry.created_at, true)}</time>
              </li>
            ))}
          </ol>
        ) : <EmptyState title="No recent system events" detail="Administrative activity will appear here as it occurs." />}
      </Segment>
    </>
  )
}

function Audit({ data }: { data: PlatformConsoleData }) {
  return (
    <>
      <PlatformHeader
        eyebrow="SECURITY & GOVERNANCE"
        title="Audit log"
        description="Review administrative and tenant decision events."
        actions={(
          <>
            <button
              className="ui button"
              type="button"
              onClick={() => downloadCsv(
                'fairprice-audit-logs.csv',
                ['Action', 'Entity', 'Actor', 'Time', 'Metadata'],
                data.auditLogs.map((entry) => [
                  entry.action,
                  entry.entity_type,
                  entry.actor_user_id ?? 'System',
                  formatDate(entry.created_at, true),
                  JSON.stringify(entry.metadata),
                ]),
              )}
            >
              Export CSV
            </button>
            <button
              className="ui button"
              type="button"
              onClick={() => exportPrintablePdf(
                'Platform Audit Log',
                `${data.auditLogs.length} audit event(s)`,
                ['Action', 'Entity', 'Actor', 'Time', 'Metadata'],
                data.auditLogs.map((entry) => [
                  entry.action,
                  entry.entity_type,
                  entry.actor_user_id ?? 'System',
                  formatDate(entry.created_at, true),
                  JSON.stringify(entry.metadata),
                ]),
              )}
            >
              Export PDF
            </button>
          </>
        )}
      />
      <div className="platform-table-wrap">
        <table className="platform-table audit-table">
          <thead><tr><th>Action</th><th>Entity</th><th>Actor</th><th>Time</th><th>Metadata</th></tr></thead>
          <tbody>
            {data.auditLogs.map((entry) => (
              <tr key={entry.id}>
                <td><strong>{statusLabel(entry.action)}</strong></td>
                <td>{statusLabel(entry.entity_type)}</td>
                <td>{entry.actor_user_id ?? 'System'}</td>
                <td className="tabular-numbers">{formatDate(entry.created_at, true)}</td>
                <td><span className="metadata-cell">{JSON.stringify(entry.metadata)}</span></td>
              </tr>
            ))}
            {!data.auditLogs.length && <TableEmpty colSpan={5} title="No audit events yet" detail="Administrative activity will appear here." />}
          </tbody>
        </table>
      </div>
    </>
  )
}

function Metric({ label, value, detail, primary = false }: { label: string; value: number | string; detail: string; primary?: boolean }) {
  return (
    <Segment className={`platform-metric${primary ? ' is-primary' : ''}`}>
      <span className="metric-label">{label}</span>
      <strong className="metric-value tabular-numbers">{value}</strong>
      <small>{detail}</small>
    </Segment>
  )
}

function SearchAndFilter({
  search,
  onSearch,
  filter,
  onFilter,
  label,
}: {
  search: string
  onSearch: (value: string) => void
  filter: FilterStatus
  onFilter: (value: FilterStatus) => void
  label: string
}) {
  return (
    <div className="platform-toolbar">
      <label className="platform-search"><span className="sr-only">{label}</span><input type="search" value={search} onChange={(event) => onSearch(event.target.value)} placeholder={label} /></label>
      <div className="filter-tabs" role="group" aria-label="Filter status">
        {(['all', 'pending', 'approved'] as const).map((item) => (
          <button type="button" className={filter === item ? 'is-selected' : ''} aria-pressed={filter === item} key={item} onClick={() => onFilter(item)}>{statusLabel(item)}</button>
        ))}
      </div>
    </div>
  )
}

function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <span className={`status-badge status-badge--${statusTone(status)}`}>{label ?? statusLabel(status)}</span>
}

function TableEmpty({ colSpan, title, detail }: { colSpan: number; title: string; detail: string }) {
  return <tr className="table-empty-row"><td colSpan={colSpan}><strong>{title}</strong><span>{detail}</span></td></tr>
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="platform-empty-state"><strong>{title}</strong><p>{detail}</p></div>
}

function PanelHeading({ label, title, to }: { label: string; title: string; to?: string }) {
  return (
    <div className="platform-heading">
      <div><span>{label}</span><h2>{title}</h2></div>
      {to && <Link to={to}>View all <span aria-hidden="true">→</span></Link>}
    </div>
  )
}

function AsyncButton({
  loading,
  children,
  className = '',
  primary = false,
  basic = false,
  negative = false,
  ...props
}: {
  loading: boolean
  children: ReactNode
  className?: string
  primary?: boolean
  basic?: boolean
  negative?: boolean
  disabled?: boolean
  type?: 'button' | 'submit'
  onClick?: () => void
}) {
  return (
    <button
      {...props}
      className={`ui button async-button${primary ? ' primary' : ''}${basic ? ' basic' : ''}${negative ? ' negative' : ''} ${className}`.trim()}
      disabled={loading || props.disabled}
      aria-busy={loading}
    >
      {loading && <span className="button-spinner" aria-hidden="true" />}
      {children}
    </button>
  )
}

function PlatformLoadingState() {
  return (
    <div className="platform-page platform-loading-state" aria-busy="true" aria-label="Loading Platform Admin">
      <span className="skeleton skeleton--eyebrow" />
      <span className="skeleton skeleton--title" />
      <section className="platform-metrics">
        {Array.from({ length: 4 }, (_, index) => <MetricSkeleton key={index} />)}
      </section>
      <TableSkeleton />
    </div>
  )
}

function MetricSkeleton() {
  return <Segment className="platform-metric"><Skeleton className="skeleton--label" /><Skeleton className="skeleton--metric-value" /><Skeleton className="skeleton--detail" /></Segment>
}

function TableSkeleton() {
  return (
    <div className="platform-skeleton-table" aria-hidden="true">
      <div className="skeleton-table-head"><Skeleton className="skeleton--table-heading" /><Skeleton className="skeleton--table-heading" /><Skeleton className="skeleton--table-heading" /></div>
      {Array.from({ length: 5 }, (_, index) => <div className="skeleton-table-row" key={index}><Skeleton className="skeleton--table-cell" /><Skeleton className="skeleton--table-cell" /><Skeleton className="skeleton--table-cell" /></div>)}
    </div>
  )
}
