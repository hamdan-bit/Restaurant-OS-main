import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert, Box, Button, Card, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { RefreshCw } from 'lucide-react'
import { changeOwnerSubscriptionPlan, getOwnerBillingData, recordPhysicalPayment, type OwnerWorkspaceData, type Order, type OrderItem } from '../../lib/data-services'
import type { TablesInsert } from '../../lib/database.types'
import { useWorkspaceRead } from '../hooks/useWorkspaceRead'
import { ReadStatus, SaveNotice } from '../components/ReadStatus'
import { ActionButton } from '../components/ActionButton'
import { ConfirmDialog } from '../components/WorkspaceOverlays'
import { PageHeader, StatusChip } from '../components/WorkspaceKit'
import { moneyText, moneyValue } from '../data/financeSnapshot'
import { InvoiceLedger, OrderReport, PaymentLedger } from './FinanceRecords'
import type { Payment } from '../data/financeSnapshot'

type SharedProps={data:OwnerWorkspaceData;currency:string;refreshing:boolean;stale:boolean;onRefresh:()=>void;onSaved:(message?:string)=>void}
type RecordProps={
  restaurantId:string;orders:Order[];payments:Payment[];currency:string;mode:'owner'|'manager';stale:boolean;refreshing:boolean;
  onRecorded:(message:string)=>void|Promise<void>;
}
const methods=[{value:'CASH',label:'Cash'},{value:'MOBILE_MONEY',label:'Mobile money'},{value:'CARD',label:'Card'},{value:'OTHER',label:'Other'}] as const

// The owner and manager previously used distinct eligibility rules. Retain each
// rule exactly; do not enable split settlement or alter the payment API here.
function PhysicalPaymentForm({restaurantId,orders,payments,currency,mode,stale,refreshing,onRecorded}:RecordProps){
  const eligible=orders.filter(order=>!payments.some(p=>p.order_id===order.id&&p.status==='CONFIRMED')&&
    !(mode==='owner'?['COLLECTED','CANCELLED']:['REJECTED','CANCELLED']).includes(order.status))
  const initial=mode==='manager'?eligible[0]:undefined
  const [orderId,setOrderId]=useState(initial?.id??'')
  const [method,setMethod]=useState<TablesInsert<'payments'>['method']>('CASH')
  const [amount,setAmount]=useState(initial?String(initial.total):'')
  const [reference,setReference]=useState('')
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState<string|null>(null)
  const pending=useRef(false)
  const selected=eligible.find(order=>order.id===orderId)
  useEffect(()=>{
    if(!selected&&mode==='manager'&&eligible.length){
      setOrderId(eligible[0].id);setAmount(String(eligible[0].total))
    }else if(!selected&&orderId&&mode==='owner'){
      setOrderId('');setAmount('')
    }
  },[eligible,mode,orderId,selected])
  async function submit(event:FormEvent){
    event.preventDefault()
    if(pending.current||!selected||stale||refreshing)return
    const parsed=Number(amount)
    if(!Number.isFinite(parsed)||parsed<=0){setError('Enter a valid positive payment amount.');return}
    pending.current=true;setSaving(true);setError(null)
    try{
      await recordPhysicalPayment(restaurantId,selected.id,parsed,method,reference)
      setReference('')
      if(mode==='owner'){setOrderId('');setAmount('')}
      await onRecorded(mode==='owner'?'Payment recorded.':'Physical payment recorded.')
    }catch(reason){setError(reason instanceof Error?reason.message:'Unable to record payment.')}
    finally{pending.current=false;setSaving(false)}
  }
  const locked=saving||stale||refreshing
  return <Card component="section" sx={{p:{xs:2,md:2.5}}}>
    <Stack gap={1.5}>
      <Typography component="h2" variant="h2">{mode==='owner'?'Record customer payment':'Record physical payment'}</Typography>
      <Typography variant="body2" color="text.secondary">Record an already received physical payment. This action records a transaction; it does not initiate a provider charge.</Typography>
      {stale&&<Alert severity="warning">Displayed records may be stale. Refresh before recording a payment.</Alert>}
      {error&&<Alert severity="error">{error}</Alert>}
      {!eligible.length?<Typography color="text.secondary">No loaded orders eligible under the existing recording rules.</Typography>:
        <Box component="form" onSubmit={submit} sx={{display:'grid',gridTemplateColumns:{xs:'minmax(0,1fr)',md:'repeat(2,minmax(0,1fr))'},gap:1.5}}>
          <TextField select required label="Order" value={selected?orderId:''} disabled={locked} onChange={e=>{const id=e.target.value;setOrderId(id);const match=eligible.find(o=>o.id===id);setAmount(match?String(match.total):'')}}>
            {mode==='owner'&&<MenuItem value="">Select unpaid order</MenuItem>}
            {eligible.map(o=><MenuItem key={o.id} value={o.id}>{o.order_reference} ({moneyText(moneyValue(o.total),currency)})</MenuItem>)}
          </TextField>
          <TextField select label="Method" value={method} disabled={locked} onChange={e=>setMethod(e.target.value as typeof method)}>{methods.map(m=><MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>)}</TextField>
          <TextField required label={'Amount ('+currency+')'} type="number" value={amount} disabled={locked} onChange={e=>setAmount(e.target.value)} slotProps={{htmlInput:{step:'0.01',...(mode==='owner'?{min:'0.01'}:{})}}}/>
          <TextField label="Reference (optional)" placeholder="Receipt or provider reference" value={reference} disabled={locked} onChange={e=>setReference(e.target.value)}/>
          <Box><ActionButton type="submit" disabled={!selected||locked} loading={saving}>Record payment</ActionButton></Box>
        </Box>}
    </Stack>
  </Card>
}
export function OwnerPaymentScreen(props:SharedProps){
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PageHeader title="Payments" subtitle="Restaurant customer transactions, separate from subscription billing." actions={<ActionButton variant="outlined" loading={props.refreshing} startIcon={<RefreshCw size={16}/>} onClick={props.onRefresh}>Refresh</ActionButton>}/>
    <PhysicalPaymentForm restaurantId={props.data.restaurant.id} orders={props.data.orders} payments={props.data.payments} currency={props.currency} mode="owner" stale={props.stale} refreshing={props.refreshing} onRecorded={props.onSaved}/>
    <PaymentLedger orders={props.data.orders} payments={props.data.payments} currency={props.currency} limit={100} refreshing={props.refreshing}/>
  </Stack>
}
export function ManagerPaymentScreen({orderItems,onRefresh,...props}:Omit<RecordProps,'mode'>&{orderItems:OrderItem[];onRefresh:()=>void}){
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PageHeader title="Payment recording" subtitle="Record customer payments already received and review loaded transaction records." actions={<ActionButton variant="outlined" loading={props.refreshing} startIcon={<RefreshCw size={16}/>} onClick={onRefresh}>Refresh</ActionButton>}/>
    <PhysicalPaymentForm {...props} mode="manager"/>
    <PaymentLedger orders={props.orders} payments={props.payments} currency={props.currency} limit={150} refreshing={props.refreshing} orderItems={orderItems}/>
  </Stack>
}
export function OwnerReportScreen(props:SharedProps){
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PageHeader title="Sales reports" subtitle="Completed order values and the underlying order ledger." actions={<ActionButton variant="outlined" loading={props.refreshing} startIcon={<RefreshCw size={16}/>} onClick={props.onRefresh}>Refresh</ActionButton>}/>
    <OrderReport orders={props.data.orders} payments={props.data.payments} currency={props.currency} restaurantName={props.data.restaurant.name} limit={100} refreshing={props.refreshing}/>
  </Stack>
}

export function OwnerBillingScreen({data,currency,stale,onSaved}:SharedProps){
  const {restaurant,subscription}=data
  const [billingCycle,setBillingCycle]=useState<'MONTHLY'|'ANNUAL'>('MONTHLY')
  const [switchingPlanId,setSwitchingPlanId]=useState('')
  const [notice,setNotice]=useState<string|null>(null)
  const [error,setError]=useState<string|null>(null)
  const [confirm,setConfirm]=useState<{id:string;name:string;cycle:'MONTHLY'|'ANNUAL'}|null>(null)
  const pending=useRef(false)
  const read=useCallback(()=>getOwnerBillingData(subscription?.id??null),[subscription?.id])
  const state=useWorkspaceRead(read)
  const billingData=state.data
  const activePlan=billingData?.plans.find(plan=>plan.id===subscription?.plan_id)
  const locked=state.loading||state.refreshing||state.offline||Boolean(state.error)||Boolean(state.data?.invoiceError)||stale||Boolean(switchingPlanId)
  async function changePlan(){
    if(!confirm||pending.current||locked)return
    const {id,name,cycle}=confirm
    setConfirm(null);pending.current=true;setSwitchingPlanId(id);setError(null);setNotice(null)
    try{
      await changeOwnerSubscriptionPlan(restaurant.id,id,cycle)
      setNotice('Subscription updated to '+name+' ('+cycle.toLowerCase()+'). Check the recorded invoice; settlement is not verified.')
      onSaved();await state.refresh()
    }catch(reason){setError(reason instanceof Error?reason.message:'Unable to update subscription plan.')}
    finally{pending.current=false;setSwitchingPlanId('')}
  }
  return <Stack gap={2.5} sx={{minWidth:0}}>
    <PageHeader title="Subscription and billing" subtitle="FairPrice plan records and actual subscription invoices; customer transactions are separate." actions={<ActionButton variant="outlined" loading={state.refreshing} onClick={()=>void state.refresh()} startIcon={<RefreshCw size={16}/>}>Refresh billing</ActionButton>}/>
    <ReadStatus state={state}/>
    <SaveNotice message={notice} clear={setNotice}/>
    {error&&<Alert severity="error">{error}</Alert>}
    <Card sx={{p:2.5}}><Stack gap={1.5}>
      <Stack direction="row" flexWrap="wrap" alignItems="center" justifyContent="space-between" gap={1}>
        <Typography component="h2" variant="h2">{activePlan?activePlan.name+' Plan':subscription?'Subscription record':'No subscription record'}</Typography>
        {subscription&&<StatusChip label={subscription.status}/>}
      </Stack>
      <Typography variant="body2" color="text.secondary">{subscription?'Period end: '+(subscription.current_period_end?new Date(subscription.current_period_end).toLocaleDateString():'Not supplied'):'Choose an available plan to activate the existing self-service subscription workflow.'}</Typography>
      <Stack direction="row" gap={1} role="group" aria-label="Billing cycle" flexWrap="wrap">{(['MONTHLY','ANNUAL'] as const).map(cycle=><Button key={cycle} aria-pressed={billingCycle===cycle} variant={billingCycle===cycle?'contained':'outlined'} disabled={Boolean(switchingPlanId)} onClick={()=>setBillingCycle(cycle)}>{cycle==='MONTHLY'?'Monthly':'Annual'}</Button>)}</Stack>
    </Stack></Card>
    <Alert severity="warning">Existing self-service plan changes activate the plan and write a PAID subscription invoice. They do not independently verify settlement. Use the confirmation only if you intend to change your plan.</Alert>
    {billingData?.entitlementsError&&<Alert severity="warning">Plan entitlements unavailable: {billingData.entitlementsError}</Alert>}
    {state.loading?<Typography role="status">Loading available plans.</Typography>:billingData&&<Box sx={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))',gap:2,alignItems:'stretch'}}>
      {billingData.plans.map(plan=>{
        const isCurrent=subscription?.plan_id===plan.id&&['ACTIVE','TRIAL'].includes(subscription.status)
        const price=billingCycle==='ANNUAL'?plan.annual_price:plan.monthly_price
        return <Card key={plan.id} component="article" sx={{p:2.5,borderColor:isCurrent?'primary.main':'divider',display:'flex',flexDirection:'column',gap:1.5,minWidth:0}}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}><Typography component="h3" variant="h2">{plan.name}</Typography>{isCurrent&&<StatusChip label="Current" color="success"/>}</Stack>
          <Typography fontSize={24} fontWeight={750} sx={{overflowWrap:'anywhere'}}>{moneyText(moneyValue(price),currency)} <Typography component="span" color="text.secondary" variant="body2">/{billingCycle==='ANNUAL'?'year':'month'}</Typography></Typography>
          {plan.description&&<Typography color="text.secondary" variant="body2">{plan.description}</Typography>}
          {plan.plan_entitlements.filter(item=>item.enabled).map(item=><Typography key={item.feature_code} variant="body2">{item.feature_code.replaceAll('_',' ')}{item.limit_value!==null?' ('+item.limit_value+')':''}</Typography>)}
          <ActionButton sx={{mt:'auto'}} disabled={isCurrent||locked} loading={switchingPlanId===plan.id} onClick={()=>setConfirm({id:plan.id,name:plan.name,cycle:billingCycle})}>{isCurrent?'Current plan':subscription?'Switch to plan':'Activate plan'}</ActionButton>
        </Card>
      })}
      {!billingData.plans.length&&<Typography color="text.secondary">No available plans were returned.</Typography>}
    </Box>}
    {billingData?.invoiceError?<Alert severity="error" action={<Button color="inherit" onClick={()=>void state.refresh()}>Retry invoices</Button>}>Subscription invoices unavailable: {billingData.invoiceError}</Alert>:billingData?<InvoiceLedger invoices={billingData.invoices} refreshing={state.refreshing}/>:null}
    <ConfirmDialog open={!!confirm} title="Confirm subscription plan change" message={confirm?'Change to '+confirm.name+' ('+confirm.cycle.toLowerCase()+')? The existing backend changes your subscription and writes an invoice marked PAID without verifying provider settlement. This does not prove that money was received.':''} confirmLabel="Confirm plan change" onConfirm={()=>void changePlan()} onCancel={()=>setConfirm(null)}/>
  </Stack>
}
