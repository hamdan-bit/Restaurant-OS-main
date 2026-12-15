import type { OwnerDashboardData } from '../../lib/data-services'

export type SampleOrder = Pick<OwnerDashboardData['orders'][number], 'id' | 'created_at' | 'status' | 'total' | 'order_type' | 'table_id'>
export type DayRange = { start: string; end: string }
export type SampleItem = { order_id: string; menu_item_id: string; item_name: string; quantity: number; line_total: number }
export type SamplePayment = { order_id: string; method: string; status: string }
export type NamedValue = { label: string; value: number }

const excluded = new Set(['CANCELLED', 'REJECTED'])
const completed = new Set(['SERVED', 'COLLECTED'])
const active = new Set(['RECEIVED', 'ACCEPTED', 'PREPARING', 'READY'])
const dayMs = 86_400_000

export function reportingZone(value?: string) {
  try { if (value) { new Intl.DateTimeFormat('en', { timeZone: value }).format(); return value } } catch { /* Invalid legacy setting. */ }
  return 'Africa/Kampala'
}

export function businessDay(value: string | Date, zone: string): string | null {
  const date = typeof value === 'string' ? new Date(value) : value
  if (!Number.isFinite(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: reportingZone(zone), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  const part = (key: string) => parts.find((p) => p.type === key)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function recentRange(today: string, days: number): DayRange {
  return { start: new Date(Date.parse(today + 'T00:00:00Z') - dayMs * (days - 1)).toISOString().slice(0, 10), end: today }
}

export function dateRangeValid(range: DayRange, today: string) {
  const start = Date.parse(range.start + 'T00:00:00Z'), end = Date.parse(range.end + 'T00:00:00Z')
  return Boolean(range.start && range.end && Number.isFinite(start) && Number.isFinite(end) && range.start <= range.end && range.end <= today && end - start <= 89 * dayMs)
}

export function summarizeOrders<T extends SampleOrder>(orders: readonly T[], range: DayRange, zone: string) {
  const selected = orders.filter((order) => {
    const day = businessDay(order.created_at, zone)
    return day !== null && day >= range.start && day <= range.end
  })
  const qualifying = selected.filter((order) => !excluded.has(order.status))
  const daily = new Map<string, { gross: number; orders: number; missing: number }>()
  for (const order of selected) {
    const day = businessDay(order.created_at, zone)!
    const row = daily.get(day) ?? { gross: 0, orders: 0, missing: 0 }
    row.orders++
    if (!excluded.has(order.status)) {
      if (typeof order.total === 'number' && Number.isFinite(order.total)) row.gross += order.total
      else row.missing++
    }
    daily.set(day, row)
  }
  const days = [...daily].sort(([a], [b]) => a.localeCompare(b)).map(([day, row]) => ({ day, ...row }))
  const missing = days.reduce((sum, d) => sum + d.missing, 0)
  return {
    selected, qualifying, days, missing,
    gross: days.reduce((sum, d) => sum + d.gross, 0),
    completed: selected.filter((order) => completed.has(order.status)).length,
    active: selected.filter((order) => active.has(order.status)).length,
    cancelled: selected.length - qualifying.length,
    linkedTables: new Set(selected.filter((order) => active.has(order.status) && order.order_type === 'DINE_IN' && order.table_id).map((order) => order.table_id)).size,
  }
}

export function summarizeItems(orders: readonly SampleOrder[], items: readonly SampleItem[], menu: readonly { id: string; category_id: string }[], categories: readonly { id: string; name: string }[]) {
  const validOrders = new Set(orders.filter((o) => !excluded.has(o.status)).map((o) => o.id))
  const servedOrders = new Set(orders.filter((o) => completed.has(o.status)).map((o) => o.id))
  const categoryNames = new Map(categories.map((c) => [c.id, c.name]))
  const itemCategories = new Map(menu.map((m) => [m.id, categoryNames.get(m.category_id) ?? 'Unknown category']))
  const byCategory = new Map<string, number>(), byItem = new Map<string, { label: string; value: number }>()
  let invalid = 0
  for (const item of items) {
    if (!validOrders.has(item.order_id)) continue
    if (!Number.isFinite(item.line_total) || !Number.isFinite(item.quantity) || item.quantity < 0) { invalid++; continue }
    const category = itemCategories.get(item.menu_item_id) ?? 'Unknown category'
    byCategory.set(category, (byCategory.get(category) ?? 0) + item.line_total)
    if (servedOrders.has(item.order_id)) {
      const current = byItem.get(item.menu_item_id) ?? { label: item.item_name || 'Unnamed item', value: 0 }
      current.value += item.quantity
      byItem.set(item.menu_item_id, current)
    }
  }
  const sorted = (values: NamedValue[]) => values.sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  return { categories: sorted([...byCategory].map(([label, value]) => ({ label, value }))), bestSellers: sorted([...byItem.values()]), invalid }
}

const paymentLabels: Record<string, string> = { CASH: 'Cash', MOBILE_MONEY: 'Mobile money', CARD: 'Card', OTHER: 'Other' }

export function summarizePayments(orders: readonly SampleOrder[], payments: readonly SamplePayment[]): NamedValue[] {
  const buckets = new Map<string, number>()
  for (const order of orders.filter((o) => !excluded.has(o.status))) {
    const records = payments.filter((p) => p.order_id === order.id)
    const confirmed = new Set(records.filter((p) => p.status === 'CONFIRMED').map((p) => paymentLabels[p.method] ?? 'Unknown method'))
    const label = records.some((p) => p.status === 'REFUNDED') ? 'Refund flagged' : confirmed.size > 1 ? 'Multiple methods' : [...confirmed][0] ?? 'No confirmed record'
    buckets.set(label, (buckets.get(label) ?? 0) + 1)
  }
  return [...buckets].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
}
