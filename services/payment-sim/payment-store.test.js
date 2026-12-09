import assert from 'node:assert/strict'
import test from 'node:test'

import { createJsonServer } from '../shared/http.mjs'
import { createPaymentHandler } from './app.js'
import { createPaymentStore, decide, passesLuhn } from './payment-store.js'

const order = (overrides = {}) => ({
  orderId: 'ORD-1',
  attempt: 1,
  amountPence: 1090,
  cardholderName: 'Test Customer',
  cardNumber: '4242424242424242',
  ...overrides,
})

test('the Luhn check accepts valid test cards and rejects a mistyped one', () => {
  assert.equal(passesLuhn('4242424242424242'), true)
  assert.equal(passesLuhn('4000000000000002'), true)
  assert.equal(passesLuhn('4242424242424241'), false)
})

test('the card number decides the result', () => {
  assert.equal(decide('4242424242424242'), 'APPROVED')
  assert.equal(decide('4000000000000002'), 'DECLINED')
  assert.equal(decide('4000000000000119'), 'UNAVAILABLE')
  assert.equal(decide('4242424242424241'), 'DECLINED')
})

test('an approved payment returns an id and only the last 4 digits', () => {
  const store = createPaymentStore()
  const result = store.pay(order())
  assert.equal(result.status, 201)
  assert.deepEqual(result.body, { paymentId: 'PAY-0001', status: 'APPROVED', cardLast4: '4242' })
  assert.equal(JSON.stringify(store.forOrder('ORD-1')).includes('4242424242424242'), false)
})

test('the unavailable card answers 503 and records nothing', () => {
  const store = createPaymentStore()
  assert.equal(store.pay(order({ cardNumber: '4000000000000119' })).status, 503)
  assert.deepEqual(store.forOrder('ORD-1').payments, [])
})

test('the same order and attempt is only charged once', () => {
  const store = createPaymentStore()
  const first = store.pay(order())
  const second = store.pay(order())
  assert.equal(second.status, 200)
  assert.deepEqual(second.body, first.body)
  assert.equal(store.forOrder('ORD-1').payments.length, 1)
})

test('a second attempt after a decline is a new payment', () => {
  const store = createPaymentStore()
  store.pay(order({ cardNumber: '4000000000000002' }))
  const retry = store.pay(order({ attempt: 2 }))
  assert.equal(retry.body.status, 'APPROVED')
  assert.equal(store.forOrder('ORD-1').payments.length, 2)
})

test('a refund of an approved payment works once, even if asked twice', () => {
  const store = createPaymentStore()
  const { paymentId } = store.pay(order()).body
  const refund = { orderId: 'ORD-1', paymentId, amountPence: 1090, reason: 'stock_conflict' }
  const first = store.refund(refund)
  const second = store.refund(refund)
  assert.equal(first.status, 201)
  assert.equal(first.body.status, 'REFUNDED')
  assert.equal(second.status, 200)
  assert.equal(second.body.refundId, first.body.refundId)
  assert.equal(store.forOrder('ORD-1').refunds.length, 1)
})

test('a refund for an unknown or declined payment is refused', () => {
  const store = createPaymentStore()
  assert.equal(store.refund({ orderId: 'ORD-1', paymentId: 'PAY-9999', amountPence: 100 }).status, 404)
  const { paymentId } = store.pay(order({ cardNumber: '4000000000000002' })).body
  assert.equal(store.refund({ orderId: 'ORD-1', paymentId, amountPence: 100 }).status, 409)
})

test('over HTTP: a card number that is not 16 digits is rejected with 400', async (t) => {
  const server = createJsonServer(createPaymentHandler(createPaymentStore())).listen(0)
  t.after(() => server.close())
  const response = await fetch(`http://localhost:${server.address().port}/payments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(order({ cardNumber: '4242 4242' })),
  })
  assert.equal(response.status, 400)
})
