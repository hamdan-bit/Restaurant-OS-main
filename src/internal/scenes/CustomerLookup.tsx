import { useMemo, useState } from 'react'
import { Button, Stack, Typography } from '@mui/material'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { GridColDef } from '@mui/x-data-grid'
import type { Order } from '../../lib/data-services'
import { ActionButton } from '../components/ActionButton'
import RecordGrid from '../components/RecordGrid'
import { DetailDrawer } from '../components/WorkspaceOverlays'
import { MoneyCell, PageHeader, SearchFilter } from '../components/WorkspaceKit'

type Customer = {
  id: string
  name: string
  phone: string
  count: number
  orderValue: number
  date: Date
  latestOrderId: string
  latestRef: string
}

// The existing name-and-phone grouping and exclusion of closed rejected/cancelled
// values are preserved. These are order-derived groups, not verified identities.
function group(orders: Order[]): Customer[] {
  const grouped = new Map<string, Customer>()
  for (const order of orders) {
    if (!order.customer_name && !order.customer_phone) continue
    const id = (order.customer_phone ?? '').trim() + '|' + (order.customer_name ?? '').trim().toLowerCase()
    const value = ['REJECTED', 'CANCELLED'].includes(order.status) ? 0 : order.total
    const date = new Date(order.created_at)
    const existing = grouped.get(id)
    if (existing) {
      existing.count += 1
      existing.orderValue += value
      if (date > existing.date) {
        existing.date = date
        existing.latestOrderId = order.id
        existing.latestRef = order.order_reference
      }
    } else {
      grouped.set(id, { id, name: order.customer_name ?? 'Guest', phone: order.customer_phone ?? '-', count: 1, orderValue: value, date, latestOrderId: order.id, latestRef: order.order_reference })
    }
  }
  return [...grouped.values()]
}
function Summary({ row, currency }: { row: Customer; currency: string }) {
  return <Stack gap={1.5}>
    <Typography fontWeight={700}>{row.name}</Typography>
    <Typography variant="body2" color="text.secondary">{row.phone}</Typography>
    <Typography variant="body2">{row.count} loaded orders · <MoneyCell amount={row.orderValue} currency={currency} /></Typography>
    <Typography variant="body2" color="text.secondary">Latest order: {row.latestRef} · {row.date.toLocaleDateString()}</Typography>
    <Button component={Link} to={'/manager/orders/' + row.latestOrderId} variant="outlined" endIcon={<ArrowUpRight size={15} />}>Open latest order</Button>
  </Stack>
}
export default function CustomerLookup({ orders, currency, refreshing, onRefresh }: { orders: Order[]; currency: string; refreshing: boolean; onRefresh: () => void }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const customers = useMemo(() => group(orders), [orders])
  const term = query.trim().toLowerCase()
  const rows = customers.filter((row) => [row.name, row.phone, row.latestRef].some((v) => v.toLowerCase().includes(term)))
  const current = customers.find((row) => row.id === selected)
  const columns = useMemo<GridColDef<Customer>[]>(() => [
    { field: 'name', headerName: 'Customer', minWidth: 140, flex: 1.1, hideable: false },
    { field: 'phone', headerName: 'Phone', minWidth: 125, flex: 1 },
    { field: 'count', headerName: 'Orders', type: 'number', width: 82 },
    { field: 'orderValue', headerName: 'Order value', type: 'number', minWidth: 140, flex: 1, renderCell: ({ row }) => <MoneyCell amount={row.orderValue} currency={currency} /> },
    { field: 'latestRef', headerName: 'Latest order', minWidth: 120, flex: 1, renderCell: ({ row, tabIndex }) => <Link tabIndex={tabIndex} to={'/manager/orders/' + row.latestOrderId}>{row.latestRef}</Link> },
    { field: 'date', headerName: 'Latest date', type: 'date', minWidth: 115, flex: 0.8, valueFormatter: (date: Date) => date.toLocaleDateString() },
    { field: 'action', headerName: 'Action', width: 80, hideable: false, sortable: false, renderCell: ({ row, tabIndex }) => <Button size="small" tabIndex={tabIndex} aria-label={'View customer ' + row.name} onClick={() => setSelected(row.id)}>View</Button> },
  ], [currency])
  return <Stack gap={2.5} sx={{ minWidth: 0 }}>
    <PageHeader title="Customer lookup" subtitle="Groups by name and phone from the latest 150 orders. Order value excludes rejected and cancelled orders; it is not confirmed spending or lifetime history." actions={<ActionButton loading={refreshing} onClick={onRefresh} startIcon={<RefreshCw size={16} />}>Refresh</ActionButton>} />
    <RecordGrid<Customer> title="Customer lookup" rows={rows} columns={columns} loading={refreshing} hasRecords={customers.length > 0} clear={() => setQuery('')} filters={<SearchFilter label="Search name, phone or recent reference" value={query} onChange={setQuery} />} renderCard={(row) => <Summary row={row} currency={currency} />} mobileSort={[
      { label: 'Latest order', compare: (a,b) => b.date.getTime()-a.date.getTime() },
      { label: 'Customer name', compare: (a,b) => a.name.localeCompare(b.name) },
      { label: 'Most orders', compare: (a,b) => b.count-a.count },
      { label: 'Highest order value', compare: (a,b) => b.orderValue-a.orderValue },
    ]} />
    <DetailDrawer open={!!current} title="Customer summary" onClose={() => setSelected(null)}>{current && <Summary row={current} currency={currency} />}</DetailDrawer>
  </Stack>
}
