import { useMemo, useState, type ReactNode } from 'react'
import { Alert, Box, Button, Card, Divider, Stack, TextField, Typography } from '@mui/material'
import { Download } from 'lucide-react'
import type { GridColDef } from '@mui/x-data-grid'
import type { Order, OrderItem } from '../../lib/data-services'
import RecordGrid from '../components/RecordGrid'
import { DetailDrawer } from '../components/WorkspaceOverlays'
import { ChoiceFilter, SearchFilter, StatusChip } from '../components/WorkspaceKit'
import { AnalyticsEmpty, AnalyticsPanel, RevenueLine } from '../components/OwnerAnalyticsCharts'
import { csvCell, emptyPeriod, invoiceGroups, moneyText, moneyValue, orderCoverage, periodText, sumAmounts, utcDay, validPeriod, withinPeriod, type Invoice, type Payment, type Period } from '../data/financeSnapshot'
import './FinanceRecords.css'

const all = { value: 'ALL', label: 'All statuses' }
const options = (values: string[]) => [all, ...[...new Set(values)].sort().map(value => ({ value, label: display(value) }))]
function display(value: string) { return value.replaceAll('_', ' ').toLowerCase().replace(/^\w/, letter => letter.toUpperCase()) }
function dateValue(value: string | null) { if (!value) return null; const d = new Date(value); return Number.isFinite(d.getTime()) ? d : null }
function dateText(value: Date | null) { return value ? value.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'Unavailable' }
const dateSort = (a: Date | null, b: Date | null) => (b?.getTime() ?? -Number.MAX_VALUE) - (a?.getTime() ?? -Number.MAX_VALUE)
const amountSort = (a: number | null, b: number | null) => (b ?? -Number.MAX_VALUE) - (a ?? -Number.MAX_VALUE)
const statusBadge = (status: string) => <StatusChip label={display(status)} color={['CONFIRMED','PAID','SERVED','COLLECTED'].includes(status) ? 'success' : ['FAILED','REJECTED','CANCELLED','OVERDUE'].includes(status) ? 'error' : ['PENDING','PARTIAL'].includes(status) ? 'warning' : 'default'} />
const coverageBadge = (label: string) => <StatusChip label={label} color={label === 'Confirmed coverage' ? 'success' : label === 'Partial' || label === 'Over recorded' ? 'warning' : 'default'} />

function Amount({ value, currency }: { value: number | null; currency: string }) {
  return <Typography component="span" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{moneyText(value, currency)}</Typography>
}
function Fields({ fields }: { fields: Array<[string, ReactNode]> }) {
  return <Stack component="dl" gap={1} sx={{ m: 0 }} divider={<Divider />}>
    {fields.map(([label,value]) => <Stack key={label} direction="row" justifyContent="space-between" gap={1.5} flexWrap="wrap"><Typography component="dt" variant="body2" color="text.secondary">{label}</Typography><Typography component="dd" variant="body2" sx={{ m: 0, maxWidth: '100%', overflowWrap: 'anywhere', fontWeight: 600 }}>{value}</Typography></Stack>)}
  </Stack>
}
function Stats({ entries }: { entries: Array<[string, ReactNode]> }) {
  return <Box className="fp-metric-grid" sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2,minmax(0,1fr))', lg: 'repeat(3,minmax(0,1fr))' } }}>
    {entries.map(([label,value]) => <Card key={label} data-finance-stat={label} sx={{ p: 2, minWidth: 0 }}><Typography color="text.secondary" variant="body2">{label}</Typography><Typography fontSize={22} fontWeight={750} sx={{ overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>{value}</Typography></Card>)}
  </Box>
}
function PeriodControls<T extends { created_at: string }>({ period, setPeriod, rows, limit }: { period: Period; setPeriod: (p: Period) => void; rows: T[]; limit: number }) {
  return <Card sx={{ p: 2 }}><Stack gap={1.5}>
    <Typography fontWeight={700}>Reporting period</Typography>
    <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1.5}>
      <TextField label="From (UTC)" type="date" size="small" value={period.from} onChange={e => setPeriod({ ...period, from: e.target.value })} slotProps={{inputLabel:{shrink:true}}} sx={{ flex: '1 1 150px', minWidth: 0 }} />
      <TextField label="To (UTC)" type="date" size="small" value={period.to} onChange={e => setPeriod({ ...period, to: e.target.value })} slotProps={{inputLabel:{shrink:true}}} sx={{ flex: '1 1 150px', minWidth: 0 }} />
      <Button variant="outlined" onClick={() => setPeriod(emptyPeriod)}>All loaded records</Button>
    </Stack>
    {!validPeriod(period) ? <Alert severity="error">Select a valid date range.</Alert> : <Typography variant="body2" color="text.secondary">{periodText(rows,period)}. At most {limit} most recent records; not a complete account history.</Typography>}
    {rows.some(row => !utcDay(row.created_at)) && <Alert severity="warning">Some loaded rows have unavailable dates. Date filters exclude those rows.</Alert>}
  </Stack></Card>
}

type CoverageOrder = ReturnType<typeof orderCoverage>
function OrderDetails({ order, payments, currency, items }: { order: Order; payments: Payment[]; currency: string; items?: OrderItem[] }) {
  const coverage = orderCoverage(order,payments)
  return <Stack gap={1.5}>
    <Alert severity="info">Amounts are based on loaded records only, not verified settlement or an authoritative balance.</Alert>
    <Fields fields={[
      ['Order reference', order.order_reference], ['Order status', display(order.status)], ['Created', dateText(dateValue(order.created_at))],
      ['Subtotal', moneyText(moneyValue(order.subtotal),currency)], ['Order total',moneyText(coverage.total,currency)],
      ['Loaded confirmed amount',moneyText(coverage.confirmed,currency)], ['Remaining from loaded records',moneyText(coverage.remaining,currency)],
      ['Payment coverage',coverageBadge(coverage.label)], ['Excess confirmed',moneyText(coverage.excess,currency)],
    ]} />
    <Typography fontWeight={700}>Order items</Typography>
    {items === undefined ? <Typography variant="body2" color="text.secondary">Item-level records are not loaded by this workspace.</Typography> : items.length ? items.map(item => <Fields key={item.id} fields={[[item.item_name, item.quantity + ' × ' + moneyText(moneyValue(item.unit_price),currency)],['Line total',moneyText(moneyValue(item.line_total),currency)]]} />) : <Typography variant="body2" color="text.secondary">No loaded item records.</Typography>}
    <Typography fontWeight={700}>Linked loaded payment records</Typography>
    {payments.filter(p => p.order_id===order.id).map(p => <Fields key={p.id} fields={[[display(p.method),moneyText(moneyValue(p.amount),currency)],['Status',statusBadge(p.status)],['Reference',p.provider_reference || 'Not supplied'],['Recorded',dateText(dateValue(p.created_at))]]} />)}
    {!coverage.records.length && <Typography color="text.secondary" variant="body2">No matching payment records in this snapshot.</Typography>}
  </Stack>
}

type PaymentRow = { id: string; reference: string; orderRef: string; method: string; status: string; amount: number | null; date: Date | null; source: Payment }
export function PaymentLedger({ payments, orders, currency, limit, refreshing, orderItems }: { payments: Payment[]; orders: Order[]; currency: string; limit: number; refreshing: boolean; orderItems?: OrderItem[] }) {
  const [period,setPeriod] = useState<Period>(emptyPeriod)
  const [query,setQuery] = useState('')
  const [status,setStatus] = useState('ALL')
  const [selected,setSelected] = useState<string|null>(null)
  const periodRows = withinPeriod(payments,period)
  const orderMap = new Map(orders.map(order => [order.id,order]))
  const rows: PaymentRow[] = periodRows.map(p => ({id:p.id,reference:p.provider_reference || 'Not supplied',orderRef:orderMap.get(p.order_id)?.order_reference || 'Order not loaded',method:display(p.method),status:p.status,amount:moneyValue(p.amount),date:dateValue(p.created_at),source:p}))
    .filter(p => (status==='ALL'||p.status===status) && [p.reference,p.orderRef,p.method].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())))
  const confirmed = periodRows.filter(p=>p.status==='CONFIRMED')
  const pending = periodRows.filter(p=>p.status==='PENDING')
  const partial = orders.filter(o=>orderCoverage(o,payments).label==='Partial').length
  const over = orders.filter(o=>orderCoverage(o,payments).label==='Over recorded').length
  const current = rows.find(row=>row.id===selected)
  const columns = useMemo<GridColDef<PaymentRow>[]>(()=>[
    { field:'orderRef',headerName:'Order reference',minWidth:130,flex:1.1,hideable:false },
    { field:'reference',headerName:'Payment reference',minWidth:140,flex:1.2 },
    { field:'method',headerName:'Method',width:125 },
    { field:'amount',headerName:'Recorded amount',type:'number',minWidth:145,flex:1,renderCell:({row})=><Amount value={row.amount} currency={currency}/> },
    { field:'status',headerName:'Status',minWidth:125,renderCell:({row})=>statusBadge(row.status) },
    { field:'date',headerName:'Recorded (UTC)',type:'dateTime',minWidth:165,flex:1,valueFormatter:(date:Date|null)=>dateText(date) },
    { field:'details',headerName:'Action',width:85,sortable:false,hideable:false,renderCell:({row,tabIndex})=><Button tabIndex={tabIndex} size="small" aria-label={'View payment '+row.reference} onClick={()=>setSelected(row.id)}>View</Button> },
  ],[currency])
  const summary = (row:PaymentRow) => <Stack gap={1.5}><Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap"><Typography fontWeight={750}>{row.orderRef}</Typography>{statusBadge(row.status)}</Stack><Fields fields={[[ 'Reference',row.reference],['Method',row.method],['Amount',<Amount value={row.amount} currency={currency}/>],['Recorded',dateText(row.date)]]}/><Button variant="outlined" onClick={()=>setSelected(row.id)}>View payment</Button></Stack>
  return <Stack className="ui009-finance" gap={2}>
    <Typography component="h2" variant="h2">Customer payment ledger</Typography>
    <Typography variant="body2" color="text.secondary">Restaurant transactions only. Currency follows the current restaurant setting ({currency}); individual payments do not store historical currency.</Typography>
    <PeriodControls period={period} setPeriod={setPeriod} rows={periodRows} limit={limit}/>
    {validPeriod(period)&&<Stats entries={[
      ['Confirmed records',confirmed.length],['Loaded confirmed amount',moneyText(sumAmounts(confirmed.map(p=>p.amount)),currency)],['Loaded pending amount',moneyText(sumAmounts(pending.map(p=>p.amount)),currency)],
    ]}/>}
    {(partial>0||over>0)&&<Alert severity="warning">{partial} partially covered, {over} over-recorded orders in loaded order/payment records. The existing recording workflow treats any confirmed payment as ineligible for another recording; these flags are not verified balances.</Alert>}
    <RecordGrid<PaymentRow> title="Customer payments" rows={rows} columns={columns} loading={refreshing} hasRecords={payments.length>0} clear={()=>{setQuery('');setStatus('ALL');setPeriod(emptyPeriod)}} filters={<><SearchFilter label="Search order or payment reference" value={query} onChange={setQuery}/><ChoiceFilter label="Payment status" value={status} onChange={setStatus} options={options(['CONFIRMED','PENDING','FAILED','REFUNDED',...payments.map(p=>p.status)])}/></>} renderCard={summary} mobileSort={[{label:'Newest first',compare:(a,b)=>dateSort(a.date,b.date)},{label:'Highest amount',compare:(a,b)=>amountSort(a.amount,b.amount)},{label:'Lowest amount',compare:(a,b)=>amountSort(b.amount,a.amount)}]}/>
    <DetailDrawer open={!!current} title="Payment record" onClose={()=>setSelected(null)}>{current&&<Stack gap={2}><Fields fields={[[ 'Order reference',current.orderRef],['Payment reference',current.reference],['Status',statusBadge(current.status)],['Method',current.method],['Recorded amount',moneyText(current.amount,currency)],['Recorded',dateText(current.date)],['Confirmed at',dateText(dateValue(current.source.confirmed_at))]]}/>{orderMap.has(current.source.order_id)?<OrderDetails order={orderMap.get(current.source.order_id)!} currency={currency} payments={payments} items={orderItems?.filter(i=>i.order_id===current.source.order_id)}/>:<Alert severity="info">The associated order is outside the loaded order records.</Alert>}</Stack>}</DetailDrawer>
  </Stack>
}

type OrderRow = { id:string; reference:string; status:string; total:number|null; confirmed:number|null; remaining:number|null; coverage:CoverageOrder['label']; date:Date|null; source:Order }
export function OrderReport({ orders, payments, currency, restaurantName, limit, refreshing }: { orders:Order[];payments:Payment[];currency:string;restaurantName:string;limit:number;refreshing:boolean }) {
  const [period,setPeriod]=useState<Period>(emptyPeriod)
  const [query,setQuery]=useState('')
  const [status,setStatus]=useState('ALL')
  const [selected,setSelected]=useState<string|null>(null)
  const periodRows=withinPeriod(orders,period)
  const completed=periodRows.filter(o=>['SERVED','COLLECTED'].includes(o.status))
  const total=sumAmounts(completed.map(o=>o.total))
  const daily=new Map<string,{day:string;gross:number;orders:number;missing:number}>()
  for(const order of completed){
    const day=utcDay(order.created_at);if(!day)continue
    const row=daily.get(day)??{day,gross:0,orders:0,missing:0}
    row.orders++
    const value=moneyValue(order.total)
    if(value===null)row.missing++;else row.gross=Math.round((row.gross+value)*100)/100
    daily.set(day,row)
  }
  const days=[...daily.values()].sort((a,b)=>a.day.localeCompare(b.day))
  const chartEnd=days.at(-1)?.day
  const chartStart=chartEnd?new Date(Date.parse(chartEnd+'T00:00:00Z')-13*86400000).toISOString().slice(0,10):undefined
  const chartDays=chartStart?days.filter(d=>d.day>=chartStart):[]
  const rows:OrderRow[]=periodRows.map(o=>{
    const coverage=orderCoverage(o,payments)
    return {id:o.id,reference:o.order_reference,status:o.status,total:coverage.total,confirmed:coverage.confirmed,remaining:coverage.remaining,coverage:coverage.label,date:dateValue(o.created_at),source:o}
  }).filter(o=>(status==='ALL'||o.status===status)&&[o.reference,o.source.customer_name??''].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())))
  const current=rows.find(row=>row.id===selected)
  const columns=useMemo<GridColDef<OrderRow>[]>(()=>[
    {field:'reference',headerName:'Order reference',minWidth:128,flex:1.1,hideable:false},
    {field:'status',headerName:'Order status',width:122,renderCell:({row})=>statusBadge(row.status)},
    {field:'total',headerName:'Order total',type:'number',minWidth:135,flex:1,renderCell:({row})=><Amount value={row.total} currency={currency}/>},
    {field:'confirmed',headerName:'Loaded confirmed',type:'number',minWidth:145,flex:1,renderCell:({row})=><Amount value={row.confirmed} currency={currency}/>},
    {field:'remaining',headerName:'Loaded remaining',type:'number',minWidth:145,flex:1,renderCell:({row})=><Amount value={row.remaining} currency={currency}/>},
    {field:'coverage',headerName:'Coverage',minWidth:175,flex:1.2,renderCell:({row})=>coverageBadge(row.coverage)},
    {field:'date',headerName:'Created (UTC)',minWidth:165,type:'dateTime',valueFormatter:(date:Date|null)=>dateText(date)},
    {field:'action',headerName:'Action',width:80,sortable:false,hideable:false,renderCell:({row,tabIndex})=><Button size="small" tabIndex={tabIndex} aria-label={'View order '+row.reference} onClick={()=>setSelected(row.id)}>View</Button>},
  ],[currency])
  const exportCsv=()=>{
    const content=[['Order reference','Created at','Order type','Customer','Status','Subtotal','Total','Currency'],...periodRows.map(o=>[o.order_reference,o.created_at,o.order_type,o.customer_name??'',o.status,o.subtotal,o.total,currency])].map(row=>row.map(csvCell).join(',')).join('\r\n')
    const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8;'}))
    const link=document.createElement('a');link.href=url;link.download=restaurantName.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-sales-report.csv';link.click();URL.revokeObjectURL(url)
  }
  const statusCounts=Object.entries(periodRows.reduce<Record<string,number>>((counts,o)=>{counts[o.status]=(counts[o.status]??0)+1;return counts},{}))
  return <Stack className="ui009-finance" gap={2.5}>
    <Typography variant="body2" color="text.secondary">Completed order totals retain the existing served/collected definition. They are not collected revenue. Currency: current restaurant setting ({currency}); payment coverage uses all loaded matching payment records, independently of the order date filter.</Typography>
    <PeriodControls period={period} setPeriod={setPeriod} rows={periodRows} limit={limit}/>
    {validPeriod(period)&&<Stats entries={[[ 'Completed orders',completed.length],['Completed order value',moneyText(total,currency)],['Average completed order',moneyText(total===null?null:completed.length?total/completed.length:0,currency)]]}/>}
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'minmax(0,1fr)',lg:'minmax(0,2fr) minmax(0,1fr)'},gap:2}}>
      <AnalyticsPanel title="Daily completed order value" description={chartStart&&chartEnd?'Most recent 14 calendar days ending '+chartEnd+' (UTC, within selected loaded orders). Missing dates are unavailable.':'No completed dated orders in this selection.'}>
        {chartStart&&chartEnd?<RevenueLine days={chartDays} range={{start:chartStart,end:chartEnd}} currency={currency}/>:<AnalyticsEmpty>No completed orders to chart.</AnalyticsEmpty>}
      </AnalyticsPanel>
      <AnalyticsPanel title="Order status breakdown" description="All loaded orders in the selected date period.">
        {statusCounts.length?<Stack divider={<Divider/>} gap={1.25}>{statusCounts.map(([name,count])=><Stack key={name} direction="row" justifyContent="space-between" alignItems="center">{statusBadge(name)}<Typography fontWeight={700}>{count}</Typography></Stack>)}</Stack>:<AnalyticsEmpty>No orders in this selection.</AnalyticsEmpty>}
      </AnalyticsPanel>
    </Box>
    <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}><Typography component="h2" variant="h2">Order ledger</Typography><Button variant="outlined" onClick={exportCsv} disabled={!validPeriod(period)||!periodRows.length} startIcon={<Download size={16}/>}>Download CSV ({periodRows.length} period orders)</Button></Stack>
    <RecordGrid<OrderRow> title="Order ledger" rows={rows} columns={columns} loading={refreshing} hasRecords={orders.length>0} clear={()=>{setQuery('');setStatus('ALL');setPeriod(emptyPeriod)}} filters={<><SearchFilter label="Search order reference or customer" value={query} onChange={setQuery}/><ChoiceFilter label="Order status" value={status} onChange={setStatus} options={options(orders.map(o=>o.status))}/></>} mobileSort={[{label:'Newest first',compare:(a,b)=>dateSort(a.date,b.date)},{label:'Highest order total',compare:(a,b)=>amountSort(a.total,b.total)}]} renderCard={row=><Stack gap={1.5}><Typography fontWeight={750}>{row.reference}</Typography><Stack direction="row" gap={1} flexWrap="wrap">{statusBadge(row.status)}{coverageBadge(row.coverage)}</Stack><Fields fields={[[ 'Order total',moneyText(row.total,currency)],['Loaded confirmed',moneyText(row.confirmed,currency)],['Loaded remaining',moneyText(row.remaining,currency)],['Created',dateText(row.date)]]}/><Button variant="outlined" onClick={()=>setSelected(row.id)}>View order</Button></Stack>}/>
    <DetailDrawer title="Order and payment details" open={!!current} onClose={()=>setSelected(null)}>{current&&<OrderDetails order={current.source} payments={payments} currency={currency}/>}</DetailDrawer>
  </Stack>
}

type InvoiceRow = {id:string;reference:string;currency:string;amount:number|null;status:string;issued:Date|null;due:Date|null;paid:Date|null;source:Invoice}
export function InvoiceLedger({ invoices, refreshing }: { invoices:Invoice[];refreshing:boolean }) {
  const [period,setPeriod]=useState<Period>(emptyPeriod)
  const [query,setQuery]=useState('')
  const [status,setStatus]=useState('ALL')
  const [currency,setCurrency]=useState('ALL')
  const [selected,setSelected]=useState<string|null>(null)
  const periodRows=withinPeriod(invoices,period)
  const currencies=[...new Set(invoices.map(i=>i.currency||'Currency unavailable'))].sort()
  const rows:InvoiceRow[]=periodRows.map(i=>({id:i.id,reference:i.provider_reference||i.id,currency:i.currency||'Currency unavailable',amount:moneyValue(i.amount),status:i.status,issued:dateValue(i.created_at),due:dateValue(i.due_at),paid:dateValue(i.paid_at),source:i})).filter(i=>(status==='ALL'||i.status===status)&&(currency==='ALL'||i.currency===currency)&&i.reference.toLowerCase().includes(query.trim().toLowerCase()))
  const current=rows.find(i=>i.id===selected)
  const canSortAmount=currencies.length<2||currency!=='ALL'
  const columns=useMemo<GridColDef<InvoiceRow>[]>(()=>[
    {field:'reference',headerName:'Invoice reference',minWidth:160,flex:1.2,hideable:false},
    {field:'currency',headerName:'Currency',width:100},
    {field:'amount',headerName:'Invoice amount',type:'number',minWidth:150,flex:1,sortable:canSortAmount,renderCell:({row})=><Amount value={row.amount} currency={row.currency}/>},
    {field:'status',headerName:'Recorded status',width:140,renderCell:({row})=>statusBadge(row.status)},
    {field:'issued',headerName:'Issued (UTC)',type:'dateTime',minWidth:160,valueFormatter:(d:Date|null)=>dateText(d)},
    {field:'due',headerName:'Due (UTC)',type:'dateTime',minWidth:160,valueFormatter:(d:Date|null)=>dateText(d)},
    {field:'paid',headerName:'Recorded paid at',type:'dateTime',minWidth:160,valueFormatter:(d:Date|null)=>dateText(d)},
    {field:'action',headerName:'Action',width:85,hideable:false,sortable:false,renderCell:({row,tabIndex})=><Button size="small" tabIndex={tabIndex} aria-label={'View invoice '+row.reference} onClick={()=>setSelected(row.id)}>View</Button>},
  ],[canSortAmount])
  const fields=(row:InvoiceRow):Array<[string,ReactNode]>=>[['Reference',row.reference],['Invoice amount',moneyText(row.amount,row.currency)],['Recorded status',statusBadge(row.status)],['Issued',dateText(row.issued)],['Due',dateText(row.due)],['Recorded paid at',dateText(row.paid)]]
  return <Stack className="ui009-finance" gap={2}>
    <Typography component="h2" variant="h2">FairPrice subscription invoices</Typography>
    <Alert severity="warning">Invoices are subscription records only. Recorded PAID status and paid date do not establish provider settlement. Existing self-service plan changes create a PAID invoice without independent provider verification.</Alert>
    <PeriodControls period={period} setPeriod={setPeriod} rows={periodRows} limit={20}/>
    {validPeriod(period)&&invoiceGroups(periodRows).map(group=><Stats key={group.currency} entries={[[group.currency+' invoice records',group.count],[group.currency+' recorded invoice amount',moneyText(group.recordedAmount,group.currency)],[group.currency+' marked PAID amount',moneyText(group.markedPaid,group.currency)]]}/>)}
    <Typography variant="body2" color="text.secondary">Amounts retain each invoice's supplied currency. Select a currency to sort by amount; no cross-currency totals or conversion.</Typography>
    <RecordGrid<InvoiceRow> title="Subscription invoices" rows={rows} columns={columns} loading={refreshing} hasRecords={invoices.length>0} clear={()=>{setQuery('');setStatus('ALL');setCurrency('ALL');setPeriod(emptyPeriod)}} filters={<><SearchFilter label="Search invoice reference" value={query} onChange={setQuery}/><ChoiceFilter label="Invoice status" value={status} onChange={setStatus} options={options(invoices.map(i=>i.status))}/><ChoiceFilter label="Currency" value={currency} onChange={setCurrency} options={[{value:'ALL',label:'All currencies'},...currencies.map(c=>({value:c,label:c}))]}/></>} renderCard={row=><Stack gap={1.5}><Typography fontWeight={750}>{row.reference}</Typography><Fields fields={fields(row).slice(1)}/><Button variant="outlined" onClick={()=>setSelected(row.id)}>View invoice</Button></Stack>} mobileSort={[{label:'Newest first',compare:(a,b)=>dateSort(a.issued,b.issued)},{label:'Currency then highest amount',compare:(a,b)=>a.currency.localeCompare(b.currency)||amountSort(a.amount,b.amount)}]}/>
    <DetailDrawer title="Subscription invoice record" open={!!current} onClose={()=>setSelected(null)}>{current&&<Stack gap={2}><Fields fields={fields(current)}/><Alert severity="info">This is the supplied billing record, not a receipt or independent proof of settlement. Invoice line items and paid amount are not supplied by this contract.</Alert></Stack>}</DetailDrawer>
  </Stack>
}
