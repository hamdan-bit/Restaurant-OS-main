import type { Order } from '../../lib/data-services'
import type { Tables } from '../../lib/database.types'

export type Payment = Tables<'payments'>
export type Invoice = Tables<'subscription_invoices'>
export type Period = { from: string; to: string }
export const emptyPeriod: Period = { from: '', to: '' }

export function moneyValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && Number.isSafeInteger(Math.round(value * 100)) ? value : null
}

// The database stores numeric(12,2) amounts. Sum integer cents, reject missing/unsafe
// values instead of silently converting them to zero or mixing currencies.
export function sumAmounts(values: readonly unknown[]): number | null {
  let cents = 0
  for (const v of values) {
    const amount = moneyValue(v)
    if (amount === null) return null
    cents += Math.round(amount * 100)
    if (!Number.isSafeInteger(cents)) return null
  }
  return cents / 100
}

export function moneyText(value: number | null, currency: string): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable'
  return currency + ' ' + new Intl.NumberFormat('en-UG', { maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(value)
}

export function utcDay(value: string): string | null {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null
}

export function validPeriod(period: Period): boolean {
  const valid = (value: string) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value) && utcDay(value + 'T00:00:00Z') === value
  return valid(period.from) && valid(period.to) && (!period.from || !period.to || period.from <= period.to)
}

export function withinPeriod<T extends { created_at: string }>(rows: readonly T[], period: Period): T[] {
  if (!validPeriod(period)) return []
  if (!period.from && !period.to) return [...rows]
  return rows.filter(row => {
    const day = utcDay(row.created_at)
    return Boolean(day && (!period.from || day >= period.from) && (!period.to || day <= period.to))
  })
}

export function periodText<T extends { created_at: string }>(rows: readonly T[], period: Period): string {
  const days = rows.map(row => utcDay(row.created_at)).filter((day): day is string => Boolean(day)).sort()
  if (!validPeriod(period)) return 'Invalid period'
  return (period.from || days[0] || 'Earliest loaded') + ' to ' + (period.to || days.at(-1) || 'Latest loaded') + ' (UTC, created date)'
}

export function orderCoverage(order: Pick<Order, 'id' | 'total'>, payments: readonly Pick<Payment, 'order_id' | 'status' | 'amount'>[]) {
  const records = payments.filter(payment => payment.order_id === order.id)
  const confirmedRecords = records.filter(payment => payment.status === 'CONFIRMED')
  const confirmed = sumAmounts(confirmedRecords.map(payment => payment.amount))
  const total = moneyValue(order.total)
  const remaining = confirmed === null || total === null ? null : Math.max(0, Math.round((total - confirmed) * 100) / 100)
  const excess = confirmed === null || total === null ? null : Math.max(0, Math.round((confirmed - total) * 100) / 100)
  const label = confirmed === null || total === null ? 'Unavailable' : excess && excess > 0 ? 'Over recorded' :
    !confirmedRecords.length ? 'No confirmed record' : remaining && remaining > 0 ? 'Partial' : 'Confirmed coverage'
  return { total, confirmed, remaining, excess, label, records, confirmedRecords: confirmedRecords.length }
}

export function invoiceGroups(invoices: readonly Pick<Invoice,'currency'|'amount'|'status'>[]) {
  const groups = new Map<string, Array<Pick<Invoice,'currency'|'amount'|'status'>>>()
  for (const invoice of invoices) {
    const key = invoice.currency?.trim() || 'Currency unavailable'
    const list = groups.get(key) ?? []
    list.push(invoice)
    groups.set(key, list)
  }
  return [...groups].map(([currency, rows]) => ({
    currency, count: rows.length, recordedAmount: currency === 'Currency unavailable' ? null : sumAmounts(rows.map(row => row.amount)),
    markedPaid: currency === 'Currency unavailable' ? null : sumAmounts(rows.filter(row => row.status === 'PAID').map(row => row.amount)),
  }))
}

// Prevent text beginning with spreadsheet formula characters from executing on open.
export function csvCell(value: string | number | null | undefined) {
  const text = String(value ?? '')
  const safe = typeof value === 'string' && /^[\s]*[=+\-@\t\r\n]/.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}
