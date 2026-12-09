import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { Camunda8 } from '@camunda8/sdk'

import {
  checkStock,
  customerNotificationMessage,
  inventoryMessages,
  paymentResult,
  producerNotificationMessage,
} from './worker-logic.js'

// The UWE cluster is shared by the whole module, and a worker takes any job of
// its type whichever group's process created it. Every job type is prefixed so
// that our jobs only go to our worker.
const JOB_PREFIX = 'g51-'

const stock = JSON.parse(
  readFileSync(new URL('../test-data/stock.json', import.meta.url), 'utf8'),
)

const zeebe = new Camunda8().getZeebeGrpcApiClient()

zeebe.createWorker({
  taskType: `${JOB_PREFIX}check-stock`,
  taskHandler: (job) => {
    const result = checkStock(job.variables.basketItems, stock)
    console.log(`check-stock: ${result.shortItems.length} short item(s)`)
    return job.complete(result)
  },
})

zeebe.createWorker({
  taskType: `${JOB_PREFIX}take-payment`,
  taskHandler: (job) => {
    const result = paymentResult(job.variables.paymentScenario)
    console.log(
      `take-payment: scenario ${job.variables.paymentScenario ?? 'approve'}, attempt ${job.variables.paymentAttempts ?? 1}`,
    )

    if (result.kind === 'error') {
      return job.error({
        errorCode: result.errorCode,
        errorMessage: result.errorMessage,
      })
    }

    return job.complete({ paymentStatus: result.paymentStatus })
  },
})

zeebe.createWorker({
  taskType: `${JOB_PREFIX}update-inventory`,
  taskHandler: (job) => {
    for (const message of inventoryMessages(job.variables.basketItems)) {
      console.log(message)
    }
    return job.complete()
  },
})

zeebe.createWorker({
  taskType: `${JOB_PREFIX}notify-producer`,
  taskHandler: (job) => {
    console.log(
      producerNotificationMessage(
        job.variables.producerPart,
        job.variables.orderId,
      ),
    )
    return job.complete()
  },
})

zeebe.createWorker({
  taskType: `${JOB_PREFIX}refund-payment`,
  taskHandler: (job) => {
    console.log(
      `refund-payment: refund ${job.variables.orderTotalPence} pence for order ${job.variables.orderId}`,
    )
    return job.complete({ refundStatus: 'REFUNDED' })
  },
})

zeebe.createWorker({
  taskType: `${JOB_PREFIX}notify-customer`,
  taskHandler: (job) => {
    console.log(
      customerNotificationMessage(
        job.variables.notificationType,
        job.variables.orderId,
      ),
    )
    return job.complete()
  },
})

console.log(
  `Workers started: ${['check-stock', 'take-payment', 'update-inventory', 'notify-producer', 'refund-payment', 'notify-customer'].map((t) => JOB_PREFIX + t).join(', ')}`,
)
