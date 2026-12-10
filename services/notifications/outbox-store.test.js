import assert from 'node:assert/strict'
import test from 'node:test'

import { createJsonServer } from '../shared/http.mjs'
import { createNotificationsHandler } from './app.js'
import { createOutboxStore } from './outbox-store.js'

const message = (overrides = {}) => ({
  orderId: 'ORD-1',
  recipientType: 'producer',
  recipientId: 'PR1',
  subject: 'New order ORD-1',
  body: 'Delivery from 2026-12-12. Your part: £6.40.',
  ...overrides,
})

test('a message is stored and can be read back by order', () => {
  const store = createOutboxStore()
  const result = store.send(message())
  assert.equal(result.status, 201)
  assert.equal(result.body.notificationId, 'MSG-0001')
  assert.equal(store.forOrder('ORD-1').length, 1)
  assert.equal(store.forOrder('ORD-2').length, 0)
})

test('the same message to the same person is only stored once', () => {
  const store = createOutboxStore()
  const first = store.send(message())
  const second = store.send(message())
  assert.equal(second.status, 200)
  assert.equal(second.body.notificationId, first.body.notificationId)
  assert.equal(store.forOrder('ORD-1').length, 1)
})

test('two producers on one order get one message each', () => {
  const store = createOutboxStore()
  store.send(message())
  store.send(message({ recipientId: 'PR2' }))
  assert.equal(store.forOrder('ORD-1').length, 2)
})

test('over HTTP: an unknown recipient type is rejected with 400', async (t) => {
  const server = createJsonServer(createNotificationsHandler(createOutboxStore())).listen(0)
  t.after(() => server.close())
  const response = await fetch(`http://localhost:${server.address().port}/notifications`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(message({ recipientType: 'admin' })),
  })
  assert.equal(response.status, 400)
})
