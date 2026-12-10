import assert from 'node:assert/strict'
import test from 'node:test'

import { createJsonServer } from '../shared/http.mjs'
import { createInventoryHandler } from './app.js'
import { createStockStore } from './stock-store.js'

const newStore = () => createStockStore({ initialStock: { P1: 3, P2: 10 } })

test('check passes when there is enough stock', () => {
  assert.deepEqual(newStore().check([{ productId: 'P1', quantity: 2 }]), {
    stockOk: true,
    shortItems: [],
  })
})

test('check reports a short line, and an unknown product counts as 0', () => {
  const result = newStore().check([
    { productId: 'P1', productName: 'Eggs', quantity: 4 },
    { productId: 'P9', quantity: 1 },
  ])
  assert.equal(result.stockOk, false)
  assert.deepEqual(result.shortItems, [
    { productId: 'P1', productName: 'Eggs', requested: 4, available: 3 },
    { productId: 'P9', productName: undefined, requested: 1, available: 0 },
  ])
})

test('a deduction takes the stock down', () => {
  const store = newStore()
  const result = store.deduct('ORD-1', [{ productId: 'P1', quantity: 2 }])
  assert.equal(result.status, 201)
  assert.deepEqual(store.getStock(), { P1: 1, P2: 10 })
})

test('a deduction with one short line returns 409 and takes nothing', () => {
  const store = newStore()
  const result = store.deduct('ORD-2', [
    { productId: 'P2', quantity: 1 },
    { productId: 'P1', quantity: 5 },
  ])
  assert.equal(result.status, 409)
  assert.equal(result.body.error, 'INSUFFICIENT_STOCK')
  assert.deepEqual(store.getStock(), { P1: 3, P2: 10 })
})

test('the same orderId twice is only deducted once', () => {
  const store = newStore()
  const first = store.deduct('ORD-3', [{ productId: 'P1', quantity: 2 }])
  const second = store.deduct('ORD-3', [{ productId: 'P1', quantity: 2 }])
  assert.equal(second.status, 200)
  assert.deepEqual(second.body, first.body)
  assert.deepEqual(store.getStock(), { P1: 1, P2: 10 })
})

test('reset puts the stock back and forgets processed orders', () => {
  const store = newStore()
  store.deduct('ORD-4', [{ productId: 'P1', quantity: 3 }])
  store.reset()
  assert.deepEqual(store.getStock(), { P1: 3, P2: 10 })
  assert.equal(store.deduct('ORD-4', [{ productId: 'P1', quantity: 3 }]).status, 201)
})

test('over HTTP: bad quantity is rejected with 400, a good deduction returns 201', async (t) => {
  const server = createJsonServer(createInventoryHandler(newStore())).listen(0)
  t.after(() => server.close())
  const base = `http://localhost:${server.address().port}`
  const post = (path, body) =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })

  const bad = await post('/deductions', { orderId: 'ORD-5', items: [{ productId: 'P1', quantity: 0 }] })
  assert.equal(bad.status, 400)

  const good = await post('/deductions', { orderId: 'ORD-5', items: [{ productId: 'P1', quantity: 1 }] })
  assert.equal(good.status, 201)
  assert.deepEqual((await good.json()).remaining, { P1: 2, P2: 10 })
})
