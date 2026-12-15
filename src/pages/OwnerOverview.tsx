import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Box, Button, Card, Chip, Stack, Typography } from '@mui/material'
import { ArrowUpRight, CalendarDays, CreditCard, MapPin, ReceiptText, Table2, Utensils, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import AppShell from '../components/AppShell'
import { getOwnerDashboard, type OwnerDashboardData } from '../lib/data-services'
import { useWorkspaceRead } from '../internal/hooks/useWorkspaceRead'
import { ReadStatus } from '../internal/components/ReadStatus'
import { AnalyticsEmpty, AnalyticsPanel, AnalyticsTable, CategoryBars, formatMoney, PaymentDonut, RevenueLine } from '../internal/components/OwnerAnalyticsCharts'
import { businessDay, dateRangeValid, recentRange, reportingZone, summarizeItems, summarizeOrders, summarizePayments, type DayRange } from '../internal/data/ownerAnalytics'
import { readOwnerAnalyticsDetails, type OwnerAnalyticsDetails } from '../internal/data/ownerAnalyticsDetails'
import { WorkspaceLoadingState } from './StatePage'
import './OwnerOverview.css'

function readable(status: string) { return status.replaceAll('_', ' ').toLowerCase().replace(/^\w/, char => char.toUpperCase()) }

export default function OwnerOverview() {
  const state = useWorkspaceRead(getOwnerDashboard)
  const { data, loading } = state
  if (loading) return <AppShell><WorkspaceLoadingState message="Loading restaurant overview." /></AppShell>
  if (!data) return <AppShell><section className="owner-error"><h1>Overview unavailable</h1><ReadStatus state={state} /></section></AppShell>
  return <AppShell workspaceName={data.restaurant.name} workspaceLocation={data.restaurant.address ?? 'Restaurant workspace'}>
    <ReadStatus state={state} />
    <OwnerOverviewContent key={data.restaurant.id} data={data} />
  </AppShell>
}

function OwnerMetric({ title, value, note, icon: Icon, warning = false }: { title: string; value: string; note: string; icon: LucideIcon; warning?: boolean }) {
  return <Card className="owner-ui005-metric" sx={{ p: { xs: 1.75, md: 2.25 }, minWidth: 0, borderColor: warning ? 'warning.main' : 'divider' }}>
    <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
      <Typography component="h2" variant="body2" fontWeight={700} color="text.secondary">{title}</Typography>
      <Box aria-hidden sx={{ color: warning ? 'warning.main' : 'primary.main', flexShrink: 0, display: 'grid', placeItems: 'center', width: 34, height: 34, bgcolor: 'background.default', borderRadius: 1.5 }}><Icon size={18} /></Box>
    </Stack>
    <Typography className="owner-metric-value" component="p" sx={{ color: warning ? 'warning.main' : 'text.primary', fontWeight: 750, mt: 1.25, fontSize: 'clamp(19px, 3.3vw, 29px)', lineHeight: 1.15, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mt: .8, lineHeight: 1.45, fontSize: 12 }}>{note}</Typography>
  </Card>
}

function PeriodFilter({ today, zone, range, onChange }: { today: string; zone: string; range: DayRange; onChange: (r: DayRange) => void }) {
  const [draft, setDraft] = useState(range)
  const valid = dateRangeValid(draft, today)
  function preset(days: number) { const next = recentRange(today, days); setDraft(next); onChange(next) }
  return <Card component="section" className="owner-period" aria-label="Analytics date range" sx={{ p: { xs: 1.75, md: 2 }, minWidth: 0, borderRadius: 2 }}>
    <div className="owner-period-title"><CalendarDays size={20} aria-hidden="true" /><div><strong>Business date range</strong><small>{zone}</small></div></div>
    <div className="owner-period-presets">{[1, 7, 30].map(days => { const r = recentRange(today, days); return <Button key={days} size="small" variant={range.start === r.start && range.end === r.end ? 'contained' : 'outlined'} aria-pressed={range.start === r.start && range.end === r.end} onClick={() => preset(days)}>{days === 1 ? 'Today' : 'Last ' + days + ' days'}</Button> })}</div>
    <form className="owner-period-inputs" onSubmit={event => { event.preventDefault(); if (valid) onChange(draft) }}>
      <label>From<input type="date" aria-label="Start date" value={draft.start} max={today} onChange={e => setDraft(d => ({ ...d, start: e.target.value }))} required /></label>
      <label>To<input type="date" aria-label="End date" value={draft.end} max={today} onChange={e => setDraft(d => ({ ...d, end: e.target.value }))} required /></label>
      <Button type="submit" variant="outlined" disabled={!valid}>Apply</Button>
    </form>
    {!valid && <Typography variant="body2" color="error.main" role="alert">Choose an ordered date range of at most 90 days ending today or earlier.</Typography>}
  </Card>
}

function OwnerOverviewContent({ data }: { data: OwnerDashboardData }) {
  const { restaurant, orders, menuItems, pendingPayments, activeTables, activeSeats, planName, subscription } = data
  const zone = reportingZone(restaurant.timezone)
  const today = businessDay(new Date(), zone)!
  const [range, setRange] = useState(() => recentRange(today, 7))
  const [detailSnapshot, setDetailSnapshot] = useState<{ source: OwnerDashboardData; details: OwnerAnalyticsDetails | null } | null>(null)
  const [retry, setRetry] = useState(0)
  const summary = useMemo(() => summarizeOrders(orders, range, zone), [orders, range, zone])
  useEffect(() => {
    const controller = new AbortController()
    const ids = orders.map(order => order.id)
    void readOwnerAnalyticsDetails(restaurant.id, ids, controller.signal).then(details => {
      if (!controller.signal.aborted) setDetailSnapshot({ source: data, details })
    }).catch(() => { if (!controller.signal.aborted) setDetailSnapshot({ source: data, details: null }) })
    return () => controller.abort()
  }, [data, orders, restaurant.id, retry])
  const details = detailSnapshot?.source === data ? detailSnapshot.details : undefined
  const itemsReady = details?.items.available && details.categories.available
  const paymentReady = details?.payments.available
  const items = itemsReady && details ? summarizeItems(summary.selected, details.items.rows, menuItems, details.categories.rows) : null
  const paymentMix = paymentReady && details ? summarizePayments(summary.selected, details.payments.rows) : null
  const currency = restaurant.currency
  const published = menuItems.filter(item => item.is_published).length
  const available = menuItems.filter(item => item.is_available).length
  const activeStates = [['RECEIVED', 'New'], ['ACCEPTED', 'Accepted'], ['PREPARING', 'Preparing'], ['READY', 'Ready']]
  const selectedRecent = [...summary.selected].sort((a,b) => b.created_at.localeCompare(a.created_at)).slice(0, 5)
  const snapshotLabel = orders.length === 1 ? '1 loaded order' : orders.length + ' loaded orders'

  return <div className="owner-page ui005-owner">
    <div className="owner-ui005-heading">
      <div><Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{ mb: .75 }}><Chip size="small" label={readable(restaurant.status)} color={restaurant.status === 'ACTIVE' ? 'success' : 'default'} variant="outlined" /><Typography variant="body2" color="text.secondary">{planName ? planName + ' plan' : 'Subscription not configured'}</Typography></Stack><Typography component="h1" variant="h1">Restaurant overview</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: .75 }}>Sales and service performance for {restaurant.name}.</Typography></div>
      <Stack direction="row" flexWrap="wrap" gap={1}><Button component={Link} to="/owner/reports" variant="outlined" endIcon={<ArrowUpRight size={15} />}>Reports</Button><Button component={Link} to="/owner/menu" variant="contained" startIcon={<Utensils size={16} />}>Add menu item</Button></Stack>
    </div>
    <div className="owner-scope" role="note"><strong>Sample overview · {snapshotLabel}</strong><span>Source limited to the latest 50 orders. Date filters apply only to loaded records; earlier orders may be missing. Values are not complete restaurant totals.</span></div>
    <PeriodFilter today={today} zone={zone} range={range} onChange={setRange} />
    <section className="owner-analytics-metrics" aria-label="Key performance indicators">
      <OwnerMetric title="Gross order value" value={summary.selected.length === 0 ? 'No records' : summary.missing ? 'Unavailable' : formatMoney(summary.gross, currency)} icon={Wallet} note="Selected sample · excludes cancelled and rejected; not collected revenue." />
      <OwnerMetric title="Orders in range" value={String(summary.selected.length)} icon={ReceiptText} note={summary.completed + ' completed · ' + summary.active + ' active · ' + summary.cancelled + ' cancelled/rejected'} />
      <OwnerMetric title="Pending payment records" value={String(pendingPayments)} icon={CreditCard} warning={pendingPayments > 0} note="Current returned records · not an amount or date-filtered." />
      <OwnerMetric title="Active tables" value={String(activeTables)} icon={Table2} note={activeSeats + ' active seats · not occupied tables.'} />
    </section>
    <div className="owner-analytics-grid">
      <AnalyticsPanel title="Order value by business day" description={'Gross order value in ' + currency + ' for the selected sample. Empty days indicate missing sample records, not zero sales.'} wide>
        <RevenueLine days={summary.days} range={range} currency={currency} />
      </AnalyticsPanel>
      <AnalyticsPanel title="Menu category line value" description="Current category mapping for qualifying sampled order items; not revenue net of discounts or refunds.">
        {details === undefined ? <AnalyticsEmpty>Loading category details…</AnalyticsEmpty> : !items ? <AnalyticsEmpty>Complete category and order-item records are unavailable.</AnalyticsEmpty> : items.invalid ? <AnalyticsEmpty>Some menu line values are incomplete; a category total cannot be verified.</AnalyticsEmpty> : <CategoryBars rows={items.categories} currency={currency} />}
      </AnalyticsPanel>
      <AnalyticsPanel title="Orders by payment method" description="Confirmed payment records only; split methods count once per order, and refund flags remain separate. Not proof that an order is fully paid.">
        {details === undefined ? <AnalyticsEmpty>Loading payment details…</AnalyticsEmpty> : !paymentMix ? <AnalyticsEmpty>Complete payment records are unavailable.</AnalyticsEmpty> : <PaymentDonut rows={paymentMix} />}
      </AnalyticsPanel>
      <AnalyticsPanel title="Best-selling menu items" description="Item quantities from served or collected orders in the selected sample.">
        {details === undefined ? <AnalyticsEmpty>Loading menu item details…</AnalyticsEmpty> : !items || items.invalid ? <AnalyticsEmpty>Complete item quantities are unavailable.</AnalyticsEmpty> : items.bestSellers.length === 0 ? <AnalyticsEmpty>No completed item records in this sample.</AnalyticsEmpty> : <><ol className="owner-best-list">{items.bestSellers.slice(0, 5).map((item, i) => <li key={i}><span>{item.label}</span><strong>{item.value} sold</strong></li>)}</ol><AnalyticsTable label="Completed menu item quantities" columns={['Item', 'Quantity']} rows={items.bestSellers.map(item => [item.label, item.value])} /></>}
      </AnalyticsPanel>
      <AnalyticsPanel title="Table activity" description="Configured active tables are separate from actual occupancy.">
        <div className="owner-table-stats"><div><strong>{activeTables}</strong><span>Active tables</span></div><div><strong>{summary.linkedTables}</strong><span>Tables linked to active dine-in orders in this sample</span></div></div>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>Live occupancy is unavailable; an order reference does not prove a table is occupied.</Typography>
        <Button component={Link} to="/owner/tables" sx={{ mt: 1 }} endIcon={<ArrowUpRight size={15} />}>Tables & seats</Button>
      </AnalyticsPanel>
      <AnalyticsPanel title="Customer distribution by region" description="Only approved region-level aggregates and geographic boundaries can support this chart." wide>
        <AnalyticsEmpty><Stack alignItems="center" gap={1}><MapPin size={25} aria-hidden="true" /><span>Regional analytics unavailable. No approved regional aggregate or boundary dataset is connected.</span></Stack></AnalyticsEmpty>
      </AnalyticsPanel>
    </div>
    {details !== undefined && (!itemsReady || !paymentReady) && <Button variant="outlined" onClick={() => { setDetailSnapshot(null); setRetry(n => n + 1) }}>Retry analytics details</Button>}
    <div className="owner-analytics-grid owner-service-grid">
      <AnalyticsPanel title="Service pipeline" description="Order statuses in the selected sample.">
        <div className="owner-service-pipeline">{activeStates.map(([status, label]) => <div key={status}><strong>{summary.selected.filter(o => o.status === status).length}</strong><span>{label}</span></div>)}</div>
        <Typography component="h3" fontWeight={700} sx={{ mt: 2, mb: 1 }}>Recent orders in range</Typography>
        {selectedRecent.length === 0 ? <AnalyticsEmpty>No loaded orders in this range.</AnalyticsEmpty> : <ul className="owner-recent-orders">{selectedRecent.map(order => <li key={order.id}><Link to={'/owner/orders/' + order.id}><span><strong>{order.order_reference}</strong><small>{order.order_type === 'DINE_IN' ? 'Dine-in' : 'Remote'} · {businessDay(order.created_at, zone)}</small></span><strong>{Number.isFinite(order.total) ? formatMoney(order.total, currency) : 'Unavailable'}</strong><Chip size="small" variant="outlined" label={readable(order.status)} /></Link></li>)}</ul>}
        <Button component={Link} to="/owner/orders" sx={{ mt: 1 }} endIcon={<ArrowUpRight size={15} />}>Open orders</Button>
      </AnalyticsPanel>
      <AnalyticsPanel title="Restaurant readiness" description="Catalogue and setup records from the current workspace.">
        <div className="owner-readiness"><div><span>Published menu items</span><strong>{published}</strong></div><div><span>Available menu items</span><strong>{available}</strong></div><div><span>Active seats</span><strong>{activeSeats}</strong></div><div><span>Subscription</span><strong>{subscription ? planName ?? 'Configured' : 'Not configured'}</strong></div></div>
        <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 2 }}><Button component={Link} to="/owner/menu" variant="outlined">Review menu</Button><Button component={Link} to="/owner/settings" variant="outlined">Manage setup</Button></Stack>
      </AnalyticsPanel>
    </div>
  </div>
}

