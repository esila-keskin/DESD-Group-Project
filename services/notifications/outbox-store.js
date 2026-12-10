import { isNonEmptyString, jsonFileState, nextId } from '../shared/http.mjs'

export const RECIPIENT_TYPES = ['customer', 'producer']

// Stands in for an email service. Messages are written to an outbox that can
// be read back, so tests can check exactly what each person would receive.
export function createOutboxStore({ statePath } = {}) {
  const fresh = () => ({ messages: [] })
  const state = jsonFileState(statePath, fresh)

  return {
    // The same message to the same person for the same order is stored once,
    // so a repeated job does not send it twice.
    send({ orderId, recipientType, recipientId, subject, body }) {
      const { messages } = state.get()
      const previous = messages.find(
        (m) =>
          m.orderId === orderId &&
          m.recipientType === recipientType &&
          m.recipientId === recipientId &&
          m.subject === subject,
      )
      if (previous) return { status: 200, body: previous }

      const message = {
        notificationId: nextId('MSG', messages),
        orderId,
        recipientType,
        recipientId,
        subject,
        body,
        createdAt: new Date().toISOString(),
      }
      messages.push(message)
      state.save()
      return { status: 201, body: message }
    },

    forOrder: (orderId) => state.get().messages.filter((m) => m.orderId === orderId),

    reset() {
      state.replace(fresh())
    },
  }
}

export function messageProblem(body) {
  for (const field of ['orderId', 'recipientId', 'subject', 'body']) {
    if (!isNonEmptyString(body[field])) return `${field} is required`
  }
  if (!RECIPIENT_TYPES.includes(body.recipientType)) {
    return 'recipientType must be customer or producer'
  }
  return null
}
