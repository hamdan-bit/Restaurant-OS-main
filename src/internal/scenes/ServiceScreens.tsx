import { useEffect, useState } from 'react'
import { Alert, Box, Button, Card, Chip, Divider, Stack, Typography } from '@mui/material'
import { ArrowUpRight, Clock3, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ManagerWorkspaceData, Order, OrderItem, OrderStatus } from '../../lib/data-services'
import { ActionButton } from '../components/ActionButton'
import { ChoiceFilter, MoneyCell, PageHeader, SearchFilter, StatusChip } from '../components/WorkspaceKit'
import './ServiceScreens.css'

type Stage = 'ACCEPTED' | 'PREPARING' | 'READY'
const stages: Stage[] = ['ACCEPTED', 'PREPARING', 'READY']
const stageLabel: Record<Stage, string> = { ACCEPTED: 'Accepted', PREPARING: 'Preparing', READY: 'Ready' }
const stageColor = { ACCEPTED: 'info', PREPARING: 'warning', READY: 'success' } as const
const currentOrders = new Set<OrderStatus>(['RECEIVED', 'ACCEPTED', 'PREPARING', 'READY'])
const orderLabel = (status: string) => status.charAt(0) + status.slice(1).toLowerCase()

// Exactly the existing kitchen / handoff transitions. No item-level mutation.
function serviceAction(order: Order): { label: string; next: OrderStatus } | null {
  switch (order.status) {
    case 'ACCEPTED': return { label: 'Start preparing', next: 'PREPARING' }
    case 'PREPARING': return { label: 'Mark ready', next: 'READY' }
    case 'READY': return order.order_type === 'DINE_IN'
      ? { label: 'Mark served', next: 'SERVED' }
      : { label: 'Mark collected', next: 'COLLECTED' }
    default: return null
  }
}

function useOrderClock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 15000)
    return () => window.clearInterval(interval)
  }, [])
  return now
}

function age(iso: string, now: number) {
  const placed = new Date(iso).getTime()
  if (!Number.isFinite(placed)) return 'Time unavailable'
  const minutes = Math.max(0, Math.floor((now - placed) / 60000))
  return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + String(minutes % 60).padStart(2, '0') + 'm' : minutes + 'm'
}

function modifierLabels(value: OrderItem['selected_modifiers']): string[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((modifier) => {
    if (!modifier || typeof modifier !== 'object' || Array.isArray(modifier)) return []
    const group = typeof modifier.groupName === 'string' ? modifier.groupName.trim() : ''
    const option = typeof modifier.optionName === 'string' ? modifier.optionName.trim() : ''
    return group && option ? [group + ': ' + option] : option || group ? [option || group] : []
  })
}

type Common = { refreshing: boolean; onRefresh: () => void; stale: boolean }
type ServiceProps = Common & {
  orders: Order[]
  itemsByOrderId: Map<string, OrderItem[]>
  currency: string
  locationFor: (order: Order) => string
  paid: ReadonlySet<string>
  busyOrderIds: ReadonlySet<string>
  onStatusChange: (order: Order, next: OrderStatus) => Promise<void>
}

function ServiceHeader({ title, subtitle, refreshing, onRefresh }: Common & { title: string; subtitle: string }) {
  return <PageHeader title={title} subtitle={subtitle} actions={
    <ActionButton variant="outlined" loading={refreshing} onClick={onRefresh} startIcon={<RefreshCw size={18} />}>Refresh</ActionButton>
  } />
}

function ServiceTicket({ order, items, location, currency, now, isPaid, busy, blocked, onStatusChange, onPayment }: {
  order: Order; items: OrderItem[]; location: string; currency: string; now: number; isPaid: boolean; busy: boolean; blocked: boolean
  onStatusChange: ServiceProps['onStatusChange']; onPayment?: (order: Order) => void
}) {
  const action = serviceAction(order)
  if (!action) return null
  const status = order.status as Stage
  return <Card component="article" aria-label={'Ticket ' + order.order_reference} data-ticket-id={order.id} aria-busy={busy}
    sx={{ minWidth: 0, p: { xs: 1.75, sm: 2 }, overflowWrap: 'anywhere', borderTop: 4, borderTopColor: stageColor[status] + '.main', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" flexWrap="wrap" gap={1}>
      <Box sx={{ minWidth: 0 }}>
        <Typography component={Link} to={'/manager/orders/' + order.id} fontWeight={800} color="primary.main"
          sx={{ fontSize: 'clamp(1.2rem, 2.1vw, 1.6rem)', lineHeight: 1.25, overflowWrap: 'anywhere' }}>{order.order_reference}</Typography>
        <Typography fontWeight={600} variant="body2" color="text.primary" mt={0.5}>{location}</Typography>
      </Box>
      <StatusChip label={stageLabel[status]} color={stageColor[status]} />
    </Stack>
    <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
      <Stack direction="row" alignItems="center" gap={0.7} sx={{ color: 'text.secondary', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
        <Clock3 size={17} aria-hidden="true" /><span aria-label="Order age">Age {age(order.created_at, now)}</span>
      </Stack>
      <Chip size="small" variant="outlined" label={isPaid ? 'Paid' : 'Unconfirmed payment'} color={isPaid ? 'success' : 'default'} />
    </Stack>
    <Divider />
    {items.length === 0 ? <Typography color="text.secondary" variant="body2">Item details unavailable.</Typography> :
      <Stack component="ul" gap={1.5} sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {items.map((item) => <Box component="li" key={item.id}>
          <Stack direction="row" alignItems="flex-start" gap={1.25}>
            <Box sx={{ bgcolor: 'action.selected', borderRadius: 1, textAlign: 'center', fontWeight: 800, fontSize: 18, px: 1.1, py: 0.5, minWidth: 40, flexShrink: 0 }}>{item.quantity}x</Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography fontWeight={750} sx={{ fontSize: '1rem', lineHeight: 1.4 }}>{item.item_name}</Typography>
              {modifierLabels(item.selected_modifiers).map((modifier, index) => <Typography key={index} variant="body2" color="text.secondary" sx={{ mt: 0.3 }}>{modifier}</Typography>)}
              {item.notes && <Typography variant="body2" sx={{ mt: 0.65, fontWeight: 650, color: 'warning.main', whiteSpace: 'pre-wrap' }}>Item note: {item.notes}</Typography>}
            </Box>
          </Stack>
        </Box>)}
      </Stack>}
    {order.notes && <Alert severity="warning" icon={false} sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontWeight: 600, '& .MuiAlert-message': { minWidth: 0 } }}>Order note: {order.notes}</Alert>}
    <Stack gap={1} sx={{ mt: 'auto' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
        <Typography variant="body2" color="text.secondary">{items.length ? items.reduce((sum, item) => sum + item.quantity, 0) + ' items' : 'Items unknown'}</Typography>
        <MoneyCell amount={order.total} currency={currency} />
      </Stack>
      <ActionButton fullWidth loading={busy} disabled={busy || blocked} color={status === 'ACCEPTED' ? 'primary' : 'success'} onClick={() => void onStatusChange(order, action.next)}>{action.label}</ActionButton>
      {onPayment && !isPaid && <Button fullWidth variant="outlined" disabled={busy || blocked} onClick={() => onPayment(order)}>Record payment</Button>}
    </Stack>
  </Card>
}

function StaleNotice({ stale }: { stale: boolean }) {
  return stale ? <Alert severity="warning" role="status">Showing the last successful read. Refresh or reconnect before updating tickets.</Alert> : null
}

function boardOrders(orders: Order[], stage: Stage) {
  return orders.filter((order) => order.status === stage)
}

export function KitchenBoard(props: ServiceProps) {
  const now = useOrderClock()
  const [lane, setLane] = useState<Stage | 'ALL'>('ALL')
  const counts = stages.map((stage) => boardOrders(props.orders, stage).length)
  const shown = stages.filter((stage) => lane === 'ALL' || lane === stage)
  return <Stack gap={2} className="ui008-service" sx={{ minWidth: 0 }}>
    <ServiceHeader {...props} title="Kitchen coordination" subtitle="Accepted, preparing and ready tickets from the latest 150 loaded orders. Age is measured from the order time." />
    <StaleNotice stale={props.stale} />
    <Stack direction="row" flexWrap="wrap" gap={1} aria-label="Kitchen lanes">
      <Button variant={lane === 'ALL' ? 'contained' : 'outlined'} aria-pressed={lane === 'ALL'} onClick={() => setLane('ALL')}>All lanes ({counts.reduce((sum, n) => sum + n, 0)})</Button>
      {stages.map((stage, index) => <Button key={stage} variant={lane === stage ? 'contained' : 'outlined'} aria-pressed={lane === stage} onClick={() => setLane(stage)}>{stageLabel[stage]} ({counts[index]})</Button>)}
    </Stack>
    <div className="ui008-board-container">
      <div className="ui008-board" data-single-lane={lane !== 'ALL'}>
        {shown.map((stage) => {
          const orders = boardOrders(props.orders, stage)
          return <Box component="section" aria-label={stageLabel[stage] + ' lane'} key={stage} className="ui008-lane" sx={{ bgcolor: 'background.default', borderColor: 'divider' }}>
            <Box className="ui008-lane-header" sx={{ bgcolor: 'background.paper', borderColor: 'divider', borderLeft: 4, borderLeftColor: stageColor[stage] + '.main' }}>
              <Typography component="h2" fontSize={19} fontWeight={750}>{stageLabel[stage]}</Typography>
              <Chip label={orders.length} aria-label={orders.length + ' tickets'} color={stageColor[stage]} size="small" />
            </Box>
            <Stack gap={1.5} sx={{ minWidth: 0, pt: 1.5 }}>
              {orders.length === 0 ? <Typography color="text.secondary" variant="body2" p={1.5}>No tickets in {stageLabel[stage].toLowerCase()}.</Typography> :
                orders.map((order) => <ServiceTicket key={order.id} order={order} items={props.itemsByOrderId.get(order.id) ?? []} currency={props.currency}
                  location={props.locationFor(order)} now={now} isPaid={props.paid.has(order.id)} busy={props.busyOrderIds.has(order.id)}
                  blocked={props.stale || props.refreshing} onStatusChange={props.onStatusChange} />)}
            </Stack>
          </Box>
        })}
      </div>
    </div>
  </Stack>
}

export function ReadyQueue(props: ServiceProps & { onPayment: (order: Order) => void }) {
  const now = useOrderClock()
  const [type, setType] = useState('ALL')
  const ready = props.orders.filter((order) => order.status === 'READY')
  const orders = ready.filter((order) => type === 'ALL' || order.order_type === type)
  return <Stack gap={2} className="ui008-service" sx={{ minWidth: 0 }}>
    <ServiceHeader {...props} title="Ready to serve" subtitle="Ready orders awaiting dine-in service or remote handoff. Based on the latest 150 loaded orders." />
    <StaleNotice stale={props.stale} />
    <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1.5}>
      <ChoiceFilter label="Order type" value={type} onChange={setType} options={[{ value: 'ALL', label: 'All types' }, { value: 'DINE_IN', label: 'Dine-in' }, { value: 'REMOTE', label: 'Remote' }]} />
      <Typography variant="body2" color="text.secondary" role="status">{orders.length} of {ready.length} ready orders</Typography>
    </Stack>
    {orders.length === 0 ? <Card sx={{ textAlign: 'center', p: 4 }}><Typography fontWeight={700}>{ready.length ? 'No ready orders of this type' : 'Nothing waiting for handoff'}</Typography></Card> :
      <div className="ui008-card-grid">{orders.map((order) => <ServiceTicket key={order.id} order={order} items={props.itemsByOrderId.get(order.id) ?? []} location={props.locationFor(order)}
        currency={props.currency} now={now} isPaid={props.paid.has(order.id)} busy={props.busyOrderIds.has(order.id)} blocked={props.stale || props.refreshing}
        onStatusChange={props.onStatusChange} onPayment={props.onPayment} />)}</div>}
  </Stack>
}

export function FloorMonitor({ data, refreshing, onRefresh, stale }: Common & { data: ManagerWorkspaceData }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('ALL')
  const activeOrders = data.orders.filter((order) => currentOrders.has(order.status))
  const tables = data.tables.map((table) => ({
    table,
    seats: data.seats.filter((seat) => seat.table_id === table.id),
    orders: activeOrders.filter((order) => order.table_id === table.id),
  }))
  const term = query.trim().toLowerCase()
  const matches = tables.filter(({ table, seats, orders }) =>
    (!term || table.name.toLowerCase().includes(term) || seats.some((seat) => seat.name.toLowerCase().includes(term))) &&
    (filter === 'ALL' || (filter === 'ACTIVE' && orders.length > 0) || (filter === 'NONE' && orders.length === 0) || (filter === 'INACTIVE' && !table.is_active)))
  return <Stack gap={2} className="ui008-service" sx={{ minWidth: 0 }}>
    <ServiceHeader title="Table & seat monitor" subtitle="Configured tables and seats with active orders among the latest 150 loaded orders. This is order activity, not live occupancy." refreshing={refreshing} onRefresh={onRefresh} stale={stale} />
    <StaleNotice stale={stale} />
    <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1.5}>
      <SearchFilter label="Search table or seat" value={query} onChange={setQuery} />
      <ChoiceFilter label="Table activity" value={filter} onChange={setFilter} options={[{ value: 'ALL', label: 'All tables' }, { value: 'ACTIVE', label: 'With active orders' }, { value: 'NONE', label: 'No active orders' }, { value: 'INACTIVE', label: 'Inactive tables' }]} />
      <Typography variant="body2" role="status" color="text.secondary">{matches.length} of {tables.length} tables</Typography>
    </Stack>
    {matches.length === 0 ? <Card sx={{ p: 4, textAlign: 'center' }}><Typography fontWeight={700}>{tables.length ? 'No matching tables' : 'No tables configured'}</Typography></Card> :
      <div className="ui008-card-grid">{matches.map(({ table, seats, orders }) => <Card key={table.id} component="article" aria-label={'Table ' + table.name} sx={{ minWidth: 0, p: 2, overflowWrap: 'anywhere', display: 'grid', alignContent: 'start', gap: 1.5 }}>
        <Stack direction="row" alignItems="flex-start" flexWrap="wrap" justifyContent="space-between" gap={1}>
          <Box><Typography component="h2" fontSize={21} fontWeight={800}>{table.name}</Typography><Typography variant="body2" color="text.secondary">Capacity {table.capacity} · {seats.length} configured seats</Typography></Box>
          <Stack gap={0.5} alignItems="flex-start"><StatusChip label={table.is_active ? 'Configured active' : 'Inactive'} color={table.is_active ? 'default' : 'error'} /><StatusChip label={orders.length ? orders.length + ' active orders' : 'No loaded active orders'} color={orders.length ? 'warning' : 'default'} /></Stack>
        </Stack>
        {seats.length > 0 && <Stack direction="row" gap={0.75} flexWrap="wrap">{seats.map((seat) => {
          const active = orders.some((order) => order.seat_id === seat.id)
          return <Chip key={seat.id} label={seat.name + ' - ' + (active ? 'Active order' : seat.is_active ? 'No active order' : 'Inactive')} color={active ? 'warning' : 'default'} variant="outlined" sx={{ height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.75 } }} />
        })}</Stack>}
        <Divider />
        {orders.length === 0 ? <Typography variant="body2" color="text.secondary">No active orders in this loaded snapshot.</Typography> : <Stack gap={0.75}>{orders.map((order) =>
          <Stack key={order.id} direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
            <Button component={Link} to={'/manager/orders/' + order.id} endIcon={<ArrowUpRight size={15} />} sx={{ justifyContent: 'flex-start', p: 0.75 }}>{order.order_reference}</Button>
            <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}><StatusChip label={orderLabel(order.status)} /><MoneyCell amount={order.total} currency={data.restaurant.currency} /></Stack>
          </Stack>
        )}</Stack>}
      </Card>)}</div>}
  </Stack>
}
