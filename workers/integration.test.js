// Runs the worker logic against the three real services (started here on free
// ports, with in-memory state), without Camunda. It follows the same steps as
// M8 for the case where stock runs out after the customer has paid.
import assert from 'node:assert/strict'
import test from 'node:test'

import { createInventoryHandler } from '../services/inventory/app.js'
import { createStockStore } from '../services/inventory/stock-store.js'
import { createNotificationsHandler } from '../services/notifications/app.js'
import { createOutboxStore } from '../services/notifications/outbox-store.js'
import { createPaymentHandler } from '../services/payment-sim/app.js'
import { createPaymentStore } from '../services/payment-sim/payment-store.js'
import { createJsonServer } from '../services/shared/http.mjs'
import { postJson } from './services-client.js'
import {
  customerNotification,
  deductionOutcome,
  notificationOutcome,
  paymentOutcome,
  paymentRequest,
  refundOutcome,
  refundRequest,
  stockCheckOutcome,
  stockItems,
} from './worker-logic.js'

function start(handler) {
  const server = createJsonServer(handler).listen(0)
  return { server, url: `http://localhost:${server.address().port}` }
}

const basketItems = [
  { productId: 'P1', productName: 'Free-range eggs (6)', quantity: 2 },
  { productId: 'P2', productName: 'Sourdough loaf', quantity: 1 },
]

test('stock runs out after payment: STOCK_CONFLICT, refund, customer told', async (t) => {
  const inventory = start(createInventoryHandler(createStockStore({ initialStock: { P1: 3, P2: 10 } })))
  const payments = start(createPaymentHandler(createPaymentStore()))
  const outbox = createOutboxStore()
  const notifications = start(createNotificationsHandler(outbox))
  t.after(() => [inventory, payments, notifications].forEach((s) => s.server.close()))

  const variables = {
    orderId: 'ORD-9001',
    basketItems,
    orderTotalPence: 1090,
    paymentAttempts: 1,
    cardholderName: 'Test Customer',
    testCardNumber: '4242424242424242',
    customerEmail: 'test.customer@example.com',
  }

  // Check stock passes when the order is placed.
  const check = stockCheckOutcome(
    await postJson(`${inventory.url}/stock/check`, { items: stockItems(basketItems) }),
  )
  assert.equal(check.variables.stockOk, true)

  // Another customer buys eggs while this customer is still deciding.
  await postJson(`${inventory.url}/deductions`, {
    orderId: 'OTHER-1',
    items: [{ productId: 'P1', quantity: 2 }],
  })

  // The payment is approved.
  const payment = paymentOutcome(await postJson(`${payments.url}/payments`, paymentRequest(variables)))
  assert.equal(payment.variables.paymentStatus, 'APPROVED')

  // Update inventory now finds only 1 egg box left: BPMN error STOCK_CONFLICT.
  const deduction = deductionOutcome(
    await postJson(`${inventory.url}/deductions`, { orderId: variables.orderId, items: stockItems(basketItems) }),
  )
  assert.equal(deduction.action, 'error')
  assert.equal(deduction.errorCode, 'STOCK_CONFLICT')

  // Nothing of this order was deducted (all or nothing).
  const stock = await (await fetch(`${inventory.url}/stock`)).json()
  assert.deepEqual(stock.stock, { P1: 1, P2: 10 })

  // Refund payment.
  const refund = refundOutcome(
    await postJson(`${payments.url}/refunds`, refundRequest({ ...variables, ...payment.variables })),
  )
  assert.equal(refund.variables.refundStatus, 'REFUNDED')

  // Tell customer about refund.
  const message = customerNotification({
    ...variables,
    notificationType: 'ORDER_REFUNDED',
    shortItems: deduction.variables.shortItems,
  })
  assert.equal(notificationOutcome(await postJson(`${notifications.url}/notifications`, message)).action, 'complete')
  assert.equal(outbox.forOrder('ORD-9001')[0].subject, 'Order ORD-9001 refunded')
})

test('a service that is down gives a retryable failure, not a crash', async () => {
  const outcome = stockCheckOutcome(
    await postJson('http://localhost:1/stock/check', { items: stockItems(basketItems) }, 500),
  )
  assert.equal(outcome.action, 'fail')
  assert.equal(outcome.retry, true)
})
