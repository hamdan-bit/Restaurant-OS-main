import { useMemo, useState } from 'react'
import { Box, Button, Stack, Typography } from '@mui/material'
import { CheckCheck, ListChecks, RefreshCw, CircleSlash, ArrowUpRight } from 'lucide-react'
import type { GridColDef } from '@mui/x-data-grid'
import { Link } from 'react-router-dom'
import type { Order } from '../../lib/data-services'
import { ActionButton } from '../components/ActionButton'
import RecordGrid from '../components/RecordGrid'
import { DetailDrawer } from '../components/WorkspaceOverlays'
import {
  ChoiceFilter,
  Metric,
  MoneyCell,
  PageHeader,
  SearchFilter,
  StatusChip,
} from '../components/WorkspaceKit'

const states = ['SERVED', 'COLLECTED', 'REJECTED', 'CANCELLED']
const label = (value: string) => value[0] + value.slice(1).toLowerCase()
const closed = (status: string) => status === 'REJECTED' || status === 'CANCELLED'
const options = [
  { value: 'ALL', label: 'All statuses' },
  ...states.map((value) => ({ value, label: label(value) })),
]

interface Props {
  orders: Order[]
  currency: string
  locationFor: (order: Order) => string
  paid: Set<string>
  refreshing: boolean
  onRefresh: () => void
}
type Row = {
  id: string
  reference: string
  context: string
  status: string
  payment: string
  total: number | null
  date: Date
}
function Badge({ row }: { row: Row }) {
  return <StatusChip label={label(row.status)} color={closed(row.status) ? 'error' : 'success'} />
}
function Summary({ row, currency }: { row: Row; currency: string }) {
  return (
    <Stack gap={1.5}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
        <Typography fontWeight={700}>{row.reference}</Typography>
        <Badge row={row} />
      </Stack>
      <Stack component="dl" gap={1} sx={{ m: 0 }}>
        {Object.entries({
          Context: row.context,
          Date: row.date.toLocaleString(),
          Payment: row.payment,
          Total: <MoneyCell amount={row.total} currency={currency} />,
        }).map(([name, value]) => (
          <Stack key={name} direction="row" gap={2} justifyContent="space-between">
            <Typography component="dt" variant="body2" color="text.secondary">
              {name}
            </Typography>
            <Typography component="dd" variant="body2" textAlign="right">
              {value}
            </Typography>
          </Stack>
        ))}
      </Stack>
      <Button
        component={Link}
        to={'/manager/orders/' + row.id}
        variant="outlined"
        endIcon={<ArrowUpRight size={15} />}
      >
        Open order
      </Button>
    </Stack>
  )
}

export default function OrderHistory({
  orders,
  currency,
  locationFor,
  paid,
  refreshing,
  onRefresh,
}: Props) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('ALL')
  const [payment, setPayment] = useState('ALL')
  const [selected, setSelected] = useState<string | null>(null)
  const history = orders.filter((order) => states.includes(order.status))
  const term = query.trim().toLowerCase()
  const rows = history
    .filter(
      (o) =>
        (status === 'ALL' || status === o.status) &&
        (payment === 'ALL' || payment === (paid.has(o.id) ? 'PAID' : 'UNCONFIRMED')) &&
        [o.order_reference, o.customer_name, o.customer_phone].some((v) =>
          v?.toLowerCase().includes(term),
        ),
    )
    .map((o) => ({
      id: o.id,
      reference: o.order_reference,
      context: locationFor(o),
      status: o.status,
      payment: paid.has(o.id) ? 'Paid' : 'Unpaid',
      total: o.total,
      date: new Date(o.created_at),
    }))
  const current = rows.find((row) => row.id === selected)
  const completed = history.filter((o) => !closed(o.status)).length
  const columns = useMemo<GridColDef<Row>[]>(
    () => [
      {
        field: 'reference',
        headerName: 'Reference',
        hideable: false,
        minWidth: 110,
        flex: 1,
        renderCell: ({ row, tabIndex }) => (
          <Link
            style={{ color: 'var(--accent)', fontWeight: 700 }}
            tabIndex={tabIndex}
            to={'/manager/orders/' + row.id}
          >
            {row.reference}
          </Link>
        ),
      },
      { field: 'context', headerName: 'Context', minWidth: 115, flex: 1.3 },
      {
        field: 'status',
        headerName: 'Status',
        width: 113,
        renderCell: ({ row }) => <Badge row={row} />,
      },
      { field: 'payment', headerName: 'Payment', width: 104 },
      {
        field: 'total',
        headerName: 'Total',
        minWidth: 128,
        flex: 1,
        type: 'number',
        renderCell: ({ row }) => <MoneyCell amount={row.total} currency={currency} />,
      },
      {
        field: 'date',
        headerName: 'Date',
        type: 'dateTime',
        minWidth: 135,
        flex: 1.45,
        valueFormatter: (date: Date) =>
          date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
      },
      {
        field: 'details',
        headerName: 'Action',
        width: 92,
        hideable: false,
        sortable: false,
        renderCell: ({ row, tabIndex }) => (
          <Button
            size="small"
            tabIndex={tabIndex}
            aria-label={'View ' + row.reference}
            onClick={() => setSelected(row.id)}
          >
            View
          </Button>
        ),
      },
    ],
    [currency],
  )
  return (
    <Stack gap={2.5} sx={{ minWidth: 0 }}>
      <PageHeader
        title="Order history"
        subtitle="Closed orders among the latest 150 restaurant orders. Paid means a confirmed payment was found among loaded payment records."
        actions={
          <ActionButton
            loading={refreshing}
            loadingPosition="start"
            loadingIndicator={<RefreshCw aria-hidden size={16} className="fp-spinning" />}
            onClick={onRefresh}
            startIcon={<RefreshCw size={16} />}
          >
            Refresh
          </ActionButton>
        }
      />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(3,minmax(0,1fr))' },
          gap: { xs: 0.75, sm: 1.5 },
        }}
      >
        <Metric icon={<ListChecks size={20} />} label="History" value={history.length} />
        <Metric icon={<CheckCheck size={20} />} label="Served or collected" value={completed} />
        <Metric
          icon={<CircleSlash size={20} />}
          label="Rejected or cancelled"
          value={history.length - completed}
        />
      </Box>
      <RecordGrid<Row>
        title="Order history"
        mobileSort={[
          { label: 'Newest first', compare: (a, b) => b.date.getTime() - a.date.getTime() },
          { label: 'Oldest first', compare: (a, b) => a.date.getTime() - b.date.getTime() },
          {
            label: 'Highest total',
            compare: (a, b) => (b.total ?? -Infinity) - (a.total ?? -Infinity),
          },
          {
            label: 'Lowest total',
            compare: (a, b) => (a.total ?? Infinity) - (b.total ?? Infinity),
          },
        ]}
        rows={rows}
        columns={columns}
        loading={refreshing}
        hasRecords={!!history.length}
        clear={() => {
          setQuery('')
          setStatus('ALL')
          setPayment('ALL')
        }}
        filters={
          <>
            <SearchFilter
              label="Search reference, customer or phone"
              value={query}
              onChange={setQuery}
            />
            <ChoiceFilter label="Status" value={status} options={options} onChange={setStatus} />
            <ChoiceFilter label="Payment" value={payment} onChange={setPayment} options={[{ value: 'ALL', label: 'All payments' }, { value: 'PAID', label: 'Paid' }, { value: 'UNCONFIRMED', label: 'Unpaid' }]} />
          </>
        }
        renderCard={(row) => <Summary row={row} currency={currency} />}
      />
      <DetailDrawer open={!!current} title="Order summary" onClose={() => setSelected(null)}>
        {current && <Summary row={current} currency={currency} />}
      </DetailDrawer>
    </Stack>
  )
}
