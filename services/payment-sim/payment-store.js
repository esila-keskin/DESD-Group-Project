import { jsonFileState, nextId } from '../shared/http.mjs'

// Test cards, in the style of a payment provider's sandbox. Any other
// 16-digit number that passes the Luhn check is approved.
export const DECLINED_CARD = '4000000000000002'
export const UNAVAILABLE_CARD = '4000000000000119'

// The Luhn check digit catches most mistyped card numbers.
export function passesLuhn(cardNumber) {
  let sum = 0
  const digits = cardNumber.split('').reverse().map(Number)
  digits.forEach((digit, i) => {
    if (i % 2 === 1) {
      const doubled = digit * 2
      sum += doubled > 9 ? doubled - 9 : doubled
    } else {
      sum += digit
    }
  })
  return sum % 10 === 0
}

export function decide(cardNumber) {
  if (cardNumber === UNAVAILABLE_CARD) return 'UNAVAILABLE'
  if (cardNumber === DECLINED_CARD || !passesLuhn(cardNumber)) return 'DECLINED'
  return 'APPROVED'
}

export function createPaymentStore({ statePath } = {}) {
  const fresh = () => ({ payments: [], refunds: [] })
  const state = jsonFileState(statePath, fresh)

  return {
    // One payment per order and attempt, so a repeated request for the same
    // attempt gets the first answer back instead of charging twice.
    pay({ orderId, attempt, amountPence, cardholderName, cardNumber }) {
      const { payments } = state.get()
      const previous = payments.find((p) => p.orderId === orderId && p.attempt === attempt)
      if (previous) return { status: 200, body: answer(previous) }

      const outcome = decide(cardNumber)
      if (outcome === 'UNAVAILABLE') {
        return { status: 503, body: { error: 'PAYMENT_SERVICE_UNAVAILABLE' } }
      }

      // Only the last 4 digits are kept. The full number is never written down.
      const payment = {
        paymentId: nextId('PAY', payments),
        orderId,
        attempt,
        amountPence,
        cardholderName,
        cardLast4: cardNumber.slice(-4),
        status: outcome,
        createdAt: new Date().toISOString(),
      }
      payments.push(payment)
      state.save()
      return { status: 201, body: answer(payment) }
    },

    refund({ orderId, paymentId, amountPence, reason }) {
      const { payments, refunds } = state.get()
      const previous = refunds.find((r) => r.paymentId === paymentId)
      if (previous) return { status: 200, body: previous }

      const payment = payments.find((p) => p.paymentId === paymentId && p.orderId === orderId)
      if (!payment) return { status: 404, body: { error: 'PAYMENT_NOT_FOUND' } }
      if (payment.status !== 'APPROVED') return { status: 409, body: { error: 'PAYMENT_NOT_APPROVED' } }
      if (amountPence > payment.amountPence) {
        return { status: 400, body: { error: 'Refund is larger than the payment' } }
      }

      const refund = {
        refundId: nextId('REF', refunds),
        paymentId,
        orderId,
        amountPence,
        reason,
        status: 'REFUNDED',
        createdAt: new Date().toISOString(),
      }
      refunds.push(refund)
      state.save()
      return { status: 201, body: refund }
    },

    forOrder(orderId) {
      const { payments, refunds } = state.get()
      return {
        payments: payments.filter((p) => p.orderId === orderId),
        refunds: refunds.filter((r) => r.orderId === orderId),
      }
    },

    reset() {
      state.replace(fresh())
    },
  }
}

const answer = (payment) => ({
  paymentId: payment.paymentId,
  status: payment.status,
  cardLast4: payment.cardLast4,
})
