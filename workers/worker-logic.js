// Pure functions: what to send to each service, and what each answer means for
// the Camunda job. Kept apart from index.js so they can be tested without a
// cluster or running services.
//
// An "outcome" is one of:
//   { action: 'complete', variables }               the job is done
//   { action: 'error', errorCode, message, ... }    a business result the BPMN model handles
//   { action: 'fail', message, retry }              a technical fault: retry, then an incident
//
// status 0 means the service could not be reached at all (down or timed out).

const isSuccess = (status) => status === 200 || status === 201

const technicalFault = (service, { status, body }) => ({
  action: 'fail',
  retry: true,
  message:
    status === 0
      ? `${service} service could not be reached: ${body.error}`
      : `${service} service answered ${status}: ${body.error ?? 'no detail'}`,
})

// A 400 means the data we sent is wrong. Retrying will not help, so the job
// goes straight to an incident for a person to look at.
const badRequest = (service, { body }) => ({
  action: 'fail',
  retry: false,
  message: `${service} service rejected the request: ${body.error}`,
})

export const formatPounds = (pence) => `£${(pence / 100).toFixed(2)}`

export function stockItems(basketItems = []) {
  return basketItems.map(({ productId, productName, quantity }) => ({
    productId,
    productName,
    quantity,
  }))
}

export function stockCheckOutcome(response) {
  if (response.status === 200) {
    return {
      action: 'complete',
      variables: { stockOk: response.body.stockOk, shortItems: response.body.shortItems },
    }
  }
  if (response.status === 400) return badRequest('stock', response)
  return technicalFault('stock', response)
}

export function deductionOutcome(response) {
  if (isSuccess(response.status)) return { action: 'complete', variables: {} }
  if (response.status === 409) {
    return {
      action: 'error',
      errorCode: 'STOCK_CONFLICT',
      message: 'Stock ran out before the order could be fulfilled',
      variables: { shortItems: response.body.shortItems },
    }
  }
  if (response.status === 400) return badRequest('stock', response)
  return technicalFault('stock', response)
}

export function paymentRequest(variables) {
  return {
    orderId: variables.orderId,
    attempt: variables.paymentAttempts ?? 1,
    amountPence: variables.orderTotalPence,
    cardholderName: variables.cardholderName,
    cardNumber: variables.testCardNumber,
  }
}

// An unavailable payment service is modelled in M8 (wait, then try again up
// to 3 attempts), so it is a BPMN error, not a job failure.
export function paymentOutcome(response) {
  if (isSuccess(response.status)) {
    return {
      action: 'complete',
      variables: {
        paymentStatus: response.body.status,
        paymentId: response.body.paymentId,
        cardLast4: response.body.cardLast4,
      },
    }
  }
  if (response.status === 503 || response.status === 0) {
    return {
      action: 'error',
      errorCode: 'PAYMENT_UNAVAILABLE',
      message: 'Payment service is unavailable',
      variables: {},
    }
  }
  if (response.status === 400) return badRequest('payment', response)
  return technicalFault('payment', response)
}

export function refundRequest(variables) {
  return {
    orderId: variables.orderId,
    paymentId: variables.paymentId,
    amountPence: variables.orderTotalPence,
    reason: 'stock_conflict',
  }
}

// 404 or 409 on a refund means the payment record does not match. Money is
// involved, so a person must look at it instead of the worker retrying.
export function refundOutcome(response) {
  if (isSuccess(response.status)) {
    return {
      action: 'complete',
      variables: { refundId: response.body.refundId, refundStatus: response.body.status },
    }
  }
  if ([400, 404, 409].includes(response.status)) return badRequest('payment', response)
  return technicalFault('payment', response)
}

export function producerNotification(orderId, part = {}) {
  const method = part.fulfilmentMethod === 'collection' ? 'Collection' : 'Delivery'
  return {
    orderId,
    recipientType: 'producer',
    recipientId: part.producerId,
    subject: `New order ${orderId}`,
    body: `${method} from ${part.earliestDate}. Your part of the order: ${formatPounds(part.subtotalPence)} before the 5% commission.`,
  }
}

export function customerNotification({
  notificationType,
  orderId,
  customerEmail,
  orderTotalPence,
  shortItems = [],
}) {
  if (notificationType === 'ORDER_REFUNDED') {
    const names = shortItems.map((item) => item.productName ?? item.productId).join(', ')
    return {
      orderId,
      recipientType: 'customer',
      recipientId: customerEmail,
      subject: `Order ${orderId} refunded`,
      body: `Sorry, ${names || 'an item'} sold out before your order could be prepared. Your payment of ${formatPounds(orderTotalPence)} has been refunded in full.`,
    }
  }
  return {
    orderId,
    recipientType: 'customer',
    recipientId: customerEmail,
    subject: `Order ${orderId} confirmed`,
    body: `Thank you. Your payment of ${formatPounds(orderTotalPence)} was received and each producer has been told about your order.`,
  }
}

export function notificationOutcome(response) {
  if (isSuccess(response.status)) return { action: 'complete', variables: {} }
  if (response.status === 400) return badRequest('notification', response)
  return technicalFault('notification', response)
}
