import { useCallback, useMemo, useRef, useState, type FormEvent } from 'react'
import { Alert, Box, Button, Card, Divider, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { GridColDef } from '@mui/x-data-grid'
import { AlertCircle, CircleHelp, Database, Activity } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { getCurrentPlatformRole, getPlatformAdminDirectory, invitePlatformAdmin, type PlatformAdminDirectoryEntry } from '../../lib/data-services'
import { useWorkspaceRead } from '../hooks/useWorkspaceRead'
import { ReadStatus, SaveNotice } from '../components/ReadStatus'
import { ActionButton } from '../components/ActionButton'
import { ConfirmDialog, DetailDrawer } from '../components/WorkspaceOverlays'
import { Badge, CardRecord, dateText, Empty, ExportActions, Fields, PlainText, Panel, PlatformHeader, SearchGrid, statusOptions, titleCase, type SceneProps } from './PlatformCommon'

type AdminRow=PlatformAdminDirectoryEntry&{id:string;status:string}
export function PlatformUsers(props:SceneProps){
  const {user}=useAuth()
  const userId=user?.id
  const read=useCallback(async()=>{
    if(!userId)throw new Error('Sign in to view platform users.')
    const role=await getCurrentPlatformRole(userId)
    if(!role)throw new Error('An active platform account is required to view this directory.')
    if(role!=='SUPER_ADMIN')throw new Error('Only Super Administrators can view the platform user directory.')
    return {userId,users:await getPlatformAdminDirectory()}
  },[userId])
  const state=useWorkspaceRead(read)
  const directory=!state.error&&state.data?.userId===userId?state.data:undefined
  const canInvite=Boolean(directory&&!state.error&&!state.offline&&!state.refreshing&&!props.stale&&!props.refreshing)
  const [inviteOpen,setInviteOpen]=useState(false)
  const [notice,setNotice]=useState<string|null>(null)
  const rows:AdminRow[]=(directory?.users??[]).map(u=>({...u,id:u.user_id,status:u.is_active?'ACTIVE':'SUSPENDED'}))
  const columns:GridColDef<AdminRow>[]=[
    {field:'full_name',headerName:'Name',minWidth:155,flex:1,hideable:false,renderCell:({row})=><PlainText value={row.full_name}/>},
    {field:'email',headerName:'Email',minWidth:250,flex:1.5,renderCell:({row})=><PlainText value={row.email||'Email unavailable'}/>},
    {field:'role',headerName:'Role',minWidth:170,renderCell:({row})=><Badge status={row.role}/>},
    {field:'status',headerName:'Status',minWidth:125,renderCell:({row})=><Badge status={row.status}/>},
    {field:'last_active_at',headerName:'Last active',minWidth:165,valueFormatter:(v:string)=>dateText(v,true)},
  ]
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PlatformHeader title="Platform users" description="Directory and invitations are restricted to active Super Administrators." refreshing={state.refreshing} onRefresh={()=>void state.refresh()} actions={canInvite&&<ActionButton onClick={()=>setInviteOpen(true)}>Invite admin</ActionButton>}/>
    <ReadStatus state={{...state,at:directory?state.at:undefined}}/>
    <SaveNotice message={notice} clear={setNotice}/>
    {state.loading?<Typography role="status">Loading platform user directory.</Typography>:directory?<SearchGrid title="Platform users" rows={rows} columns={columns} searchLabel="Search platform users" searchText={r=>[r.full_name,r.email,r.user_id,r.role].join(' ')} filter={statusOptions(rows.map(r=>r.role))} filterLabel="Role" status={(r,s)=>r.role===s} loading={state.refreshing} renderCard={r=><CardRecord title={r.full_name} status={r.status} fields={[[ 'Email',r.email||'Email unavailable'],['Role',<Badge status={r.role}/>],['User ID',r.user_id],['Last active',dateText(r.last_active_at,true)]]}/>}/>:null}
    {inviteOpen&&directory&&<InviteAdmin close={()=>setInviteOpen(false)} locked={!canInvite} onInvited={async()=>{setNotice('Administrator invitation created.');setInviteOpen(false);await state.refresh()}}/>}
  </Stack>
}

function InviteAdmin({close,locked,onInvited}:{close:()=>void;locked:boolean;onInvited:()=>Promise<void>}){
  const [fullName,setFullName]=useState('')
  const [email,setEmail]=useState('')
  const [role,setRole]=useState<'PLATFORM_ADMIN'|'SUPPORT_STAFF'>('PLATFORM_ADMIN')
  const [confirm,setConfirm]=useState(false)
  const [sending,setSending]=useState(false)
  const [error,setError]=useState<string|null>(null)
  const pending=useRef(false)
  const disabled=locked||sending
  function prepare(e:FormEvent){e.preventDefault();if(disabled)return;if(!fullName.trim()||!email.trim()){setError('Enter the full name and email address.');return}setError(null);setConfirm(true)}
  async function send(){
    if(disabled||pending.current||!confirm)return
    setConfirm(false);pending.current=true;setSending(true);setError(null)
    try{await invitePlatformAdmin({email,fullName,role});await onInvited()}catch(e){setError(e instanceof Error?e.message:'The invitation could not be sent.')}finally{pending.current=false;setSending(false)}
  }
  return <>
    <DetailDrawer open title="Invite an administrator" onClose={close} busy={sending}>
      <Stack component="form" onSubmit={prepare} gap={1.75}>
        <Typography variant="body2" color="text.secondary">The existing invitation service sends a secure email invitation to the supplied address.</Typography>
        <TextField required label="Full name" autoComplete="name" disabled={disabled} value={fullName} onChange={e=>setFullName(e.target.value)} slotProps={{htmlInput:{maxLength:120}}}/>
        <TextField required label="Email" type="email" autoComplete="email" disabled={disabled} value={email} onChange={e=>setEmail(e.target.value)}/>
        <TextField select label="Role" value={role} disabled={disabled} onChange={e=>setRole(e.target.value as typeof role)}><MenuItem value="PLATFORM_ADMIN">Platform admin</MenuItem><MenuItem value="SUPPORT_STAFF">Support staff</MenuItem></TextField>
        {locked&&<Alert severity="warning">Directory permission or freshness is unavailable. Refresh before inviting.</Alert>}
        {error&&<Alert severity="error">{error}</Alert>}
        <ActionButton type="submit" disabled={disabled} loading={sending}>Send invitation</ActionButton>
      </Stack>
    </DetailDrawer>
    <ConfirmDialog open={confirm} title="Confirm administrator invitation" message={'Send an invitation to '+email+' as '+titleCase(role)+'?'} confirmLabel="Confirm invitation" onConfirm={()=>void send()} onCancel={()=>setConfirm(false)}/>
  </>
}

export function Support(props:SceneProps){
  return <Stack gap={2.5}>
    <PlatformHeader title="Support" description="Tenant support requests." refreshing={props.refreshing} onRefresh={props.onRefresh}/>
    <Alert severity="info">Support ticket records are unavailable: the current platform service does not provide a ticket contract. Search, triage and ticket actions are not enabled. This is not a statement that no support requests exist.</Alert>
    <Card sx={{p:3}}><Stack alignItems="flex-start" gap={1}><CircleHelp size={28} aria-hidden="true"/><Typography component="h2" variant="h2">Ticket management unavailable</Typography><Typography variant="body2" color="text.secondary">Connect a verified support-ticket API and its permissions before enabling this workspace.</Typography></Stack></Card>
  </Stack>
}

export function SystemHealth(props:SceneProps){
  const {data}=props
  const enabled=data.posConnections.filter(c=>c.enabled)
  const connected=enabled.filter(c=>c.status==='CONNECTED')
  const errored=enabled.filter(c=>c.status==='ERROR')
  const confirmed=data.payments.filter(p=>p.status==='CONFIRMED')
  const services=[
    {name:'API Gateway',status:'Not monitored',detail:'No gateway health check is available.',icon:CircleHelp,problem:false},
    {name:'Database',status:'Snapshot only',detail:data.restaurants.length+' restaurant records returned by the last successful read. This is not a database availability measurement.',icon:Database,problem:false},
    {name:'POS Sync',status:data.posError?'Read unavailable':errored.length?'Reported errors':'Snapshot only',detail:data.posError?'Connector records could not be read.':enabled.length?connected.length+' of '+enabled.length+' loaded enabled connectors reported connected; '+errored.length+' reported errors.':'No enabled connector records returned. Live connector health is unknown.',icon:Activity,problem:Boolean(data.posError||errored.length)},
    {name:'Payment Webhooks',status:data.paymentsError?'Read unavailable':'Not monitored',detail:data.paymentsError?'Recent payment records could not be read. Webhook delivery is unknown.':data.payments.length?confirmed.length+' of '+data.payments.length+' recent payments confirmed. Webhook delivery is unknown.':'No recent payment records returned. Webhook delivery is unknown.',icon:CircleHelp,problem:Boolean(data.paymentsError)},
  ]
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PlatformHeader title="System health" description="Latest loaded records and monitoring coverage; not real-time uptime." refreshing={props.refreshing} onRefresh={props.onRefresh}/>
    <Box sx={{display:'grid',gridTemplateColumns:{xs:'minmax(0,1fr)',sm:'repeat(2,minmax(0,1fr))'},gap:2}}>
      {services.map(s=><Card component="article" key={s.name} sx={{p:2.5,minWidth:0}}><Stack gap={1.25}><Stack direction="row" alignItems="center" gap={1} flexWrap="wrap"><s.icon size={19} aria-hidden="true"/><Typography component="h2" variant="h2">{s.name}</Typography></Stack><Stack direction="row" gap={.8} alignItems="center" sx={{color:s.problem?'error.main':'text.secondary'}}>{s.problem?<AlertCircle size={18} aria-hidden="true"/>:<CircleHelp size={18} aria-hidden="true"/>}<Typography fontWeight={700}>{s.status}</Typography></Stack><Typography variant="body2" color="text.secondary">{s.detail}</Typography></Stack></Card>)}
    </Box>
    <Panel title="Recent system events" to="/platform/audit">{data.auditLogs.length?<Stack divider={<Divider/>} gap={1.25}>{data.auditLogs.slice(0,8).map(e=><Stack key={e.id} direction="row" justifyContent="space-between" flexWrap="wrap" gap={1}><Box sx={{minWidth:0}}><Typography fontWeight={700}>{titleCase(e.action)}</Typography><Typography variant="body2" color="text.secondary">{titleCase(e.entity_type)} · {e.actor_user_id?'Actor '+e.actor_user_id.slice(0,8):'System'}</Typography></Box><Typography component="time" dateTime={e.created_at} variant="body2" color="text.secondary">{dateText(e.created_at,true)}</Typography></Stack>)}</Stack>:<Empty>No recent audit events returned.</Empty>}</Panel>
  </Stack>
}

type AuditRow=SceneProps['data']['auditLogs'][number]
export function Audit(props:SceneProps){
  const {data}=props
  const [selectedId,setSelectedId]=useState<string|null>(null)
  const selected=data.auditLogs.find(e=>e.id===selectedId)
  const columns=useMemo<GridColDef<AuditRow>[]>(()=>[
    {field:'action',headerName:'Action',minWidth:170,flex:1.2,hideable:false,renderCell:({row})=><PlainText value={titleCase(row.action)}/>},
    {field:'entity_type',headerName:'Entity',minWidth:145,flex:1,renderCell:({row})=><PlainText value={titleCase(row.entity_type)}/>},
    {field:'actor_user_id',headerName:'Actor',minWidth:180,flex:1,renderCell:({row})=><PlainText value={row.actor_user_id??'System'}/>},
    {field:'created_at',headerName:'Time',minWidth:175,valueFormatter:(v:string)=>dateText(v,true)},
    {field:'detail',headerName:'Metadata',width:100,hideable:false,sortable:false,renderCell:({row,tabIndex})=><Button size="small" tabIndex={tabIndex} aria-label={'View audit event '+row.id} onClick={()=>setSelectedId(row.id)}>View</Button>},
  ],[])
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PlatformHeader title="Audit log" description="Review the latest 50 loaded administrative and tenant events." refreshing={props.refreshing} onRefresh={props.onRefresh}/>
    <ExportActions filename="fairprice-audit-logs.csv" title="Platform Audit Log" subtitle={data.auditLogs.length+' audit event(s) — all loaded records'} headers={['Action','Entity','Actor','Time','Metadata']} rows={data.auditLogs.map(e=>[e.action,e.entity_type,e.actor_user_id??'System',dateText(e.created_at,true),JSON.stringify(e.metadata)])}/>
    <SearchGrid title="Audit log" rows={data.auditLogs} columns={columns} searchLabel="Search audit events" searchText={e=>[e.action,e.entity_type,e.actor_user_id??'System',JSON.stringify(e.metadata)].join(' ')} filter={statusOptions(data.auditLogs.map(e=>e.entity_type))} filterLabel="Entity" status={(e,s)=>e.entity_type===s} loading={props.refreshing} renderCard={e=><CardRecord title={titleCase(e.action)} fields={[[ 'Entity',titleCase(e.entity_type)],['Actor',e.actor_user_id??'System'],['Time',dateText(e.created_at,true)]]} action={<Button variant="outlined" aria-label={'View audit event '+e.id} onClick={()=>setSelectedId(e.id)}>View metadata</Button>}/>}/>
    <DetailDrawer open={Boolean(selected)} title="Audit event" onClose={()=>setSelectedId(null)}>{selected&&<Stack gap={2}><Fields fields={[[ 'Action',selected.action],['Entity',selected.entity_type],['Actor',selected.actor_user_id??'System'],['Time',dateText(selected.created_at,true)]]}/><Typography component="h3" fontWeight={750}>Metadata</Typography><Box component="pre" sx={{m:0,p:1.5,bgcolor:'background.default',whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:13}}>{JSON.stringify(selected.metadata,null,2)}</Box></Stack>}</DetailDrawer>
  </Stack>
}
