import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Box, Button, Card, Divider, Stack, Typography } from '@mui/material'
import { ArrowUpRight, CheckCheck, Clock3, CreditCard, ListChecks, RefreshCw } from 'lucide-react'
import AppShell from '../components/AppShell'
import { getManagerDashboard, subscribeToRestaurantOperations, type OwnerDashboardData } from '../lib/data-services'
import { useWorkspaceRead } from '../internal/hooks/useWorkspaceRead'
import { ReadStatus } from '../internal/components/ReadStatus'
import { ActionButton } from '../internal/components/ActionButton'
import { Metric, PageHeader, StatusChip } from '../internal/components/WorkspaceKit'
import { EmptyState, WorkspaceLoadingState } from './StatePage'
import './ManagerOverview.css'

const activeStatuses = new Set(['RECEIVED', 'ACCEPTED', 'PREPARING', 'READY'])
const stages = ['RECEIVED', 'ACCEPTED', 'PREPARING', 'READY'] as const
const labels = { RECEIVED: 'Received', ACCEPTED: 'Accepted', PREPARING: 'Preparing', READY: 'Ready' }
const next = { RECEIVED: 'Review order', ACCEPTED: 'Start preparing', PREPARING: 'Mark ready', READY: 'Complete handoff' }
type Ticket = OwnerDashboardData['orders'][number]
const money = (value: number, currency: string) => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
function elapsed(iso: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  if (!Number.isFinite(minutes)) return 'Time unavailable'
  return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm ago' : minutes + 'm ago'
}

export default function ManagerOverview() {
  const state = useWorkspaceRead(getManagerDashboard)
  const { data, loading, sync } = state
  const restaurantId = data?.restaurant.id
  useEffect(() => {
    if (!restaurantId) return
    return subscribeToRestaurantOperations(restaurantId, () => { void sync() })
  }, [restaurantId, sync])
  if (loading) return <AppShell role="manager"><WorkspaceLoadingState message="Loading operations." /></AppShell>
  if (!data) return <AppShell role="manager"><section className="manager-error"><h1>Operations unavailable</h1><ReadStatus state={state} /></section></AppShell>
  return <AppShell role="manager" workspaceName={data.restaurant.name} workspaceLocation={data.restaurant.address ?? 'Restaurant workspace'}>
    <ReadStatus state={state} />
    <ManagerContent data={data} refreshing={state.refreshing} onRefresh={() => void state.refresh()} />
  </AppShell>
}

function ManagerContent({ data, refreshing, onRefresh }: { data: OwnerDashboardData; refreshing: boolean; onRefresh: () => void }) {
  const { restaurant, orders, activeTables, activeSeats, pendingPayments } = data
  // Preserve the original UTC-day boundary, 50-order snapshot and aggregate definitions.
  const today = new Date().toISOString().slice(0, 10)
  const todayOrders = orders.filter((order) => order.created_at.slice(0, 10) === today)
  const incoming = todayOrders.filter((order) => order.status === 'RECEIVED')
  const active = todayOrders.filter((order) => activeStatuses.has(order.status))
  const inProgress = active.filter((order) => order.status !== 'RECEIVED')
  const ready = todayOrders.filter((order) => order.status === 'READY')
  const completed = todayOrders.filter((order) => ['SERVED', 'COLLECTED'].includes(order.status))
  const shiftSales = completed.reduce((sum, order) => sum + order.total, 0)
  return <Stack className="manager-page ui007-overview" gap={2.5} sx={{ minWidth: 0 }}>
    <PageHeader title="Operations overview" subtitle="Today (UTC) within the latest 50 loaded orders. Open queues for item and payment details." actions={<ActionButton variant="outlined" loading={refreshing} onClick={onRefresh} startIcon={<RefreshCw size={16} />}>Refresh</ActionButton>} />
    {restaurant.status !== 'ACTIVE' && <Alert severity="warning" action={<Button component={Link} to="/not-live" size="small">View status</Button>}>Restaurant is {restaurant.status.toLowerCase()}. Some operational actions may be unavailable.</Alert>}
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', lg: 'repeat(4,minmax(0,1fr))' }, gap: 1.5 }}>
      <Metric label="Incoming orders" value={incoming.length} icon={<Clock3 size={20} />} />
      <Metric label="Active orders (incl. incoming)" value={active.length} icon={<ListChecks size={20} />} />
      <Metric label="Completed today" value={completed.length} icon={<CheckCheck size={20} />} />
      <Metric label="Pending payments" value={pendingPayments} icon={<CreditCard size={20} />} />
    </Box>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', lg: 'repeat(2,minmax(0,1fr))' }, gap: 2 }}>
      <Queue title="Incoming orders" orders={incoming} path="/manager/orders/incoming" currency={restaurant.currency} empty="Queue is clear" />
      <Queue title="In-progress orders" orders={inProgress} path="/manager/orders/active" currency={restaurant.currency} empty="No active tickets after acceptance" />
    </Box>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', lg: 'repeat(2,minmax(0,1fr))' }, gap: 2 }}>
      <Card sx={{ p: 2.5 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1} mb={2}>
          <Typography component="h2" variant="h6">Service flow</Typography>
          <Button component={Link} to="/manager/kitchen" endIcon={<ArrowUpRight size={15} />}>Kitchen</Button>
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 1 }}>
          {stages.map((status) => <Box key={status} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1 }}><Typography color="text.secondary" variant="body2">{labels[status]}</Typography><Typography fontWeight={700} variant="h5">{todayOrders.filter((order) => order.status === status).length}</Typography></Box>)}
        </Box>
        <Stack direction="row" flexWrap="wrap" gap={1} mt={2}><Button component={Link} to="/manager/ready" variant="outlined">Ready to serve ({ready.length})</Button><Button component={Link} to="/manager/tables" variant="outlined">Table monitor</Button></Stack>
      </Card>
      <Card sx={{ p: 2.5 }}>
        <Typography component="h2" variant="h6" mb={2}>Today at a glance</Typography>
        <Stack gap={1.5} divider={<Divider />}>
          <Summary label="Orders in today's snapshot" value={todayOrders.length} />
          <Summary label="Completed order value (not payment receipts)" value={money(shiftSales, restaurant.currency)} />
          <Summary label="Configured active tables / seats" value={activeTables + ' / ' + activeSeats} />
        </Stack>
        <Stack direction="row" gap={1} flexWrap="wrap" mt={2}><Button component={Link} to="/manager/orders/history" variant="outlined">Order history</Button><Button component={Link} to="/manager/customers">Customer lookup</Button><Button component={Link} to="/manager/reports">Reports</Button></Stack>
      </Card>
    </Box>
  </Stack>
}
function Summary({ label, value }: { label: string; value: string | number }) {
  return <Stack direction="row" justifyContent="space-between" gap={2}><Typography variant="body2" color="text.secondary">{label}</Typography><Typography fontWeight={700} textAlign="right" sx={{ overflowWrap: 'anywhere' }}>{value}</Typography></Stack>
}
function Queue({ title, orders, path, currency, empty }: { title: string; orders: Ticket[]; path: string; currency: string; empty: string }) {
  return <Card component="section" aria-label={title} sx={{ p: 2.5, minWidth: 0 }}>
    <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={1.5}>
      <Typography component="h2" variant="h6">{title} ({orders.length})</Typography>
      <Button component={Link} to={path} endIcon={<ArrowUpRight size={15} />}>View queue</Button>
    </Stack>
    {orders.length === 0 ? <EmptyState title={empty} message="New tickets will appear as the workspace updates." /> : <Stack divider={<Divider />} gap={0.5}>
      {orders.slice(0, 5).map((order) => {
        const status = order.status as keyof typeof labels
        return <Stack key={order.id} data-order-id={order.id} gap={0.75} py={1.25}>
          <Stack direction="row" alignItems="center" flexWrap="wrap" justifyContent="space-between" gap={1}>
            <Typography component={Link} to={'/manager/orders/' + order.id} fontWeight={700} color="primary.main">{order.order_reference}</Typography>
            <StatusChip label={labels[status]} color={status === 'READY' ? 'success' : status === 'RECEIVED' ? 'warning' : 'info'} />
          </Stack>
          <Stack direction="row" justifyContent="space-between" flexWrap="wrap" gap={0.75}>
            <Typography variant="body2" color="text.secondary">{order.order_type === 'DINE_IN' ? 'Dine-in' : 'Remote'} - {elapsed(order.created_at)}</Typography>
            <Typography fontWeight={700}>{money(order.total, currency)}</Typography>
          </Stack>
          <Button component={Link} to={'/manager/orders/' + order.id} size="small" sx={{ alignSelf: 'flex-start' }}>{next[status]} - open details</Button>
        </Stack>
      })}
      {orders.length > 5 && <Typography variant="caption" color="text.secondary">Showing 5 of {orders.length} tickets</Typography>}
    </Stack>}
  </Card>
}
