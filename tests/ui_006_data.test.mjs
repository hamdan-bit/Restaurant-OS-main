import assert from 'node:assert/strict'
import test from 'node:test'
import {pricePrecision,validCataloguePrice,validTableCapacity,qrPayload} from '../src/internal/data/inventoryValidation.ts'
test('zero is valid, negative, non-finite, blank and unsupported precision are rejected',()=>{
  assert.equal(pricePrecision('UGX'),0)
  assert.equal(pricePrecision('USD'),2)
  for(const v of [0,'0',12500,'12500'])assert.equal(validCataloguePrice(v,'UGX'),true)
  for(const v of ['',null,NaN,Infinity,-1,'1e2','12.01','10000000000'])assert.equal(validCataloguePrice(v,'UGX'),false)
  assert.equal(validCataloguePrice('12.34','USD'),true)
  assert.equal(validCataloguePrice('12.345','USD'),false)
})
test('table capacity is a positive integer within database bounds',()=>{
  for(const v of [1,4,'25',2147483647])assert.equal(validTableCapacity(v),true)
  for(const v of [0,-1,'1.5','',Infinity,2147483648])assert.equal(validTableCapacity(v),false)
})
test('QR URL preserves encoded token and explicit table and optional seat association',()=>{
  const u=new URL(qrPayload('https://example.invalid','test-cafe','token+/?','table A','seat B'))
  assert.equal(u.pathname,'/r/test-cafe');assert.equal(u.searchParams.get('qrToken'),'token+/?');assert.equal(u.searchParams.get('tableId'),'table A');assert.equal(u.searchParams.get('seatId'),'seat B')
  assert.equal(new URL(qrPayload('https://example.invalid','test-cafe','x','t',null)).searchParams.get('seatId'),'')
})
