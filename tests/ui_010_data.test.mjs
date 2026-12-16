import test from 'node:test'
import assert from 'node:assert/strict'
import { canDecideRegistration, validTrial, isCurrentSubscription, platformSummary, platformInvoiceGroups } from '../src/internal/data/platformSnapshot.ts'

test('UI010 registration status and trial bounds mirror existing RPC rules',()=>{
  assert.equal(canDecideRegistration('PENDING_APPROVAL'),true)
  assert.equal(canDecideRegistration('MORE_INFORMATION_REQUIRED'),true)
  for(const s of ['PENDING_VERIFICATION','APPROVED','REJECTED'])assert.equal(canDecideRegistration(s),false)
  for(const n of [0,14,365])assert.equal(validTrial(n),true)
  for(const n of [-1,366,3.5,NaN])assert.equal(validTrial(n),false)
  assert.equal(isCurrentSubscription('PAST_DUE'),true)
  assert.equal(isCurrentSubscription('CANCELLED'),false)
})
test('UI010 estimated monthly value is not a collected or complete revenue statement',()=>{
  const data={applications:[{status:'PENDING_VERIFICATION'},{status:'PENDING_APPROVAL'},{status:'APPROVED'}],restaurants:[{status:'ACTIVE'},{status:'CLOSED'}],subscriptions:[{status:'TRIAL',plan_id:'1'},{status:'PAST_DUE',plan_id:'2'},{status:'CANCELLED',plan_id:'1'}],plans:[{id:'1',monthly_price:30000},{id:'2',monthly_price:50000}]}
  const totals=platformSummary(data)
  assert.deepEqual(totals,{pending:2,actionable:1,activeTenants:1,subscriptions:2,missingPrices:0,estimatedMonthly:80000})
  const missing=platformSummary({...data,plans:[data.plans[0]]})
  assert.equal(missing.estimatedMonthly,null);assert.equal(missing.missingPrices,1)
})
test('UI010 invoice statuses are grouped by supplied currency and never prove settlement',()=>{
  const invoices=[
    {currency:'UGX',amount:100000,status:'PAID',paid_at:null},
    {currency:'UGX',amount:20000,status:'OPEN',paid_at:null},
    {currency:'UGX',amount:3000,status:'CANCELLED',paid_at:null},
    {currency:'USD',amount:20,status:'OPEN',paid_at:'2026-12-16'},
    {currency:'USD',amount:10,status:'OPEN',paid_at:null},
    {currency:'',amount:12,status:'PAID',paid_at:null}]
  assert.deepEqual(platformInvoiceGroups(invoices),[
    {currency:'UGX',count:3,paid:100000,pending:20000},
    {currency:'USD',count:2,paid:20,pending:10},
    {currency:'Currency unavailable',count:1,paid:null,pending:null}])
})
