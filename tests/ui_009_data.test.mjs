import test from 'node:test'
import assert from 'node:assert/strict'
import { moneyValue, sumAmounts, withinPeriod, validPeriod, orderCoverage, invoiceGroups, csvCell } from '../src/internal/data/financeSnapshot.ts'
test('UI009 numeric values and confirmed coverage', () => {
  assert.equal(sumAmounts([0.1,0.2]),0.3)
  assert.equal(sumAmounts([5,null]),null)
  assert.equal(moneyValue(-1),null)
  assert.equal(moneyValue(Infinity),null)
  const order={id:'o',total:100}
  const records=[{order_id:'o',status:'CONFIRMED',amount:20},{order_id:'o',status:'CONFIRMED',amount:30},{order_id:'o',status:'PENDING',amount:50},{order_id:'other',status:'CONFIRMED',amount:100}]
  const partial=orderCoverage(order,records)
  assert.equal(partial.confirmed,50)
  assert.equal(partial.remaining,50)
  assert.equal(partial.label,'Partial')
  assert.equal(orderCoverage(order,[]).label,'No confirmed record')
  assert.equal(orderCoverage(order,[...records,{order_id:'o',status:'CONFIRMED',amount:50}]).label,'Confirmed coverage')
  assert.equal(orderCoverage(order,[...records,{order_id:'o',status:'CONFIRMED',amount:60}]).excess,10)
  assert.equal(orderCoverage(order,[{order_id:'o',status:'CONFIRMED',amount:null}]).label,'Unavailable')
})
test('UI009 date boundaries are inclusive and invalid periods rejected', () => {
  const rows=[{created_at:'2026-12-15T23:59:59Z'},{created_at:'2026-12-16T00:00:00Z'},{created_at:'invalid'}]
  assert.equal(withinPeriod(rows,{from:'2026-12-16',to:'2026-12-16'}).length,1)
  assert.equal(withinPeriod(rows,{from:'',to:''}).length,3)
  assert.equal(validPeriod({from:'2026-02-31',to:''}),false)
  assert.equal(validPeriod({from:'2026-12-16',to:'2026-12-15'}),false)
})
test('UI009 avoids mixed currency totals and formula injection', () => {
  const groups=invoiceGroups([{currency:'UGX',amount:100,status:'PAID'},{currency:'USD',amount:10,status:'OPEN'},{currency:'',amount:4,status:'PAID'}])
  assert.equal(groups.length,3)
  assert.equal(groups[0].markedPaid,100)
  assert.equal(groups[1].recordedAmount,10)
  assert.equal(groups[1].markedPaid,0)
  assert.equal(groups[2].recordedAmount,null)
  assert.equal(csvCell('=1+1'),'"\'=1+1"')
  assert.equal(csvCell('A,"B"'),'"A,""B"""')
})
