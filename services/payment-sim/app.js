import { isNonEmptyString, isPositiveWholeNumber } from '../shared/http.mjs'

function paymentProblem(body) {
  if (!isNonEmptyString(body.orderId)) return 'orderId is required'
  if (!isPositiveWholeNumber(body.attempt)) return 'attempt must be a positive whole number'
  if (!isPositiveWholeNumber(body.amountPence)) return 'amountPence must be a positive whole number'
  if (!isNonEmptyString(body.cardholderName)) return 'cardholderName is required'
  if (typeof body.cardNumber !== 'string' || !/^[0-9]{16}$/.test(body.cardNumber)) {
    return 'cardNumber must be 16 digits'
  }
  return null
}

function refundProblem(body) {
  if (!isNonEmptyString(body.orderId)) return 'orderId is required'
  if (!isNonEmptyString(body.paymentId)) return 'paymentId is required'
  if (!isPositiveWholeNumber(body.amountPence)) return 'amountPence must be a positive whole number'
  return null
}

export function createPaymentHandler(store) {
  return async ({ method, path, query, body }) => {
    const route = `${method} ${path}`

    if (route === 'GET /health') return { status: 200, body: { status: 'ok', service: 'payment-sim' } }

    if (route === 'POST /payments') {
      const problem = paymentProblem(body)
      if (problem) return { status: 400, body: { error: problem } }
      return store.pay(body)
    }

    if (route === 'POST /refunds') {
      const problem = refundProblem(body)
      if (problem) return { status: 400, body: { error: problem } }
      return store.refund(body)
    }

    if (route === 'GET /payments') {
      const orderId = query.get('orderId')
      if (!orderId) return { status: 400, body: { error: 'orderId query parameter is required' } }
      return { status: 200, body: store.forOrder(orderId) }
    }

    // For testing only: clears all payments and refunds.
    if (route === 'POST /reset') {
      store.reset()
      return { status: 200, body: { payments: [], refunds: [] } }
    }

    return undefined
  }
}
