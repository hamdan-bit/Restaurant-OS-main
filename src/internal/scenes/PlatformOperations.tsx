import { useMemo, useRef, useState } from 'react'
import { Alert, Box, Button, Card, Divider, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { GridColDef } from '@mui/x-data-grid'
import { Link } from 'react-router-dom'
import { ActionButton } from '../components/ActionButton'
import { ConfirmDialog, DetailDrawer } from '../components/WorkspaceOverlays'
import { approveRegistration, rejectRegistration, requestRegistrationInformation, updateTenantStatus } from '../../lib/data-services'
import { canDecideRegistration, pendingStatuses, platformSummary, validTrial } from '../data/platformSnapshot'
import { Badge, CardRecord, currencyText, dateText, Empty, ExportActions, Fields, Metrics, Panel, PlainText, PlatformHeader, SearchGrid, statusOptions, titleCase, type SceneProps } from './PlatformCommon'

type Application=SceneProps['data']['applications'][number]
type Tenant=SceneProps['data']['restaurants'][number]
const pendingFilter={value:'PENDING',label:'Pending review'}
const commonAction={sortable:false,hideable:false,width:108}

export function Overview(props:SceneProps) {
  const {data}=props
  const totals=platformSummary(data)
  const queue=data.applications.filter(a=>pendingStatuses.includes(a.status))
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PlatformHeader title="Platform overview" description="Review decisions, tenant status and subscription activity in the latest loaded records." refreshing={props.refreshing} onRefresh={props.onRefresh}/>
    <Metrics entries={[
      {label:'Pending approvals',value:totals.pending,note:totals.actionable+' can be decided under existing rules'},
      {label:'Active tenants',value:totals.activeTenants,note:data.restaurants.length+' loaded restaurant accounts'},
      {label:'Current subscriptions',value:totals.subscriptions,note:'Includes trials and past-due subscriptions'},
      {label:'Estimated monthly plan value',value:currencyText(totals.estimatedMonthly),note:'UGX plan prices; not collected revenue'},
    ]}/>
    <Alert severity="info">Latest 100 applications, tenants, subscriptions and invoices at most. Verified collected revenue is unavailable from the supplied invoice records.</Alert>
    <Box sx={{display:'grid',gap:2,gridTemplateColumns:{xs:'minmax(0,1fr)',lg:'minmax(0,1.2fr) minmax(0,1fr)'}}}>
      <Panel title="Review queue" to="/platform/registrations">
        {queue.length?<Stack divider={<Divider/>} gap={1}>{queue.slice(0,8).map(a=><Stack key={a.id} direction="row" gap={1} justifyContent="space-between" flexWrap="wrap" alignItems="center"><Box sx={{minWidth:0,flex:'1 1 160px'}}><Typography fontWeight={700} sx={{overflowWrap:'anywhere'}}>{a.business_name}</Typography><Typography variant="body2" color="text.secondary" sx={{overflowWrap:'anywhere'}}>{a.owner_name} · {a.contact_email}</Typography></Box><Badge status={a.status}/><Button component={Link} to={'/platform/registrations?review='+encodeURIComponent(a.id)} size="small" aria-label={'Review '+a.business_name}>Review</Button></Stack>)}</Stack>:<Empty>No loaded applications awaiting review.</Empty>}
      </Panel>
      <Panel title="Recent tenants" to="/platform/tenants">
        {data.restaurants.length?<Stack divider={<Divider/>} gap={1}>{data.restaurants.slice(0,6).map(r=><Stack direction="row" key={r.id} alignItems="center" gap={1} justifyContent="space-between" flexWrap="wrap"><Box sx={{minWidth:0}}><Typography fontWeight={700} sx={{overflowWrap:'anywhere'}}>{r.name}</Typography><Typography variant="body2" color="text.secondary" sx={{overflowWrap:'anywhere'}}>{r.public_slug}</Typography></Box><Badge status={r.status}/></Stack>)}</Stack>:<Empty>No tenant accounts returned.</Empty>}
      </Panel>
    </Box>
  </Stack>
}

export function Registrations(props:SceneProps) {
  const {data}=props
  const [selectedId,setSelectedId]=useState<string|null>(()=>new URLSearchParams(window.location.search).get('review'))
  const selected=data.applications.find(a=>a.id===selectedId)
  const columns=useMemo<GridColDef<Application>[]>(()=>[
    {field:'business_name',headerName:'Business',minWidth:165,flex:1.1,hideable:false,renderCell:({row})=><PlainText value={row.business_name}/>},
    {field:'owner_name',headerName:'Owner',minWidth:135,flex:1},
    {field:'contact_email',headerName:'Contact email',minWidth:230,flex:1.4,renderCell:({row})=><PlainText value={row.contact_email}/>},
    {field:'status',headerName:'Status',minWidth:185,renderCell:({row})=><Badge status={row.status}/>},
    {field:'created_at',headerName:'Created',minWidth:120,valueFormatter:(v:string)=>dateText(v)},
    {field:'action',headerName:'Action',...commonAction,renderCell:({row,tabIndex})=><Button tabIndex={tabIndex} size="small" onClick={()=>setSelectedId(row.id)} aria-label={'Review '+row.business_name}>Review</Button>},
  ],[])
  const options=[pendingFilter,...statusOptions(data.applications.map(a=>a.status))]
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PlatformHeader title="Registration approvals" description="Inspect restaurant applications and make permitted decisions. At most 100 recent records." refreshing={props.refreshing} onRefresh={props.onRefresh}/>
    <SearchGrid title="Registration applications" rows={data.applications} columns={columns} loading={props.refreshing} searchLabel="Search applications" searchText={a=>[a.business_name,a.owner_name,a.contact_email,a.public_slug].join(' ')} filter={options} status={(a,status)=>status==='PENDING'?pendingStatuses.includes(a.status):a.status===status} renderCard={a=><CardRecord title={a.business_name} status={a.status} fields={[[ 'Owner',a.owner_name],['Contact',a.contact_email],['Public slug',a.public_slug],['Created',dateText(a.created_at)]]} action={<Button variant="outlined" onClick={()=>setSelectedId(a.id)} aria-label={'Review '+a.business_name}>Review</Button>}/>}/>
    {selected&&<RegistrationReview key={selected.id} {...props} application={selected} close={()=>setSelectedId(null)}/>}
  </Stack>
}
type Decision='approve'|'reject'|'info'
const decisionLabel:Record<Decision,string>={approve:'Approve & create tenant',reject:'Reject application',info:'Request information'}
function RegistrationReview({application,data,stale,refreshing,onSaved,close}:SceneProps&{application:Application;close:()=>void}){
  const [reason,setReason]=useState('')
  const [planId,setPlanId]=useState('')
  const [trialDays,setTrialDays]=useState('14')
  const [confirm,setConfirm]=useState<Decision|null>(null)
  const [busy,setBusy]=useState<Decision|null>(null)
  const [error,setError]=useState<string|null>(null)
  const pending=useRef(false)
  const allowed=canDecideRegistration(application.status)
  const activePlans=data.plans.filter(p=>p.is_active)
  const locked=!allowed||stale||refreshing||Boolean(busy)
  function canSubmit(action:Decision) {return !locked&&(action==='approve'?trialDays.trim()!==''&&validTrial(Number(trialDays))&&(!planId||activePlans.some(p=>p.id===planId)):Boolean(reason.trim()))}
  async function decide(){
    if(!confirm||pending.current||!canSubmit(confirm))return
    const action=confirm;setConfirm(null);pending.current=true;setBusy(action);setError(null)
    try{
      if(action==='approve')await approveRegistration(application.id,planId||null,Number(trialDays))
      else if(action==='reject')await rejectRegistration(application.id,reason)
      else await requestRegistrationInformation(application.id,reason)
      await onSaved();close()
    }catch(e){setError(e instanceof Error?e.message:'The application decision could not be saved.')}
    finally{pending.current=false;setBusy(null)}
  }
  return <>
    <DetailDrawer open title={application.business_name} onClose={close} busy={Boolean(busy)}>
      <Stack gap={2}>
        <Badge status={application.status}/>
        <Fields fields={[[ 'Owner',application.owner_name],['Email',<a href={'mailto:'+application.contact_email} style={{overflowWrap:'anywhere',color:'inherit'}}>{application.contact_email}</a>],['Phone',application.contact_phone??'Not supplied'],['Public slug',application.public_slug],['Address',application.address??'Not supplied'],['Submitted',dateText(application.created_at,true)],['Previous decision note',application.decision_reason??'Not supplied']]}/>
        {!allowed?<Alert severity="info">This status does not permit approval, rejection or information requests under the existing backend rules.</Alert>:<>
          {stale&&<Alert severity="warning">Refresh the workspace before making a decision.</Alert>}
          <Typography component="h3" variant="h2">Decision</Typography>
          <TextField select label="Plan" value={planId} disabled={locked} onChange={e=>setPlanId(e.target.value)}><MenuItem value="">No subscription</MenuItem>{activePlans.map(p=><MenuItem key={p.id} value={p.id}>{p.name} · {currencyText(p.monthly_price)}</MenuItem>)}</TextField>
          <TextField label="Trial days" type="number" value={trialDays} disabled={locked} onChange={e=>setTrialDays(e.target.value)} error={trialDays.trim()===''||!validTrial(Number(trialDays))} helperText="Whole number from 0 to 365" slotProps={{htmlInput:{min:0,max:365,step:1}}}/>
          <TextField label="Decision note" multiline minRows={3} value={reason} onChange={e=>setReason(e.target.value)} disabled={locked} helperText="Required for rejection or information requests."/>
          {error&&<Alert severity="error">{error}</Alert>}
          <Stack gap={1}>{(['approve','info','reject'] as const).map(action=><ActionButton key={action} loading={busy===action} disabled={!canSubmit(action)} variant={action==='approve'?'contained':'outlined'} color={action==='reject'?'error':'primary'} onClick={()=>setConfirm(action)}>{decisionLabel[action]}</ActionButton>)}</Stack>
        </>}
      </Stack>
    </DetailDrawer>
    <ConfirmDialog open={Boolean(confirm)} title={confirm?decisionLabel[confirm]:'Confirm decision'} message={confirm==='approve'?'Approve '+application.business_name+' and create its restaurant workspace with the selected plan and trial duration?':confirm?decisionLabel[confirm]+' for '+application.business_name+' with the supplied note?':''} confirmLabel="Confirm decision" onConfirm={()=>void decide()} onCancel={()=>setConfirm(null)}/>
  </>
}

export function Tenants(props:SceneProps) {
  const {data}=props
  const [selectedId,setSelectedId]=useState<string|null>(null)
  const selected=data.restaurants.find(r=>r.id===selectedId)
  const columns=useMemo<GridColDef<Tenant>[]>(()=>[
    {field:'name',headerName:'Restaurant',minWidth:165,flex:1.2,hideable:false,renderCell:({row})=><PlainText value={row.name}/>},
    {field:'action',headerName:'Action',...commonAction,renderCell:({row,tabIndex})=><Button tabIndex={tabIndex} size="small" aria-label={'Manage '+row.name} onClick={()=>setSelectedId(row.id)}>Manage</Button>},
    {field:'public_slug',headerName:'Public slug',minWidth:155,flex:1},
    {field:'address',headerName:'Location',minWidth:145,flex:1,renderCell:({row})=><PlainText value={row.address??'Not supplied'}/>},
    {field:'status',headerName:'Status',minWidth:145,renderCell:({row})=><Badge status={row.status}/>},
    {field:'created_at',headerName:'Created',minWidth:125,valueFormatter:(v:string)=>dateText(v)},
  ],[])
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PlatformHeader title="Tenant accounts" description="Manage restaurant workspace status and export the selected loaded accounts." refreshing={props.refreshing} onRefresh={props.onRefresh}/>
    <SearchGrid title="Tenant accounts" rows={data.restaurants} columns={columns} loading={props.refreshing} searchLabel="Search tenants" searchText={r=>[r.name,r.public_slug,r.address??'',r.phone??''].join(' ')} filter={statusOptions(['ACTIVE','PENDING_SETUP','SUSPENDED','CLOSED'])} status={(r,s)=>r.status===s} onVisible={rows=><ExportActions filename="fairprice-tenants.csv" title="Tenant Accounts" subtitle={rows.length+' restaurant workspace(s)'} headers={['Restaurant','Slug','Phone','Location','Status','Currency','Created']} rows={rows.map(r=>[r.name,r.public_slug,r.phone??'',r.address??'',r.status,r.currency,dateText(r.created_at)])}/>} renderCard={r=><CardRecord title={r.name} status={r.status} fields={[[ 'Public slug',r.public_slug],['Phone',r.phone??'Not supplied'],['Location',r.address??'Not supplied'],['Created',dateText(r.created_at)]]} action={<Button variant="outlined" aria-label={'Manage '+r.name} onClick={()=>setSelectedId(r.id)}>Manage</Button>}/>}/>
    {selected&&<TenantDetails key={selected.id} tenant={selected} {...props} close={()=>setSelectedId(null)}/>}
  </Stack>
}
function TenantDetails({tenant,data,stale,refreshing,onSaved,close}:SceneProps&{tenant:Tenant;close:()=>void}){
  const [confirmation,setConfirmation]=useState<Tenant['status']|null>(null)
  const [busy,setBusy]=useState<Tenant['status']|null>(null)
  const [error,setError]=useState<string|null>(null)
  const pending=useRef(false)
  const locked=stale||refreshing||Boolean(busy)
  const subs=data.subscriptions.filter(s=>s.restaurant_id===tenant.id)
  const names:Record<string,string>={ACTIVE:'Activate',SUSPENDED:'Suspend',CLOSED:'Close tenant'}
  async function update(){
    if(!confirmation||pending.current||locked||tenant.status===confirmation)return
    const next=confirmation;setConfirmation(null);pending.current=true;setBusy(next);setError(null)
    try{await updateTenantStatus(tenant.id,next);await onSaved()}catch(e){setError(e instanceof Error?e.message:'Unable to update tenant status.')}finally{pending.current=false;setBusy(null)}
  }
  return <>
    <DetailDrawer open title={tenant.name} onClose={close} busy={Boolean(busy)}>
      <Stack gap={2}>
        <Badge status={tenant.status}/>
        <Fields fields={[[ 'Public slug',tenant.public_slug],['Phone',tenant.phone??'Not supplied'],['Location',tenant.address??'Not supplied'],['Currency',tenant.currency],['Created',dateText(tenant.created_at)]]}/>
        <Typography component="h3" variant="h2">Loaded subscriptions</Typography>
        {subs.length?subs.map(s=><Card key={s.id} variant="outlined" sx={{p:1.5}}><Stack gap={.5}><Typography fontWeight={650}>{data.plans.find(p=>p.id===s.plan_id)?.name??'Plan not loaded'}</Typography><Badge status={s.status}/><Typography variant="body2">Period end: {dateText(s.current_period_end)}</Typography></Stack></Card>):<Empty>No matching subscription in the loaded snapshot.</Empty>}
        {error&&<Alert severity="error">{error}</Alert>}
        {stale&&<Alert severity="warning">Refresh the workspace before changing status.</Alert>}
        <Stack gap={1}>
          {(['ACTIVE','SUSPENDED','CLOSED'] as const).map(next=><ActionButton key={next} variant={next==='ACTIVE'?'contained':'outlined'} color={next==='CLOSED'?'error':'primary'} disabled={locked||tenant.status===next} loading={busy===next} onClick={()=>setConfirmation(next)}>{names[next]}</ActionButton>)}
          <Button variant="outlined" component={Link} to={'/r/'+tenant.public_slug} target="_blank" rel="noreferrer">View public restaurant</Button>
        </Stack>
      </Stack>
    </DetailDrawer>
    <ConfirmDialog open={Boolean(confirmation)} title={confirmation?names[confirmation]:'Confirm status'} message={confirmation==='CLOSED'?'Close "'+tenant.name+'"? Customers and staff will no longer be able to operate this workspace.':confirmation?names[confirmation]+' "'+tenant.name+'"? This updates the restaurant operational status.':''} confirmLabel="Confirm status change" onCancel={()=>setConfirmation(null)} onConfirm={()=>void update()}/>
  </>
}
