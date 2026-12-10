import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import {
  customerNotification,
  deductionOutcome,
  notificationOutcome,
  paymentOutcome,
  paymentRequest,
  producerNotification,
  refundOutcome,
  stockCheckOutcome,
  stockItems,
} from './worker-logic.js'

const basket = JSON.parse(
  readFileSync(new URL('../test-data/basket-two-producers.json', import.meta.url), 'utf8'),
).basketItems

const down = { status: 0, body: { error: 'fetch failed' } }

test('stock items sent to the service keep only id, name and quantity', () => {
  assert.deepEqual(stockItems(basket)[0], {
    productId: 'P1',
    productName: 'Free-range eggs (6)',
    quantity: 2,
  })
})

test('check-stock: 200 completes, service down is retried', () => {
  assert.deepEqual(stockCheckOutcome({ status: 200, body: { stockOk: true, shortItems: [] } }), {
    action: 'complete',
    variables: { stockOk: true, shortItems: [] },
  })
  const outcome = stockCheckOutcome(down)
  assert.equal(outcome.action, 'fail')
  assert.equal(outcome.retry, true)
})

test('update-inventory: 201 and a repeated 200 complete, 409 is the STOCK_CONFLICT error', () => {
  assert.equal(deductionOutcome({ status: 201, body: {} }).action, 'complete')
  assert.equal(deductionOutcome({ status: 200, body: {} }).action, 'complete')
  const shortItems = [{ productId: 'P1', requested: 2, available: 1 }]
  assert.deepEqual(deductionOutcome({ status: 409, body: { shortItems } }), {
    action: 'error',
    errorCode: 'STOCK_CONFLICT',
    message: 'Stock ran out before the order could be fulfilled',
    variables: { shortItems },
  })
  assert.equal(deductionOutcome({ status: 500, body: {} }).retry, true)
  assert.equal(deductionOutcome({ status: 400, body: { error: 'x' } }).retry, false)
})

test('take-payment: the request uses the attempt number and the test card', () => {
  assert.deepEqual(
    paymentRequest({
      orderId: 'ORD-1',
      paymentAttempts: 2,
      orderTotalPence: 1090,
      cardholderName: 'Test Customer',
      testCardNumber: '4242424242424242',
    }),
    {
      orderId: 'ORD-1',
      attempt: 2,
      amountPence: 1090,
      cardholderName: 'Test Customer',
      cardNumber: '4242424242424242',
    },
  )
})

test('take-payment: approved and declined complete, 503 or no answer is PAYMENT_UNAVAILABLE', () => {
  assert.deepEqual(
    paymentOutcome({ status: 201, body: { status: 'APPROVED', paymentId: 'PAY-0001', cardLast4: '4242' } }),
    {
      action: 'complete',
      variables: { paymentStatus: 'APPROVED', paymentId: 'PAY-0001', cardLast4: '4242' },
    },
  )
  assert.equal(
    paymentOutcome({ status: 201, body: { status: 'DECLINED' } }).variables.paymentStatus,
    'DECLINED',
  )
  assert.equal(paymentOutcome({ status: 503, body: {} }).errorCode, 'PAYMENT_UNAVAILABLE')
  assert.equal(paymentOutcome(down).errorCode, 'PAYMENT_UNAVAILABLE')
  assert.equal(paymentOutcome({ status: 400, body: { error: 'x' } }).retry, false)
})

test('refund-payment: 201 completes, a missing payment goes straight to an incident', () => {
  assert.deepEqual(refundOutcome({ status: 201, body: { refundId: 'REF-0001', status: 'REFUNDED' } }), {
    action: 'complete',
    variables: { refundId: 'REF-0001', refundStatus: 'REFUNDED' },
  })
  assert.equal(refundOutcome({ status: 404, body: { error: 'PAYMENT_NOT_FOUND' } }).retry, false)
  assert.equal(refundOutcome(down).retry, true)
})

test('notify-producer: each producer gets only their own part', () => {
  assert.deepEqual(
    producerNotification('ORD-1', {
      producerId: 'PR1',
      producerName: 'Hillside Farm',
      fulfilmentMethod: 'delivery',
      earliestDate: '2026-12-12',
      subtotalPence: 640,
    }),
    {
      orderId: 'ORD-1',
      recipientType: 'producer',
      recipientId: 'PR1',
      subject: 'New order ORD-1',
      body: 'Delivery from 2026-12-12. Your part of the order: £6.40 before the 5% commission.',
    },
  )
})

test('notify-customer: the message depends on the notification type', () => {
  const common = { orderId: 'ORD-1', customerEmail: 'test.customer@example.com', orderTotalPence: 1090 }
  assert.equal(
    customerNotification({ ...common, notificationType: 'ORDER_CONFIRMED' }).subject,
    'Order ORD-1 confirmed',
  )
  const refunded = customerNotification({
    ...common,
    notificationType: 'ORDER_REFUNDED',
    shortItems: [{ productId: 'P1', productName: 'Free-range eggs (6)' }],
  })
  assert.equal(refunded.subject, 'Order ORD-1 refunded')
  assert.match(refunded.body, /Free-range eggs \(6\) sold out/)
  assert.match(refunded.body, /£10\.90 has been refunded/)
})

test('notifications: service down is retried', () => {
  assert.equal(notificationOutcome({ status: 201, body: {} }).action, 'complete')
  assert.equal(notificationOutcome(down).retry, true)
})
