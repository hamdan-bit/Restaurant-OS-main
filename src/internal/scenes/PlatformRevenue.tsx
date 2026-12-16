import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Alert, Box, Button, Card, Checkbox, FormControlLabel, FormGroup, Stack, TextField, Typography } from '@mui/material'
import type { GridColDef } from '@mui/x-data-grid'
import { Link } from 'react-router-dom'
import { ActionButton } from '../components/ActionButton'
import { ConfirmDialog, DetailDrawer } from '../components/WorkspaceOverlays'
import { saveSubscriptionPlan, type PlatformPlanInput } from '../../lib/data-services'
import { moneyValue } from '../data/financeSnapshot'
import { isCurrentSubscription, platformInvoiceGroups, platformSummary } from '../data/platformSnapshot'
import { Badge, CardRecord, currencyText, dateText, Empty, ExportActions, Fields, Metrics, PlainText, PlatformHeader, SearchGrid, statusOptions, titleCase, type SceneProps } from './PlatformCommon'

type Plan=SceneProps['data']['plans'][number]
const codes=['digital_menu','qr_dine_in_ordering','remote_ordering','sales_reports','advanced_reports','manager_accounts','csv_export']
const defaultFeatures=['digital_menu','qr_dine_in_ordering','sales_reports','manager_accounts']
function featureLabel(code:string,limit:number|null){
  const names:Record<string,string>={digital_menu:'Digital menu',qr_dine_in_ordering:'QR dine-in ordering',remote_ordering:'Remote ordering',sales_reports:'Sales reports',advanced_reports:'Advanced reports',manager_accounts:'Manager accounts',csv_export:'CSV exports'}
  return (names[code]??titleCase(code))+(limit===null?'':' (up to '+limit+')')
}
export function Plans(props:SceneProps){
  const {data}=props
  const [period,setPeriod]=useState<'monthly'|'annual'>('monthly')
  const [editing,setEditing]=useState<Plan|null|undefined>()
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PlatformHeader title="Subscription plans" description="Manage existing subscription pricing and available features." refreshing={props.refreshing} onRefresh={props.onRefresh} actions={<ActionButton disabled={props.stale||props.refreshing} onClick={()=>setEditing(null)}>New plan</ActionButton>}/>
    <Stack direction="row" gap={1} role="group" aria-label="Billing period">{(['monthly','annual'] as const).map(p=><Button key={p} aria-pressed={period===p} variant={period===p?'contained':'outlined'} onClick={()=>setPeriod(p)}>{titleCase(p)}</Button>)}</Stack>
    <Box sx={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,255px),1fr))',gap:2}}>
      {data.plans.map(p=>{
        const count=new Set(data.subscriptions.filter(s=>s.plan_id===p.id&&isCurrentSubscription(s.status)).map(s=>s.restaurant_id)).size
        return <Card key={p.id} component="article" sx={{p:2.5,minWidth:0,display:'flex',flexDirection:'column',gap:1.4}}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap"><Badge status={p.is_active?'ACTIVE':'SUSPENDED'}/><Typography variant="body2" color="text.secondary">{count} current loaded tenants</Typography></Stack>
          <Typography component="h2" variant="h2" sx={{overflowWrap:'anywhere'}}>{p.name}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{overflowWrap:'anywhere'}}>{p.description??'No description provided.'}</Typography>
          <Typography fontSize={24} fontWeight={750} sx={{overflowWrap:'anywhere'}}>{currencyText(moneyValue(period==='monthly'?p.monthly_price:p.annual_price))} <Typography component="span" variant="body2" color="text.secondary">/{period==='monthly'?'month':'year'}</Typography></Typography>
          <Box component="ul" sx={{pl:2,m:0}}>{data.planEntitlements.filter(f=>f.plan_id===p.id&&f.enabled).slice(0,4).map(f=><Typography component="li" variant="body2" key={f.feature_code}>{featureLabel(f.feature_code,f.limit_value)}</Typography>)}</Box>
          {!data.planEntitlements.some(f=>f.plan_id===p.id&&f.enabled)&&<Typography variant="body2" color="text.secondary">No enabled features configured.</Typography>}
          <Button variant="outlined" disabled={props.stale||props.refreshing} sx={{mt:'auto'}} onClick={()=>setEditing(p)}>Edit plan</Button>
        </Card>
      })}
      {!data.plans.length&&<Empty>No subscription plans returned.</Empty>}
    </Box>
    {editing!==undefined&&<PlanEditor key={editing?.id??'new'} {...props} plan={editing} initialFeatures={editing?data.planEntitlements.filter(f=>f.plan_id===editing.id&&f.enabled).map(f=>f.feature_code):defaultFeatures} close={()=>setEditing(undefined)}/>}
  </Stack>
}
function PlanEditor({plan,initialFeatures,stale,refreshing,onSaved,close}:SceneProps&{plan:Plan|null;initialFeatures:string[];close:()=>void}){
  const [name,setName]=useState(plan?.name??'')
  const [description,setDescription]=useState(plan?.description??'')
  const [monthly,setMonthly]=useState(String(plan?.monthly_price??0))
  const [annual,setAnnual]=useState(String(plan?.annual_price??0))
  const [active,setActive]=useState(plan?.is_active??true)
  const [features,setFeatures]=useState(initialFeatures)
  const [confirm,setConfirm]=useState(false)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState<string|null>(null)
  const pending=useRef(false)
  const locked=saving||stale||refreshing
  function prepare(e:FormEvent){e.preventDefault();if(!locked)setConfirm(true)}
  async function save(){
    if(locked||pending.current||!confirm)return
    const input:PlatformPlanInput={name:name.trim(),description:description.trim()||null,monthly_price:Number(monthly),annual_price:Number(annual),is_active:active}
    setConfirm(false);setError(null)
    if(!input.name||!Number.isFinite(input.monthly_price)||!Number.isFinite(input.annual_price)||input.monthly_price<0||input.annual_price<0){setError('Enter a plan name and valid non-negative prices.');return}
    pending.current=true;setSaving(true)
    try{await saveSubscriptionPlan(input,plan?.id,features);await onSaved();close()}catch(e){setError(e instanceof Error?e.message:'The plan could not be saved.')}finally{pending.current=false;setSaving(false)}
  }
  return <>
    <DetailDrawer open title={plan?'Edit plan':'Create a plan'} onClose={close} busy={saving}>
      <Stack component="form" onSubmit={prepare} gap={1.75}>
        <TextField required label="Plan name" value={name} disabled={locked} onChange={e=>setName(e.target.value)} slotProps={{htmlInput:{maxLength:60}}}/>
        <TextField label="Description" multiline minRows={3} disabled={locked} value={description} onChange={e=>setDescription(e.target.value)} slotProps={{htmlInput:{maxLength:240}}}/>
        <TextField label="Monthly price (UGX)" type="number" required disabled={locked} value={monthly} onChange={e=>setMonthly(e.target.value)} slotProps={{htmlInput:{min:0,step:1}}}/>
        <TextField label="Annual price (UGX)" type="number" required disabled={locked} value={annual} onChange={e=>setAnnual(e.target.value)} slotProps={{htmlInput:{min:0,step:1}}}/>
        <Typography component="h3" fontWeight={700}>Included features</Typography>
        <FormGroup>{codes.map(code=><FormControlLabel key={code} label={featureLabel(code,null)} disabled={locked} control={<Checkbox checked={features.includes(code)} onChange={(_,checked)=>setFeatures(current=>checked?[...current,code]:current.filter(f=>f!==code))}/>}/>)}</FormGroup>
        <FormControlLabel label="Available for new subscriptions" disabled={locked} control={<Checkbox checked={active} onChange={(_,checked)=>setActive(checked)}/>}/>
        {error&&<Alert severity="error">{error}</Alert>}
        {stale&&<Alert severity="warning">Refresh the workspace before saving.</Alert>}
        <ActionButton type="submit" disabled={locked} loading={saving}>Save plan</ActionButton>
      </Stack>
    </DetailDrawer>
    <ConfirmDialog open={confirm} title="Confirm plan configuration" message={'Save '+name.trim()+' with the supplied pricing and features? This updates the existing subscription plan configuration.'} confirmLabel="Confirm save" onConfirm={()=>void save()} onCancel={()=>setConfirm(false)}/>
  </>
}

type SubRow=SceneProps['data']['subscriptions'][number]&{restaurant:string;plan:string}
export function Subscriptions(props:SceneProps){
  const {data}=props
  const rows:SubRow[]=data.subscriptions.filter(s=>isCurrentSubscription(s.status)).map(s=>({...s,restaurant:data.restaurants.find(r=>r.id===s.restaurant_id)?.name??'Tenant not loaded',plan:data.plans.find(p=>p.id===s.plan_id)?.name??'Plan not loaded'}))
  const columns:GridColDef<SubRow>[]=[
    {field:'restaurant',headerName:'Restaurant',minWidth:170,flex:1.2,hideable:false,renderCell:({row})=><PlainText value={row.restaurant}/>},
    {field:'plan',headerName:'Plan',minWidth:145,flex:1},
    {field:'status',headerName:'Status',minWidth:155,renderCell:({row})=><Badge status={row.status}/>},
    {field:'starts_at',headerName:'Started',minWidth:130,flex:1,valueFormatter:(v:string)=>dateText(v)},
    {field:'current_period_end',headerName:'Period end',minWidth:135,flex:1,valueFormatter:(v:string)=>dateText(v)},
  ]
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PlatformHeader title="Subscriptions" description="Current loaded subscriptions: trial, active, past due and grace period. At most 100 subscriptions are loaded." refreshing={props.refreshing} onRefresh={props.onRefresh}/>
    {!rows.length&&<Card sx={{p:2}}><Stack gap={1}><Empty>No current tenant subscriptions returned.</Empty><Button component={Link} to="/platform/plans">View subscription plans</Button></Stack></Card>}
    {rows.length>0&&<SearchGrid title="Current subscriptions" rows={rows} columns={columns} searchLabel="Search subscriptions" searchText={s=>s.restaurant+' '+s.plan} loading={props.refreshing} filter={statusOptions(rows.map(s=>s.status))} status={(s,status)=>s.status===status} renderCard={s=><CardRecord title={s.restaurant} status={s.status} fields={[[ 'Plan',s.plan],['Started',dateText(s.starts_at)],['Period end',dateText(s.current_period_end)]]}/>}/>}
  </Stack>
}

type InvoiceRow=SceneProps['data']['invoices'][number]&{reference:string;restaurant:string}
export function Billing(props:SceneProps){
  const {data}=props
  const summary=platformSummary(data)
  const groups=platformInvoiceGroups(data.invoices)
  const rows:InvoiceRow[]=data.invoices.map(i=>({...i,reference:i.provider_reference??i.id.slice(0,8).toUpperCase(),restaurant:data.restaurants.find(r=>r.id===data.subscriptions.find(s=>s.id===i.subscription_id)?.restaurant_id)?.name??i.subscription_id}))
  const [selectedId,setSelectedId]=useState<string|null>(null)
  const selected=rows.find(i=>i.id===selectedId)
  const columns=useMemo<GridColDef<InvoiceRow>[]>(()=>[
    {field:'reference',headerName:'Invoice',minWidth:150,flex:1,hideable:false,renderCell:({row})=><PlainText value={row.reference}/>},
    {field:'restaurant',headerName:'Restaurant',minWidth:175,flex:1.1,renderCell:({row})=><PlainText value={row.restaurant}/>},
    {field:'amount',headerName:'Recorded amount',minWidth:145,sortable:false,renderCell:({row})=>currencyText(moneyValue(row.amount),row.currency||'Currency unavailable')},
    {field:'status',headerName:'Recorded status',minWidth:140,renderCell:({row})=><Badge status={row.status}/>},
    {field:'created_at',headerName:'Issued',minWidth:120,valueFormatter:(v:string)=>dateText(v)},
    {field:'due_at',headerName:'Due',minWidth:120,valueFormatter:(v:string)=>dateText(v)},
    {field:'action',headerName:'Action',width:90,sortable:false,hideable:false,renderCell:({row,tabIndex})=><Button size="small" tabIndex={tabIndex} onClick={()=>setSelectedId(row.id)} aria-label={'View invoice '+row.reference}>View</Button>},
  ],[])
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PlatformHeader title="Billing & revenue" description="Estimated monthly plan value and recorded subscription invoice amounts. At most 100 recent invoices." refreshing={props.refreshing} onRefresh={props.onRefresh}/>
    <Metrics entries={[
      {label:'Estimated monthly plan value',value:currencyText(summary.estimatedMonthly),note:'Current subscription statuses and UGX monthly list prices.'},
      {label:'Verified collected revenue',value:'Unavailable',note:'Independent provider settlement is not supplied.'},
      {label:'Loaded invoice records',value:rows.length,note:'No currency conversion or cross-currency total.'},
    ]}/>
    {summary.missingPrices>0&&<Alert severity="warning">{summary.missingPrices} current subscription(s) have unavailable plan prices. No complete estimated monthly value can be calculated.</Alert>}
    <Alert severity="warning">Recorded PAID/CONFIRMED status or paid date is not settlement evidence. The existing self-service plan-change workflow can create a PAID invoice without independent verification. Pending amounts are recorded invoice values, not verified balances.</Alert>
    {groups.map(g=><Metrics key={g.currency} entries={[
      {label:g.currency+' recorded paid amount',value:currencyText(g.paid,g.currency),note:'Paid date or PAID/CONFIRMED status'},
      {label:g.currency+' recorded pending amount',value:currencyText(g.pending,g.currency),note:'Excludes paid, cancelled and void records'},
      {label:g.currency+' invoice count',value:g.count},
    ]}/>)}
    <ExportActions filename="fairprice-billing-invoices.csv" title="Billing & Revenue Invoices" subtitle={rows.length+' invoice(s) — all loaded records'} headers={['Invoice Ref','Restaurant','Amount','Currency','Status','Issued','Due']} rows={rows.map(i=>[i.reference,i.restaurant,i.amount,i.currency,i.status,dateText(i.created_at),dateText(i.due_at)])}/>
    <SearchGrid title="Tenant invoices" rows={rows} columns={columns} searchLabel="Search invoice or tenant" searchText={i=>[i.reference,i.restaurant,i.currency].join(' ')} filter={statusOptions(rows.map(i=>i.status))} status={(i,status)=>i.status===status} loading={props.refreshing} renderCard={i=><CardRecord title={i.reference} status={i.status} fields={[[ 'Restaurant',i.restaurant],['Amount',currencyText(moneyValue(i.amount),i.currency||'Currency unavailable')],['Issued',dateText(i.created_at)],['Due',dateText(i.due_at)]]} action={<Button variant="outlined" aria-label={'View invoice '+i.reference} onClick={()=>setSelectedId(i.id)}>View invoice</Button>}/>}/>
    <DetailDrawer open={Boolean(selected)} title="Subscription invoice record" onClose={()=>setSelectedId(null)}>{selected&&<Stack gap={2}><Fields fields={[[ 'Reference',selected.reference],['Restaurant',selected.restaurant],['Status',<Badge status={selected.status}/>],['Amount',currencyText(moneyValue(selected.amount),selected.currency||'Currency unavailable')],['Issued',dateText(selected.created_at,true)],['Due',dateText(selected.due_at,true)],['Recorded paid date',dateText(selected.paid_at,true)]]}/><Alert severity="info">This record is not an independently verified receipt or collected revenue.</Alert></Stack>}</DetailDrawer>
  </Stack>
}
