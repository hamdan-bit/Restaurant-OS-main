import assert from 'node:assert/strict'
import test from 'node:test'
import { businessDay, recentRange, dateRangeValid, summarizeOrders, summarizeItems, summarizePayments } from '../src/internal/data/ownerAnalytics.ts'

const order = (id, created_at, total = 1000, status = 'SERVED') => ({ id, created_at, total, status, order_type: 'DINE_IN', table_id: 'table-1' })
const range = { start: '2026-12-15', end: '2026-12-15' }

test('business date uses Africa/Kampala midnight; invalid timezone fallback and range validation', () => {
  assert.equal(businessDay('2026-12-14T20:59:59Z', 'Africa/Kampala'), '2026-12-14')
  assert.equal(businessDay('2026-12-14T21:00:00Z', 'Africa/Kampala'), '2026-12-15')
  assert.equal(businessDay('2026-12-14T21:00:00Z', 'invalid'), '2026-12-15')
  assert.deepEqual(recentRange('2026-12-15', 7), { start: '2026-12-09', end: '2026-12-15' })
  assert.equal(dateRangeValid(range, '2026-12-15'), true)
  assert.equal(dateRangeValid({ start: '2026-09-01', end: '2026-12-15' }, '2026-12-15'), false)
})

test('all supplied order rows including over 50 are reconciled; exclusions and scope remain explicit', () => {
  const rows = Array.from({ length: 65 }, (_, i) => order(String(i), '2026-12-14T21:10:00Z'))
  rows.push(order('cancelled', '2026-12-14T21:00:00Z', 99999, 'CANCELLED'), order('rejected', '2026-12-14T21:00:00Z', 99999, 'REJECTED'), order('previous', '2026-12-14T20:59:59Z'))
  const a = summarizeOrders(rows, range, 'Africa/Kampala')
  assert.equal(a.selected.length, 67)
  assert.equal(a.gross, 65000)
  assert.equal(a.completed, 65)
  assert.equal(a.cancelled, 2)
  assert.deepEqual(a.days, [{ day: '2026-12-15', gross: 65000, orders: 67, missing: 0 }])
  assert.equal(summarizeOrders([], range, 'Africa/Kampala').selected.length, 0)
  assert.equal(summarizeOrders([order('bad','2026-12-14T21:00:00Z',null)],range,'Africa/Kampala').missing, 1)
})

test('category line value accounts for missing category and historical item labels, excludes cancelled orders', () => {
  const rows = [order('a','2026-12-14T21:00:00Z'),order('b','2026-12-14T21:00:00Z'),order('c','2026-12-14T21:00:00Z',5,'CANCELLED')]
  const lines = [{order_id:'a',menu_item_id:'tea',item_name:'Spiced tea',quantity:2,line_total:2000},{order_id:'b',menu_item_id:'unknown',item_name:'Retired menu item',quantity:1,line_total:500},{order_id:'c',menu_item_id:'tea',item_name:'Spiced tea',quantity:9,line_total:9000}]
  const a = summarizeItems(rows, lines, [{id:'tea',category_id:'drinks'}], [{id:'drinks',name:'Drinks'}])
  assert.deepEqual(a.categories,[{label:'Drinks',value:2000},{label:'Unknown category',value:500}])
  assert.deepEqual(a.bestSellers,[{label:'Spiced tea',value:2},{label:'Retired menu item',value:1}])
})

test('payment distribution counts each qualifying order once including splits, refund flags and unconfirmed records', () => {
  const rows = ['cash','mixed','refund','none','same'].map(id=>order(id,'2026-12-14T21:00:00Z'))
  rows.push(order('excluded','2026-12-14T21:00:00Z',1000,'CANCELLED'))
  const payment=(order_id,method,status='CONFIRMED')=>({order_id,method,status})
  const values=summarizePayments(rows,[payment('cash','CASH'),payment('mixed','MOBILE_MONEY'),payment('mixed','CARD'),payment('refund','CASH','REFUNDED'),payment('none','MOBILE_MONEY','PENDING'),payment('same','CARD'),payment('same','CARD'),payment('excluded','CASH')])
  assert.equal(values.reduce((n,v)=>n+v.value,0),5)
  assert.deepEqual(Object.fromEntries(values.map(x=>[x.label,x.value])),{Card:1,Cash:1,'Multiple methods':1,'No confirmed record':1,'Refund flagged':1})
})
