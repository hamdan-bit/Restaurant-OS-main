import type { PlatformConsoleData } from '../../lib/data-services'
import { moneyValue, sumAmounts } from './financeSnapshot.ts'

export const pendingStatuses = ['PENDING_VERIFICATION','PENDING_APPROVAL','MORE_INFORMATION_REQUIRED']
export const decisionStatuses = ['PENDING_APPROVAL','MORE_INFORMATION_REQUIRED']
export const currentSubscriptionStatuses = ['TRIAL','ACTIVE','PAST_DUE','GRACE_PERIOD']
export function isCurrentSubscription(status:string) { return currentSubscriptionStatuses.includes(status) }
export function canDecideRegistration(status:string) { return decisionStatuses.includes(status) }
export function validTrial(days:number) { return Number.isInteger(days) && days>=0 && days<=365 }
export function isRecordedPaid(invoice:Pick<PlatformConsoleData['invoices'][number],'status'|'paid_at'>) { return Boolean(invoice.paid_at) || ['PAID','CONFIRMED'].includes(invoice.status.toUpperCase()) }
export function isRecordedPending(invoice:Pick<PlatformConsoleData['invoices'][number],'status'|'paid_at'>) { return !isRecordedPaid(invoice) && !['CANCELLED','VOID'].includes(invoice.status.toUpperCase()) }

// Historical platform plan prices are expressed as UGX in the existing editor.
// Current status includes trials and past due. No subscription billing cycle or
// independent collections/settlement contract is loaded by the console.
export function platformSummary(data:Pick<PlatformConsoleData,'applications'|'restaurants'|'subscriptions'|'plans'>) {
  const subscriptions=data.subscriptions.filter(s=>isCurrentSubscription(s.status))
  const planById=new Map(data.plans.map(p=>[p.id,p]))
  const values=subscriptions.map(s=>moneyValue(planById.get(s.plan_id)?.monthly_price))
  return {pending:data.applications.filter(a=>pendingStatuses.includes(a.status)).length,
    actionable:data.applications.filter(a=>canDecideRegistration(a.status)).length,
    activeTenants:data.restaurants.filter(r=>r.status==='ACTIVE').length,
    subscriptions:subscriptions.length,missingPrices:values.filter(v=>v===null).length,
    estimatedMonthly:sumAmounts(values)}
}
export function platformInvoiceGroups(invoices:readonly Pick<PlatformConsoleData['invoices'][number],'currency'|'amount'|'status'|'paid_at'>[]) {
  const groups=new Map<string,typeof invoices[number][]>()
  for(const i of invoices) {
    const currency=i.currency?.trim()||'Currency unavailable'
    const list=groups.get(currency)??[];list.push(i);groups.set(currency,list)
  }
  return [...groups].map(([currency,rows])=>({
    currency,count:rows.length,
    paid:currency==='Currency unavailable'?null:sumAmounts(rows.filter(isRecordedPaid).map(i=>i.amount)),
    pending:currency==='Currency unavailable'?null:sumAmounts(rows.filter(isRecordedPending).map(i=>i.amount)),
  }))
}
