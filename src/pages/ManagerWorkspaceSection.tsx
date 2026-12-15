import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Button,
  Form,
  Input,
  Label,
  Message,
  Modal,
  Segment,
  Select,
  Table,
} from 'semantic-ui-react'
import AppShell from '../components/AppShell'
import ProfileAvatarManager from '../components/ProfileAvatarManager'
import { useAuth } from '../contexts/AuthContext'
import {
  getManagerWorkspace,
  recordPhysicalPayment,
  subscribeToRestaurantOperations,
  toggleMenuItemAvailability,
  updateOrderStatus,
  type ManagerWorkspaceData,
  type Order,
  type OrderItem,
  type OrderStatus,
} from '../lib/data-services'
import type { TablesInsert } from '../lib/database.types'
import { EmptyState, WorkspaceLoadingState } from './StatePage'
import './ManagerWorkspaceSection.css'

const activeStatuses = new Set<OrderStatus>(['ACCEPTED', 'PREPARING', 'READY'])
const historyStatuses = new Set<OrderStatus>(['SERVED', 'COLLECTED', 'REJECTED', 'CANCELLED'])

function playKitchenChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const notes = [587.33, 880] // D5 -> A5 pleasant kitchen bell
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const start = ctx.currentTime + idx * 0.14
      gain.gain.setValueAtTime(0.001, start)
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.4)
    })
  } catch {
    // ignore audio context restrictions
  }
}

function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = phone.replace(/[^0-9]/g, '')
  const normalized = digits.startsWith('0') && digits.length === 10 ? `256${digits.slice(1)}` : digits
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
}

function money(value: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
}

function statusLabel(status: string) {
  return status
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^\w/, (letter) => letter.toUpperCase())
}

function statusColor(status: OrderStatus): 'orange' | 'teal' | 'purple' | 'green' | 'blue' | 'red' | 'grey' {
  switch (status) {
    case 'RECEIVED':
      return 'orange'
    case 'ACCEPTED':
      return 'blue'
    case 'PREPARING':
      return 'purple'
    case 'READY':
      return 'green'
    case 'SERVED':
    case 'COLLECTED':
      return 'teal'
    case 'REJECTED':
    case 'CANCELLED':
      return 'red'
    default:
      return 'grey'
  }
}

function elapsedLabel(isoDate: string) {
  const diffMinutes = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 60000))
  if (diffMinutes < 1) return 'Just now'
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const hours = Math.floor(diffMinutes / 60)
  const minutes = diffMinutes % 60
  return `${hours}h ${minutes}m ago`
}

function formatLocation(
  order: Order,
  tableById: Map<string, string>,
  seatById: Map<string, string>,
) {
  if (order.order_type === 'REMOTE') {
    return order.customer_name ? `Remote · ${order.customer_name}` : 'Remote order'
  }
  const tableName = order.table_id ? tableById.get(order.table_id) : null
  const seatName = order.seat_id ? seatById.get(order.seat_id) : null
  if (tableName && seatName) return `${tableName} · ${seatName}`
  if (tableName) return tableName
  return 'Dine-in'
}

export default function ManagerWorkspaceSection() {
  const { pathname } = useLocation()
  const [data, setData] = useState<ManagerWorkspaceData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const [paymentModalOrder, setPaymentModalOrder] = useState<Order | null>(null)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [show86Panel, setShow86Panel] = useState(false)
  const [togglingItemId, setTogglingItemId] = useState<string | null>(null)
  const knownReceivedIdsRef = useRef<Set<string> | null>(null)

  const loadWorkspace = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true)
    try {
      const next = await getManagerWorkspace()
      const currentReceived = next.orders.filter((o) => o.status === 'RECEIVED').map((o) => o.id)
      if (knownReceivedIdsRef.current === null) {
        knownReceivedIdsRef.current = new Set(currentReceived)
      } else {
        const hasNewOrder = currentReceived.some((id) => !knownReceivedIdsRef.current?.has(id))
        knownReceivedIdsRef.current = new Set(currentReceived)
        if (hasNewOrder && soundEnabled) {
          playKitchenChime()
        }
      }
      setData(next)
      setError(null)
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Unable to load manager operations.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [soundEnabled])

  async function handleToggle86(itemId: string, nextAvailable: boolean) {
    setTogglingItemId(itemId)
    try {
      await toggleMenuItemAvailability(itemId, nextAvailable)
      setNotice(nextAvailable ? 'Item marked back in stock.' : 'Item 86’d (marked sold out).')
      await loadWorkspace(true)
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Unable to update item availability.')
    } finally {
      setTogglingItemId(null)
    }
  }

  useEffect(() => {
    void loadWorkspace(true)
  }, [loadWorkspace])

  const restaurantId = data?.restaurant.id
  useEffect(() => {
    if (!restaurantId) return
    return subscribeToRestaurantOperations(restaurantId, () => {
      void loadWorkspace(true)
    })
  }, [restaurantId, loadWorkspace])

  async function handleStatusChange(order: Order, nextStatus: OrderStatus) {
    setBusyOrderId(order.id)
    setError(null)
    setNotice(null)
    try {
      await updateOrderStatus(order.id, nextStatus)
      setNotice(`Order ${order.order_reference} updated to ${statusLabel(nextStatus)}.`)
      await loadWorkspace(true)
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Unable to update order status.')
    } finally {
      setBusyOrderId(null)
    }
  }

  if (loading) {
    return (
      <AppShell role="manager">
        <WorkspaceLoadingState message="Loading live manager operations…" />
      </AppShell>
    )
  }

  if (!data) {
    return (
      <AppShell role="manager">
        <EmptyState
          title="Manager workspace unavailable"
          message={error ?? 'No restaurant workspace is assigned to this account.'}
        />
      </AppShell>
    )
  }

  const route = pathname.replace(/^\/manager\/?/, '')

  return (
    <AppShell
      role="manager"
      workspaceName={data.restaurant.name}
      workspaceLocation={data.restaurant.address ?? 'Restaurant workspace'}
    >
      <div className="manager-section-page">
        <div className="manager-ops-toolbar" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end', marginBottom: 12 }}>
          <Button
            size="tiny"
            basic
            type="button"
            onClick={() => {
              const next = !soundEnabled
              setSoundEnabled(next)
              if (next) playKitchenChime()
            }}
          >
            {soundEnabled ? '🔊 Kitchen chime on' : '🔇 Kitchen chime muted'}
          </Button>
          <Button
            size="tiny"
            basic
            type="button"
            onClick={() => setShow86Panel((open) => !open)}
          >
            {show86Panel ? 'Hide 86 / Stock' : `Live 86 / Stock (${data.menuItems.filter((m) => !m.is_available).length} out)`}
          </Button>
        </div>

        {show86Panel && (
          <Segment style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong>Live "86" Menu Availability</strong>
              <small style={{ color: '#586961' }}>Toggle sold-out items immediately on the public menu</small>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {data.menuItems.map((item) => (
                <Button
                  key={item.id}
                  size="tiny"
                  color={item.is_available ? undefined : 'red'}
                  basic={item.is_available}
                  loading={togglingItemId === item.id}
                  onClick={() => void handleToggle86(item.id, !item.is_available)}
                >
                  {item.is_available ? `${item.name} · In stock` : `${item.name} · 86'd (Sold out)`}
                </Button>
              ))}
            </div>
          </Segment>
        )}

        {error && <Message negative onDismiss={() => setError(null)} content={error} />}
        {notice && <Message positive onDismiss={() => setNotice(null)} content={notice} />}

        <ManagerSectionRouter
          route={route}
          data={data}
          refreshing={refreshing}
          busyOrderId={busyOrderId}
          onRefresh={() => void loadWorkspace(false)}
          onStatusChange={handleStatusChange}
          onOpenPaymentModal={(order) => setPaymentModalOrder(order)}
          onPaymentRecorded={async (message) => {
            setNotice(message)
            setPaymentModalOrder(null)
            await loadWorkspace(true)
          }}
        />

        {paymentModalOrder && (
          <RecordPaymentModal
            restaurantId={data.restaurant.id}
            currency={data.restaurant.currency}
            order={paymentModalOrder}
            onClose={() => setPaymentModalOrder(null)}
            onRecorded={async () => {
              setNotice(`Payment recorded for ${paymentModalOrder.order_reference}.`)
              setPaymentModalOrder(null)
              await loadWorkspace(true)
            }}
          />
        )}
      </div>
    </AppShell>
  )
}

type SectionRouterProps = {
  route: string
  data: ManagerWorkspaceData
  refreshing: boolean
  busyOrderId: string | null
  onRefresh: () => void
  onStatusChange: (order: Order, nextStatus: OrderStatus) => Promise<void>
  onOpenPaymentModal: (order: Order) => void
  onPaymentRecorded: (message: string) => Promise<void>
}

function ManagerSectionRouter({
  route,
  data,
  refreshing,
  busyOrderId,
  onRefresh,
  onStatusChange,
  onOpenPaymentModal,
  onPaymentRecorded,
}: SectionRouterProps) {
  const { restaurant, orders, orderItems, payments, tables, seats } = data

  const itemsByOrderId = useMemo(() => {
    const map = new Map<string, OrderItem[]>()
    for (const item of orderItems) {
      const list = map.get(item.order_id) ?? []
      list.push(item)
      map.set(item.order_id, list)
    }
    return map
  }, [orderItems])

  const confirmedPaidOrderIds = useMemo(() => {
    const set = new Set<string>()
    for (const payment of payments) {
      if (payment.status === 'CONFIRMED') set.add(payment.order_id)
    }
    return set
  }, [payments])

  const tableById = useMemo(() => new Map(tables.map((t) => [t.id, t.name])), [tables])
  const seatById = useMemo(() => new Map(seats.map((s) => [s.id, s.name])), [seats])

  if (route === 'orders/incoming') {
    const incoming = orders.filter((order) => order.status === 'RECEIVED')
    return (
      <SectionFrame
        eyebrow="ORDER QUEUE"
        title="Incoming orders"
        description="Accept or reject new dine-in and remote orders as they arrive."
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        {incoming.length === 0 ? (
          <EmptyState
            title="Incoming queue is clear"
            message="New customer orders will appear here automatically in real time."
          />
        ) : (
          <div className="manager-card-grid">
            {incoming.map((order) => (
              <OrderOperationCard
                key={order.id}
                order={order}
                currency={restaurant.currency}
                items={itemsByOrderId.get(order.id) ?? []}
                locationLabel={formatLocation(order, tableById, seatById)}
                isPaid={confirmedPaidOrderIds.has(order.id)}
                busy={busyOrderId === order.id}
                actions={
                  <>
                    <Button
                      size="small"
                      positive
                      loading={busyOrderId === order.id}
                      disabled={busyOrderId === order.id}
                      onClick={() => void onStatusChange(order, 'ACCEPTED')}
                    >
                      Accept
                    </Button>
                    <Button
                      size="small"
                      basic
                      negative
                      disabled={busyOrderId === order.id}
                      onClick={() => void onStatusChange(order, 'REJECTED')}
                    >
                      Reject
                    </Button>
                  </>
                }
              />
            ))}
          </div>
        )}
      </SectionFrame>
    )
  }

  if (route === 'orders/active') {
    return (
      <ActiveOrdersView
        orders={orders}
        currency={restaurant.currency}
        itemsByOrderId={itemsByOrderId}
        tableById={tableById}
        seatById={seatById}
        confirmedPaidOrderIds={confirmedPaidOrderIds}
        busyOrderId={busyOrderId}
        refreshing={refreshing}
        onRefresh={onRefresh}
        onStatusChange={onStatusChange}
        onOpenPaymentModal={onOpenPaymentModal}
      />
    )
  }

  if (route === 'orders/history') {
    return (
      <OrderHistoryView
        orders={orders}
        currency={restaurant.currency}
        tableById={tableById}
        seatById={seatById}
        confirmedPaidOrderIds={confirmedPaidOrderIds}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
    )
  }

  if (route.startsWith('orders/')) {
    const orderId = route.slice('orders/'.length)
    const order = orders.find((item) => item.id === orderId)
    if (!order) {
      return (
        <SectionFrame
          eyebrow="ORDER DETAIL"
          title="Order not found"
          description="This order may be older than the current shift window or belong to another workspace."
          refreshing={refreshing}
          onRefresh={onRefresh}
        >
          <Button as={Link} to="/manager/orders/active" content="Back to active orders" />
        </SectionFrame>
      )
    }
    return (
      <OrderDetailView
        order={order}
        items={itemsByOrderId.get(order.id) ?? []}
        orderPayments={payments.filter((p) => p.order_id === order.id)}
        currency={restaurant.currency}
        locationLabel={formatLocation(order, tableById, seatById)}
        isPaid={confirmedPaidOrderIds.has(order.id)}
        busy={busyOrderId === order.id}
        refreshing={refreshing}
        onRefresh={onRefresh}
        onStatusChange={onStatusChange}
        onOpenPaymentModal={() => onOpenPaymentModal(order)}
      />
    )
  }

  if (route === 'kitchen') {
    const accepted = orders.filter((o) => o.status === 'ACCEPTED')
    const preparing = orders.filter((o) => o.status === 'PREPARING')
    const ready = orders.filter((o) => o.status === 'READY')
    return (
      <SectionFrame
        eyebrow="KITCHEN DISPLAY"
        title="Kitchen coordination"
        description="Move accepted orders through preparation and signal when dishes are ready."
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        <div className="manager-kds-board">
          <KitchenColumn
            title="Accepted"
            count={accepted.length}
            orders={accepted}
            currency={restaurant.currency}
            itemsByOrderId={itemsByOrderId}
            tableById={tableById}
            seatById={seatById}
            busyOrderId={busyOrderId}
            actionLabel="Start preparing"
            nextStatus="PREPARING"
            onStatusChange={onStatusChange}
          />
          <KitchenColumn
            title="Preparing"
            count={preparing.length}
            orders={preparing}
            currency={restaurant.currency}
            itemsByOrderId={itemsByOrderId}
            tableById={tableById}
            seatById={seatById}
            busyOrderId={busyOrderId}
            actionLabel="Mark ready"
            nextStatus="READY"
            onStatusChange={onStatusChange}
          />
          <KitchenColumn
            title="Ready"
            count={ready.length}
            orders={ready}
            currency={restaurant.currency}
            itemsByOrderId={itemsByOrderId}
            tableById={tableById}
            seatById={seatById}
            busyOrderId={busyOrderId}
            actionLabel={(order) => (order.order_type === 'DINE_IN' ? 'Mark served' : 'Mark collected')}
            nextStatus={(order) => (order.order_type === 'DINE_IN' ? 'SERVED' : 'COLLECTED')}
            onStatusChange={onStatusChange}
          />
        </div>
      </SectionFrame>
    )
  }

  if (route === 'ready') {
    const readyOrders = orders.filter((order) => order.status === 'READY')
    return (
      <SectionFrame
        eyebrow="HANDOFF"
        title="Ready to serve"
        description="Deliver dine-in dishes to tables or hand off remote pickup orders."
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        {readyOrders.length === 0 ? (
          <EmptyState
            title="Nothing waiting for handoff"
            message="Orders marked ready in the kitchen will appear here."
          />
        ) : (
          <div className="manager-card-grid">
            {readyOrders.map((order) => {
              const isPaid = confirmedPaidOrderIds.has(order.id)
              const completeStatus: OrderStatus = order.order_type === 'DINE_IN' ? 'SERVED' : 'COLLECTED'
              return (
                <OrderOperationCard
                  key={order.id}
                  order={order}
                  currency={restaurant.currency}
                  items={itemsByOrderId.get(order.id) ?? []}
                  locationLabel={formatLocation(order, tableById, seatById)}
                  isPaid={isPaid}
                  busy={busyOrderId === order.id}
                  actions={
                    <>
                      <Button
                        size="small"
                        positive
                        loading={busyOrderId === order.id}
                        disabled={busyOrderId === order.id}
                        onClick={() => void onStatusChange(order, completeStatus)}
                      >
                        {order.order_type === 'DINE_IN' ? 'Mark served' : 'Mark collected'}
                      </Button>
                      {!isPaid && (
                        <Button
                          size="small"
                          basic
                          onClick={() => onOpenPaymentModal(order)}
                        >
                          Record payment
                        </Button>
                      )}
                    </>
                  }
                />
              )
            })}
          </div>
        )}
      </SectionFrame>
    )
  }

  if (route === 'tables') {
    const liveOrders = orders.filter(
      (o) => o.status === 'RECEIVED' || activeStatuses.has(o.status),
    )
    return (
      <SectionFrame
        eyebrow="FLOOR MONITOR"
        title="Table & seat monitor"
        description="Track active dine-in orders across tables and individual seats."
        refreshing={refreshing}
        onRefresh={onRefresh}
      >
        {tables.length === 0 ? (
          <EmptyState
            title="No tables configured"
            message="Tables created by the restaurant owner will appear here."
          />
        ) : (
          <div className="manager-card-grid">
            {tables.map((table) => {
              const tableSeats = seats.filter((s) => s.table_id === table.id)
              const tableOrders = liveOrders.filter((o) => o.table_id === table.id)
              return (
                <Segment key={table.id} className="manager-table-card">
                  <div className="manager-order-top">
                    <div>
                      <strong className="manager-order-ref">{table.name}</strong>
                      <div className="manager-order-meta">
                        <span>Capacity: {table.capacity}</span>
                        <span>· {tableSeats.length} seats</span>
                      </div>
                    </div>
                    <Label
                      size="tiny"
                      color={tableOrders.length > 0 ? 'orange' : table.is_active ? 'green' : 'grey'}
                    >
                      {tableOrders.length > 0
                        ? `${tableOrders.length} active`
                        : table.is_active
                          ? 'Available'
                          : 'Inactive'}
                    </Label>
                  </div>

                  {tableSeats.length > 0 && (
                    <div className="manager-seat-chips">
                      {tableSeats.map((seat) => {
                        const seatBusy = tableOrders.some((o) => o.seat_id === seat.id)
                        return (
                          <span
                            key={seat.id}
                            className={`manager-seat-chip ${seatBusy ? 'busy' : ''}`}
                          >
                            {seat.name}
                            {seatBusy ? ' · Active' : ''}
                          </span>
                        )
                      })}
                    </div>
                  )}

                  {tableOrders.length > 0 && (
                    <div className="manager-item-list" style={{ marginTop: 12 }}>
                      {tableOrders.map((order) => (
                        <div key={order.id} className="manager-item-row">
                          <Link to={`/manager/orders/${order.id}`}>
                            <strong>{order.order_reference}</strong>
                          </Link>
                          <span>
                            {statusLabel(order.status)} · {money(order.total, restaurant.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Segment>
              )
            })}
          </div>
        )}
      </SectionFrame>
    )
  }

  if (route === 'payments') {
    return (
      <ManagerPaymentsView
        restaurantId={restaurant.id}
        currency={restaurant.currency}
        orders={orders}
        payments={payments}
        confirmedPaidOrderIds={confirmedPaidOrderIds}
        refreshing={refreshing}
        onRefresh={onRefresh}
        onPaymentRecorded={onPaymentRecorded}
      />
    )
  }

  if (route === 'customers') {
    return (
      <CustomerLookupView
        orders={orders}
        currency={restaurant.currency}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
    )
  }

  if (route === 'reports') {
    return (
      <ManagerReportsView
        restaurantName={restaurant.name}
        currency={restaurant.currency}
        orders={orders}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
    )
  }

  if (route === 'account') {
    return <ManagerAccountView restaurantName={restaurant.name} refreshing={refreshing} onRefresh={onRefresh} />
  }

  return (
    <SectionFrame
      eyebrow="MANAGER WORKSPACE"
      title="Section not found"
      description="Choose an operational view from the sidebar."
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <Button as={Link} to="/manager" primary content="Back to operations overview" />
    </SectionFrame>
  )
}

function SectionFrame({
  eyebrow,
  title,
  description,
  refreshing,
  onRefresh,
  children,
}: {
  eyebrow: string
  title: string
  description: string
  refreshing: boolean
  onRefresh: () => void
  children: ReactNode
}) {
  return (
    <>
      <section className="manager-section-header">
        <div>
          <p className="manager-eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="manager-section-controls">
          <span className="manager-live-pill">
            <i />
            Live updates
          </span>
          <Button size="small" basic loading={refreshing} onClick={onRefresh} icon="refresh" content="Refresh" />
        </div>
      </section>
      {children}
    </>
  )
}

function OrderOperationCard({
  order,
  currency,
  items,
  locationLabel,
  isPaid,
  busy,
  actions,
}: {
  order: Order
  currency: string
  items: OrderItem[]
  locationLabel: string
  isPaid: boolean
  busy: boolean
  actions: ReactNode
}) {
  return (
    <Segment className="manager-order-card" disabled={busy}>
      <div className="manager-order-top">
        <div>
          <Link className="manager-order-ref" to={`/manager/orders/${order.id}`}>
            {order.order_reference}
          </Link>
          <div className="manager-order-meta">
            <span>{locationLabel}</span>
            <span>· {elapsedLabel(order.created_at)}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Label size="tiny" color={statusColor(order.status)}>
            {statusLabel(order.status)}
          </Label>
          <Label size="tiny" color={isPaid ? 'green' : 'yellow'}>
            {isPaid ? 'Paid' : 'Unpaid'}
          </Label>
        </div>
      </div>

      {items.length > 0 && (
        <div className="manager-item-list">
          {items.map((item) => (
            <div key={item.id} className="manager-item-row">
              <span>
                <strong>{item.quantity}×</strong> {item.item_name}
              </span>
              <span>{money(item.line_total, currency)}</span>
            </div>
          ))}
        </div>
      )}

      {order.notes && <div className="manager-order-notes">Note: {order.notes}</div>}

      <div className="manager-order-footer">
        <strong>{money(order.total, currency)}</strong>
        <div className="manager-order-actions">{actions}</div>
      </div>
    </Segment>
  )
}

function ActiveOrdersView({
  orders,
  currency,
  itemsByOrderId,
  tableById,
  seatById,
  confirmedPaidOrderIds,
  busyOrderId,
  refreshing,
  onRefresh,
  onStatusChange,
  onOpenPaymentModal,
}: {
  orders: Order[]
  currency: string
  itemsByOrderId: Map<string, OrderItem[]>
  tableById: Map<string, string>
  seatById: Map<string, string>
  confirmedPaidOrderIds: Set<string>
  busyOrderId: string | null
  refreshing: boolean
  onRefresh: () => void
  onStatusChange: (order: Order, nextStatus: OrderStatus) => Promise<void>
  onOpenPaymentModal: (order: Order) => void
}) {
  const [filter, setFilter] = useState<'ALL' | 'ACCEPTED' | 'PREPARING' | 'READY'>('ALL')
  const activeOrders = orders.filter((order) => activeStatuses.has(order.status))
  const filtered = filter === 'ALL' ? activeOrders : activeOrders.filter((o) => o.status === filter)

  return (
    <SectionFrame
      eyebrow="ACTIVE SERVICE"
      title="Active orders"
      description="Monitor accepted, preparing, and ready orders across the current shift."
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <div className="manager-filter-bar">
        <div className="manager-pills">
          {(['ALL', 'ACCEPTED', 'PREPARING', 'READY'] as const).map((key) => (
            <button
              key={key}
              type="button"
              className={`manager-pill ${filter === key ? 'active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {key === 'ALL' ? `All (${activeOrders.length})` : statusLabel(key)}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No active orders in this stage"
          message="Accepted orders will appear here while the kitchen prepares them."
        />
      ) : (
        <div className="manager-card-grid">
          {filtered.map((order) => {
            const isPaid = confirmedPaidOrderIds.has(order.id)
            const completeStatus: OrderStatus = order.order_type === 'DINE_IN' ? 'SERVED' : 'COLLECTED'
            return (
              <OrderOperationCard
                key={order.id}
                order={order}
                currency={currency}
                items={itemsByOrderId.get(order.id) ?? []}
                locationLabel={formatLocation(order, tableById, seatById)}
                isPaid={isPaid}
                busy={busyOrderId === order.id}
                actions={
                  <>
                    {order.status === 'ACCEPTED' && (
                      <Button
                        size="small"
                        primary
                        loading={busyOrderId === order.id}
                        disabled={busyOrderId === order.id}
                        onClick={() => void onStatusChange(order, 'PREPARING')}
                      >
                        Start preparing
                      </Button>
                    )}
                    {order.status === 'PREPARING' && (
                      <Button
                        size="small"
                        positive
                        loading={busyOrderId === order.id}
                        disabled={busyOrderId === order.id}
                        onClick={() => void onStatusChange(order, 'READY')}
                      >
                        Mark ready
                      </Button>
                    )}
                    {order.status === 'READY' && (
                      <Button
                        size="small"
                        positive
                        loading={busyOrderId === order.id}
                        disabled={busyOrderId === order.id}
                        onClick={() => void onStatusChange(order, completeStatus)}
                      >
                        {order.order_type === 'DINE_IN' ? 'Mark served' : 'Mark collected'}
                      </Button>
                    )}
                    {!isPaid && (
                      <Button size="small" basic onClick={() => onOpenPaymentModal(order)}>
                        Pay
                      </Button>
                    )}
                    {order.status !== 'READY' && (
                      <Button
                        size="small"
                        basic
                        negative
                        disabled={busyOrderId === order.id}
                        onClick={() => void onStatusChange(order, 'CANCELLED')}
                      >
                        Cancel
                      </Button>
                    )}
                  </>
                }
              />
            )
          })}
        </div>
      )}
    </SectionFrame>
  )
}

function KitchenColumn({
  title,
  count,
  orders,
  currency,
  itemsByOrderId,
  tableById,
  seatById,
  busyOrderId,
  actionLabel,
  nextStatus,
  onStatusChange,
}: {
  title: string
  count: number
  orders: Order[]
  currency: string
  itemsByOrderId: Map<string, OrderItem[]>
  tableById: Map<string, string>
  seatById: Map<string, string>
  busyOrderId: string | null
  actionLabel: string | ((order: Order) => string)
  nextStatus: OrderStatus | ((order: Order) => OrderStatus)
  onStatusChange: (order: Order, nextStatus: OrderStatus) => Promise<void>
}) {
  return (
    <Segment className="manager-kds-column">
      <div className="manager-kds-col-head">
        <h2>{title}</h2>
        <Label size="small" circular>
          {count}
        </Label>
      </div>
      {orders.length === 0 ? (
        <p style={{ margin: 0, color: '#798780', fontSize: 12 }}>No tickets in {title.toLowerCase()}.</p>
      ) : (
        orders.map((order) => {
          const resolvedLabel = typeof actionLabel === 'function' ? actionLabel(order) : actionLabel
          const resolvedStatus = typeof nextStatus === 'function' ? nextStatus(order) : nextStatus
          const items = itemsByOrderId.get(order.id) ?? []
          return (
            <Segment key={order.id} className="manager-order-card">
              <div className="manager-order-top">
                <div>
                  <Link className="manager-order-ref" to={`/manager/orders/${order.id}`}>
                    {order.order_reference}
                  </Link>
                  <div className="manager-order-meta">
                    <span>{formatLocation(order, tableById, seatById)}</span>
                    <span>· {elapsedLabel(order.created_at)}</span>
                  </div>
                </div>
                <strong>{money(order.total, currency)}</strong>
              </div>
              {items.length > 0 && (
                <div className="manager-item-list">
                  {items.map((item) => (
                    <div key={item.id} className="manager-item-row">
                      <span>
                        <strong>{item.quantity}×</strong> {item.item_name}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {order.notes && <div className="manager-order-notes">Note: {order.notes}</div>}
              <Button
                fluid
                size="small"
                primary={order.status === 'ACCEPTED'}
                positive={order.status !== 'ACCEPTED'}
                loading={busyOrderId === order.id}
                disabled={busyOrderId === order.id}
                onClick={() => void onStatusChange(order, resolvedStatus)}
              >
                {resolvedLabel}
              </Button>
            </Segment>
          )
        })
      )}
    </Segment>
  )
}

function OrderHistoryView({
  orders,
  currency,
  tableById,
  seatById,
  confirmedPaidOrderIds,
  refreshing,
  onRefresh,
}: {
  orders: Order[]
  currency: string
  tableById: Map<string, string>
  seatById: Map<string, string>
  confirmedPaidOrderIds: Set<string>
  refreshing: boolean
  onRefresh: () => void
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SERVED' | 'COLLECTED' | 'REJECTED' | 'CANCELLED'>('ALL')
  const historyOrders = orders.filter((order) => historyStatuses.has(order.status))
  const filtered = historyOrders.filter((order) => {
    if (statusFilter !== 'ALL' && order.status !== statusFilter) return false
    const query = search.trim().toLowerCase()
    if (!query) return true
    return (
      order.order_reference.toLowerCase().includes(query) ||
      (order.customer_name ?? '').toLowerCase().includes(query) ||
      (order.customer_phone ?? '').toLowerCase().includes(query)
    )
  })

  return (
    <SectionFrame
      eyebrow="COMPLETED & CLOSED"
      title="Order history"
      description="Search completed, rejected, and cancelled orders from recent shifts."
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <div className="manager-filter-bar">
        <div className="manager-pills">
          {(['ALL', 'SERVED', 'COLLECTED', 'REJECTED', 'CANCELLED'] as const).map((status) => (
            <button
              key={status}
              type="button"
              className={`manager-pill ${statusFilter === status ? 'active' : ''}`}
              onClick={() => setStatusFilter(status)}
            >
              {status === 'ALL' ? `All (${historyOrders.length})` : statusLabel(status)}
            </button>
          ))}
        </div>
        <Input
          size="small"
          icon="search"
          placeholder="Search ref, customer, phone…"
          value={search}
          onChange={(_e, { value }) => setSearch(value)}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No matching historical orders" message="Try clearing the search or status filter." />
      ) : (
        <Segment className="manager-detail-card manager-table-wrap">
          <Table basic="very" celled>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Reference</Table.HeaderCell>
                <Table.HeaderCell>Context</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell>Payment</Table.HeaderCell>
                <Table.HeaderCell>Total</Table.HeaderCell>
                <Table.HeaderCell>Date</Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {filtered.map((order) => (
                <Table.Row key={order.id}>
                  <Table.Cell>
                    <Link to={`/manager/orders/${order.id}`}>
                      <strong>{order.order_reference}</strong>
                    </Link>
                  </Table.Cell>
                  <Table.Cell>{formatLocation(order, tableById, seatById)}</Table.Cell>
                  <Table.Cell>
                    <Label size="tiny" color={statusColor(order.status)}>
                      {statusLabel(order.status)}
                    </Label>
                  </Table.Cell>
                  <Table.Cell>{confirmedPaidOrderIds.has(order.id) ? 'Paid' : 'Unpaid'}</Table.Cell>
                  <Table.Cell>{money(order.total, currency)}</Table.Cell>
                  <Table.Cell>{new Date(order.created_at).toLocaleString()}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </Segment>
      )}
    </SectionFrame>
  )
}

function OrderDetailView({
  order,
  items,
  orderPayments,
  currency,
  locationLabel,
  isPaid,
  busy,
  refreshing,
  onRefresh,
  onStatusChange,
  onOpenPaymentModal,
}: {
  order: Order
  items: OrderItem[]
  orderPayments: ManagerWorkspaceData['payments']
  currency: string
  locationLabel: string
  isPaid: boolean
  busy: boolean
  refreshing: boolean
  onRefresh: () => void
  onStatusChange: (order: Order, nextStatus: OrderStatus) => Promise<void>
  onOpenPaymentModal: () => void
}) {
  const completeStatus: OrderStatus = order.order_type === 'DINE_IN' ? 'SERVED' : 'COLLECTED'
  return (
    <SectionFrame
      eyebrow="ORDER DETAIL"
      title={order.order_reference}
      description={`${locationLabel} · Placed ${new Date(order.created_at).toLocaleString()}`}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Button as={Link} to="/manager/orders/active" basic size="small" icon="arrow left" content="Active orders" />
        {order.status === 'RECEIVED' && (
          <>
            <Button size="small" positive loading={busy} onClick={() => void onStatusChange(order, 'ACCEPTED')}>
              Accept order
            </Button>
            <Button size="small" negative basic disabled={busy} onClick={() => void onStatusChange(order, 'REJECTED')}>
              Reject order
            </Button>
          </>
        )}
        {order.status === 'ACCEPTED' && (
          <Button size="small" primary loading={busy} onClick={() => void onStatusChange(order, 'PREPARING')}>
            Start preparing
          </Button>
        )}
        {order.status === 'PREPARING' && (
          <Button size="small" positive loading={busy} onClick={() => void onStatusChange(order, 'READY')}>
            Mark ready
          </Button>
        )}
        {order.status === 'READY' && (
          <Button size="small" positive loading={busy} onClick={() => void onStatusChange(order, completeStatus)}>
            {order.order_type === 'DINE_IN' ? 'Mark served' : 'Mark collected'}
          </Button>
        )}
        {!isPaid && (
          <Button size="small" basic onClick={onOpenPaymentModal}>
            Record payment
          </Button>
        )}
      </div>

      <Segment className="manager-detail-card">
        <div className="manager-order-top" style={{ marginBottom: 14 }}>
          <div>
            <strong>Customer & Context</strong>
            <div className="manager-order-meta">
              <span>{order.customer_name ?? 'Walk-in / Table guest'}</span>
              {order.customer_phone && (
                <>
                  <span>· {order.customer_phone}</span>
                  {' · '}
                  <a
                    href={buildWhatsAppUrl(
                      order.customer_phone,
                      `Hi ${order.customer_name ?? 'there'}, your order ${order.order_reference} is currently ${statusLabel(order.status)}.`,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontWeight: 700, color: '#1b6e4b' }}
                  >
                    WhatsApp update ↗
                  </a>
                </>
              )}
              <span>· {order.order_type === 'DINE_IN' ? 'Dine-in' : 'Remote'}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <Label color={statusColor(order.status)}>{statusLabel(order.status)}</Label>
            <Label color={isPaid ? 'green' : 'yellow'}>{isPaid ? 'Paid' : 'Unpaid'}</Label>
          </div>
        </div>

        {(order.delivery_address || (order.delivery_latitude != null && order.delivery_longitude != null)) && (
          <div className="manager-order-notes" style={{ marginBottom: 14 }}>
            <strong>Delivery:</strong> {order.delivery_address ?? 'Pinned location'}
            {order.delivery_latitude != null && order.delivery_longitude != null && (
              <>
                {' · '}
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${order.delivery_latitude},${order.delivery_longitude}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open delivery pin ↗
                </a>
              </>
            )}
          </div>
        )}

        {order.notes && (
          <div className="manager-order-notes" style={{ marginBottom: 14 }}>
            Customer note: {order.notes}
          </div>
        )}

        <Table basic="very">
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Item</Table.HeaderCell>
              <Table.HeaderCell>Qty</Table.HeaderCell>
              <Table.HeaderCell>Unit price</Table.HeaderCell>
              <Table.HeaderCell>Line total</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {items.map((item) => (
              <Table.Row key={item.id}>
                <Table.Cell>
                  <div>{item.item_name}</div>
                  {Array.isArray(item.selected_modifiers) && item.selected_modifiers.length > 0 && (
                    <small style={{ display: 'block', color: '#586961' }}>
                      {(item.selected_modifiers as Array<{ groupName?: string; optionName?: string }>)
                        .map((m) => `${m.groupName}: ${m.optionName}`)
                        .join(' · ')}
                    </small>
                  )}
                  {item.notes && (
                    <small style={{ display: 'block', color: '#6b7a73' }}>Note: {item.notes}</small>
                  )}
                </Table.Cell>
                <Table.Cell>{item.quantity}</Table.Cell>
                <Table.Cell>{money(item.unit_price, currency)}</Table.Cell>
                <Table.Cell>
                  <strong>{money(item.line_total, currency)}</strong>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
        <div style={{ textAlign: 'right', fontSize: 16, marginTop: 10 }}>
          Total: <strong>{money(order.total, currency)}</strong>
        </div>
      </Segment>

      <Segment className="manager-detail-card">
        <h3 style={{ marginTop: 0 }}>Payment records</h3>
        {orderPayments.length === 0 ? (
          <p style={{ margin: 0, color: '#74827b' }}>No payments recorded for this order yet.</p>
        ) : (
          <Table basic="very">
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Method</Table.HeaderCell>
                <Table.HeaderCell>Amount</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell>Reference</Table.HeaderCell>
                <Table.HeaderCell>Recorded</Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {orderPayments.map((payment) => (
                <Table.Row key={payment.id}>
                  <Table.Cell>{payment.method.replaceAll('_', ' ')}</Table.Cell>
                  <Table.Cell>{money(payment.amount, currency)}</Table.Cell>
                  <Table.Cell>{statusLabel(payment.status)}</Table.Cell>
                  <Table.Cell>{payment.provider_reference ?? '—'}</Table.Cell>
                  <Table.Cell>{new Date(payment.created_at).toLocaleString()}</Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </Segment>
    </SectionFrame>
  )
}

function ManagerPaymentsView({
  restaurantId,
  currency,
  orders,
  payments,
  confirmedPaidOrderIds,
  refreshing,
  onRefresh,
  onPaymentRecorded,
}: {
  restaurantId: string
  currency: string
  orders: Order[]
  payments: ManagerWorkspaceData['payments']
  confirmedPaidOrderIds: Set<string>
  refreshing: boolean
  onRefresh: () => void
  onPaymentRecorded: (message: string) => Promise<void>
}) {
  const unpaidOrders = orders.filter(
    (order) => !confirmedPaidOrderIds.has(order.id) && !['REJECTED', 'CANCELLED'].includes(order.status),
  )
  const [selectedOrderId, setSelectedOrderId] = useState(unpaidOrders[0]?.id ?? '')
  const [method, setMethod] = useState<TablesInsert<'payments'>['method']>('CASH')
  const [amount, setAmount] = useState(unpaidOrders[0] ? String(unpaidOrders[0].total) : '')
  const [reference, setReference] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    const first = unpaidOrders[0]
    if (!selectedOrderId && first) {
      setSelectedOrderId(first.id)
      setAmount(String(first.total))
    }
  }, [unpaidOrders, selectedOrderId])

  async function handleSubmit() {
    if (!selectedOrderId) return
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter a valid positive payment amount.')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      await recordPhysicalPayment(restaurantId, selectedOrderId, parsedAmount, method, reference)
      setReference('')
      await onPaymentRecorded('Physical payment recorded.')
    } catch (reason: unknown) {
      setFormError(reason instanceof Error ? reason.message : 'Unable to record payment.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SectionFrame
      eyebrow="PAYMENTS"
      title="Payment recording"
      description="Record cash, mobile money, or card payments against unpaid orders."
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <Segment className="manager-detail-card">
        <h3 style={{ marginTop: 0 }}>Record physical payment</h3>
        {unpaidOrders.length === 0 ? (
          <p style={{ margin: 0, color: '#6b7c74' }}>All active and completed orders have confirmed payments.</p>
        ) : (
          <Form onSubmit={() => void handleSubmit()} error={Boolean(formError)}>
            {formError && <Message error content={formError} />}
            <Form.Group widths="equal">
              <Form.Field required>
                <label>Order</label>
                <Select
                  fluid
                  value={selectedOrderId}
                  options={unpaidOrders.map((order) => ({
                    key: order.id,
                    value: order.id,
                    text: `${order.order_reference} (${money(order.total, currency)})`,
                  }))}
                  onChange={(_e, { value }) => {
                    const id = String(value ?? '')
                    setSelectedOrderId(id)
                    const match = unpaidOrders.find((o) => o.id === id)
                    if (match) setAmount(String(match.total))
                  }}
                />
              </Form.Field>
              <Form.Field required>
                <label>Method</label>
                <Select
                  fluid
                  value={method}
                  options={[
                    { key: 'CASH', value: 'CASH', text: 'Cash' },
                    { key: 'MOBILE_MONEY', value: 'MOBILE_MONEY', text: 'Mobile Money' },
                    { key: 'CARD', value: 'CARD', text: 'Card' },
                    { key: 'OTHER', value: 'OTHER', text: 'Other' },
                  ]}
                  onChange={(_e, { value }) => setMethod(value as TablesInsert<'payments'>['method'])}
                />
              </Form.Field>
              <Form.Input
                label="Amount"
                type="number"
                step="0.01"
                value={amount}
                onChange={(_e, { value }) => setAmount(value)}
              />
              <Form.Input
                label="Reference (optional)"
                placeholder="Receipt or MoMo ref"
                value={reference}
                onChange={(_e, { value }) => setReference(value)}
              />
            </Form.Group>
            <Button primary type="submit" loading={saving} disabled={saving}>
              Record payment
            </Button>
          </Form>
        )}
      </Segment>

      <Segment className="manager-detail-card manager-table-wrap">
        <h3 style={{ marginTop: 0 }}>Recent payments</h3>
        {payments.length === 0 ? (
          <EmptyState title="No payments yet" message="Confirmed and pending payments will appear here." />
        ) : (
          <Table basic="very" celled>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Order</Table.HeaderCell>
                <Table.HeaderCell>Method</Table.HeaderCell>
                <Table.HeaderCell>Amount</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell>Reference</Table.HeaderCell>
                <Table.HeaderCell>Date</Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {payments.map((payment) => {
                const order = orders.find((o) => o.id === payment.order_id)
                return (
                  <Table.Row key={payment.id}>
                    <Table.Cell>
                      {order ? (
                        <Link to={`/manager/orders/${order.id}`}>{order.order_reference}</Link>
                      ) : (
                        'Order'
                      )}
                    </Table.Cell>
                    <Table.Cell>{payment.method.replaceAll('_', ' ')}</Table.Cell>
                    <Table.Cell>{money(payment.amount, currency)}</Table.Cell>
                    <Table.Cell>{statusLabel(payment.status)}</Table.Cell>
                    <Table.Cell>{payment.provider_reference ?? '—'}</Table.Cell>
                    <Table.Cell>{new Date(payment.created_at).toLocaleString()}</Table.Cell>
                  </Table.Row>
                )
              })}
            </Table.Body>
          </Table>
        )}
      </Segment>
    </SectionFrame>
  )
}

function RecordPaymentModal({
  restaurantId,
  currency,
  order,
  onClose,
  onRecorded,
}: {
  restaurantId: string
  currency: string
  order: Order
  onClose: () => void
  onRecorded: () => Promise<void>
}) {
  const [method, setMethod] = useState<TablesInsert<'payments'>['method']>('CASH')
  const [amount, setAmount] = useState(String(order.total))
  const [reference, setReference] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSave() {
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid positive amount.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await recordPhysicalPayment(restaurantId, order.id, parsedAmount, method, reference)
      await onRecorded()
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Unable to record payment.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} size="tiny">
      <Modal.Header>Record payment · {order.order_reference}</Modal.Header>
      <Modal.Content>
        <p style={{ marginTop: 0, color: '#6b7c74' }}>Order total: {money(order.total, currency)}</p>
        <Form error={Boolean(error)}>
          {error && <Message error content={error} />}
          <Form.Field>
            <label>Payment method</label>
            <Select
              fluid
              value={method}
              options={[
                { key: 'CASH', value: 'CASH', text: 'Cash' },
                { key: 'MOBILE_MONEY', value: 'MOBILE_MONEY', text: 'Mobile Money' },
                { key: 'CARD', value: 'CARD', text: 'Card' },
                { key: 'OTHER', value: 'OTHER', text: 'Other' },
              ]}
              onChange={(_e, { value }) => setMethod(value as TablesInsert<'payments'>['method'])}
            />
          </Form.Field>
          <Form.Input
            label="Amount"
            type="number"
            step="0.01"
            value={amount}
            onChange={(_e, { value }) => setAmount(value)}
          />
          <Form.Input
            label="Reference (optional)"
            placeholder="Receipt or transaction ID"
            value={reference}
            onChange={(_e, { value }) => setReference(value)}
          />
        </Form>
      </Modal.Content>
      <Modal.Actions>
        <Button basic onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button primary loading={saving} disabled={saving} onClick={() => void handleSave()}>
          Confirm payment
        </Button>
      </Modal.Actions>
    </Modal>
  )
}

function CustomerLookupView({
  orders,
  currency,
  refreshing,
  onRefresh,
}: {
  orders: Order[]
  currency: string
  refreshing: boolean
  onRefresh: () => void
}) {
  const [query, setQuery] = useState('')
  const customers = useMemo(() => {
    const grouped = new Map<
      string,
      {
        key: string
        name: string
        phone: string
        count: number
        totalSpend: number
        lastOrderAt: string
        latestOrderId: string
        latestRef: string
      }
    >()
    for (const order of orders) {
      if (!order.customer_name && !order.customer_phone) continue
      const key = `${(order.customer_phone ?? '').trim()}|${(order.customer_name ?? '').trim().toLowerCase()}`
      const existing = grouped.get(key)
      const validSpend = ['REJECTED', 'CANCELLED'].includes(order.status) ? 0 : order.total
      if (!existing) {
        grouped.set(key, {
          key,
          name: order.customer_name ?? 'Guest',
          phone: order.customer_phone ?? '—',
          count: 1,
          totalSpend: validSpend,
          lastOrderAt: order.created_at,
          latestOrderId: order.id,
          latestRef: order.order_reference,
        })
      } else {
        existing.count += 1
        existing.totalSpend += validSpend
        if (order.created_at > existing.lastOrderAt) {
          existing.lastOrderAt = order.created_at
          existing.latestOrderId = order.id
          existing.latestRef = order.order_reference
        }
      }
    }
    const q = query.trim().toLowerCase()
    return Array.from(grouped.values()).filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.latestRef.toLowerCase().includes(q),
    )
  }, [orders, query])

  return (
    <SectionFrame
      eyebrow="GUEST DIRECTORY"
      title="Customer lookup"
      description="Look up repeat remote and dine-in guests by name, phone number, or recent order reference."
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <div className="manager-filter-bar">
        <Input
          icon="search"
          placeholder="Search name, phone, or order ref…"
          value={query}
          onChange={(_e, { value }) => setQuery(value)}
        />
      </div>
      {customers.length === 0 ? (
        <EmptyState
          title="No matching customers"
          message="Customer details from remote and named dine-in orders will appear here."
        />
      ) : (
        <Segment className="manager-detail-card manager-table-wrap">
          <Table basic="very" celled>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Customer</Table.HeaderCell>
                <Table.HeaderCell>Phone</Table.HeaderCell>
                <Table.HeaderCell>Orders</Table.HeaderCell>
                <Table.HeaderCell>Total spend</Table.HeaderCell>
                <Table.HeaderCell>Latest order</Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {customers.map((customer) => (
                <Table.Row key={customer.key}>
                  <Table.Cell>
                    <strong>{customer.name}</strong>
                  </Table.Cell>
                  <Table.Cell>{customer.phone}</Table.Cell>
                  <Table.Cell>{customer.count}</Table.Cell>
                  <Table.Cell>{money(customer.totalSpend, currency)}</Table.Cell>
                  <Table.Cell>
                    <Link to={`/manager/orders/${customer.latestOrderId}`}>{customer.latestRef}</Link>{' '}
                    <small style={{ color: '#78867f' }}>
                      ({new Date(customer.lastOrderAt).toLocaleDateString()})
                    </small>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </Segment>
      )}
    </SectionFrame>
  )
}

function ManagerReportsView({
  restaurantName,
  currency,
  orders,
  refreshing,
  onRefresh,
}: {
  restaurantName: string
  currency: string
  orders: Order[]
  refreshing: boolean
  onRefresh: () => void
}) {
  const completed = orders.filter((o) => o.status === 'SERVED' || o.status === 'COLLECTED')
  const totalSales = completed.reduce((sum, o) => sum + o.total, 0)

  function exportCsv() {
    const header = ['Reference', 'Type', 'Status', 'Customer', 'Total', 'Created At']
    const rows = orders.map((o) => [
      o.order_reference,
      o.order_type,
      o.status,
      o.customer_name ?? 'Guest',
      String(o.total),
      o.created_at,
    ])
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${restaurantName.toLowerCase().replaceAll(/\s+/g, '-')}-shift-orders.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <SectionFrame
      eyebrow="SHIFT REPORTS"
      title="Operations summary"
      description="Review completed order volume and export the shift ledger."
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <Segment className="manager-detail-card">
        <p style={{ marginTop: 0 }}>
          Completed orders: <strong>{completed.length}</strong> · Completed sales:{' '}
          <strong>{money(totalSales, currency)}</strong> · Total loaded orders:{' '}
          <strong>{orders.length}</strong>
        </p>
        <Button primary size="small" icon="download" content="Export orders CSV" onClick={exportCsv} />
      </Segment>
    </SectionFrame>
  )
}

function ManagerAccountView({
  restaurantName,
  refreshing,
  onRefresh,
}: {
  restaurantName: string
  refreshing: boolean
  onRefresh: () => void
}) {
  const { user } = useAuth()
  return (
    <SectionFrame
      eyebrow="MY ACCOUNT"
      title="Manager account"
      description={`Signed in to ${restaurantName} operations workspace.`}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <div className="manager-account-grid">
        <ProfileAvatarManager />
        <Segment className="manager-detail-card">
          <h3 style={{ marginTop: 0 }}>Account details</h3>
          <p style={{ margin: '0 0 6px' }}>
            <strong>Email:</strong> {user?.email ?? 'Unknown'}
          </p>
          <p style={{ margin: 0, color: '#6b7c74' }}>
            <strong>Workspace:</strong> {restaurantName}
          </p>
        </Segment>
      </div>
    </SectionFrame>
  )
}
