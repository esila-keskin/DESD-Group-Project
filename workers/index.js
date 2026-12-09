import 'dotenv/config'
import { Camunda8 } from '@camunda8/sdk'

import { postJson } from './services-client.js'
import {
  customerNotification,
  deductionOutcome,
  notificationOutcome,
  paymentOutcome,
  paymentRequest,
  producerNotification,
  refundOutcome,
  refundRequest,
  stockCheckOutcome,
  stockItems,
} from './worker-logic.js'

// The UWE cluster is shared by the whole module, and a worker takes any job of
// its type whichever group's process created it. Every job type is prefixed so
// that our jobs only go to our worker.
const JOB_PREFIX = 'g51-'

const INVENTORY_URL = process.env.INVENTORY_URL ?? 'http://localhost:4001'
const PAYMENT_URL = process.env.PAYMENT_URL ?? 'http://localhost:4002'
const NOTIFICATIONS_URL = process.env.NOTIFICATIONS_URL ?? 'http://localhost:4003'

// A technical fault is retried every 5 seconds. When the retries set on the
// BPMN task run out, Camunda raises an incident in Operate.
const RETRY_BACKOFF_MS = 5000

function finish(job, outcome, label) {
  if (outcome.action === 'complete') {
    return job.complete(outcome.variables)
  }
  if (outcome.action === 'error') {
    console.log(`${label}: BPMN error ${outcome.errorCode}`)
    return job.error({
      errorCode: outcome.errorCode,
      errorMessage: outcome.message,
      variables: outcome.variables,
    })
  }
  const retries = outcome.retry ? job.retries - 1 : 0
  console.log(`${label}: failed (${outcome.message}), retries left ${retries}`)
  return job.fail({
    errorMessage: outcome.message,
    retries,
    retryBackOff: outcome.retry ? RETRY_BACKOFF_MS : 0,
  })
}

const zeebe = new Camunda8().getZeebeGrpcApiClient()

function worker(name, handler) {
  zeebe.createWorker({ taskType: JOB_PREFIX + name, taskHandler: handler })
}

worker('check-stock', async (job) => {
  const { orderId, basketItems } = job.variables
  const response = await postJson(`${INVENTORY_URL}/stock/check`, { items: stockItems(basketItems) })
  const outcome = stockCheckOutcome(response)
  if (outcome.action === 'complete') {
    console.log(`check-stock ${orderId}: ${outcome.variables.shortItems.length} short item(s)`)
  }
  return finish(job, outcome, `check-stock ${orderId}`)
})

worker('take-payment', async (job) => {
  const request = paymentRequest(job.variables)
  const response = await postJson(`${PAYMENT_URL}/payments`, request)
  const outcome = paymentOutcome(response)
  if (outcome.action === 'complete') {
    console.log(
      `take-payment ${request.orderId}: attempt ${request.attempt}, ${outcome.variables.paymentStatus}, card ending ${outcome.variables.cardLast4}`,
    )
  }
  return finish(job, outcome, `take-payment ${request.orderId}`)
})

worker('update-inventory', async (job) => {
  const { orderId, basketItems } = job.variables
  const response = await postJson(`${INVENTORY_URL}/deductions`, {
    orderId,
    items: stockItems(basketItems),
  })
  const outcome = deductionOutcome(response)
  if (outcome.action === 'complete') {
    console.log(`update-inventory ${orderId}: stock deducted (${response.status})`)
  }
  return finish(job, outcome, `update-inventory ${orderId}`)
})

worker('refund-payment', async (job) => {
  const request = refundRequest(job.variables)
  const response = await postJson(`${PAYMENT_URL}/refunds`, request)
  const outcome = refundOutcome(response)
  if (outcome.action === 'complete') {
    console.log(`refund-payment ${request.orderId}: ${outcome.variables.refundId} for ${request.amountPence} pence`)
  }
  return finish(job, outcome, `refund-payment ${request.orderId}`)
})

worker('notify-producer', async (job) => {
  const message = producerNotification(job.variables.orderId, job.variables.producerPart)
  const response = await postJson(`${NOTIFICATIONS_URL}/notifications`, message)
  const outcome = notificationOutcome(response)
  if (outcome.action === 'complete') {
    console.log(`notify-producer ${message.orderId}: told ${job.variables.producerPart?.producerName}`)
  }
  return finish(job, outcome, `notify-producer ${message.orderId}`)
})

worker('notify-customer', async (job) => {
  const message = customerNotification(job.variables)
  const response = await postJson(`${NOTIFICATIONS_URL}/notifications`, message)
  const outcome = notificationOutcome(response)
  if (outcome.action === 'complete') {
    console.log(`notify-customer ${message.orderId}: ${message.subject}`)
  }
  return finish(job, outcome, `notify-customer ${message.orderId}`)
})

console.log(
  `Workers started: ${['check-stock', 'take-payment', 'update-inventory', 'notify-producer', 'refund-payment', 'notify-customer'].map((t) => JOB_PREFIX + t).join(', ')}`,
)
console.log(`Services: stock ${INVENTORY_URL}, payment ${PAYMENT_URL}, notifications ${NOTIFICATIONS_URL}`)
