import { messageProblem } from './outbox-store.js'

export function createNotificationsHandler(store) {
  return async ({ method, path, query, body }) => {
    const route = `${method} ${path}`

    if (route === 'GET /health') return { status: 200, body: { status: 'ok', service: 'notifications' } }

    if (route === 'POST /notifications') {
      const problem = messageProblem(body)
      if (problem) return { status: 400, body: { error: problem } }
      return store.send(body)
    }

    if (route === 'GET /notifications') {
      const orderId = query.get('orderId')
      if (!orderId) return { status: 400, body: { error: 'orderId query parameter is required' } }
      return { status: 200, body: { messages: store.forOrder(orderId) } }
    }

    // For testing only: empties the outbox.
    if (route === 'POST /reset') {
      store.reset()
      return { status: 200, body: { messages: [] } }
    }

    return undefined
  }
}
