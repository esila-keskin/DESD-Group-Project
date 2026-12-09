import { isNonEmptyString } from '../shared/http.mjs'
import { itemsProblem } from './stock-store.js'

export function createInventoryHandler(store) {
  return async ({ method, path, body }) => {
    const route = `${method} ${path}`

    if (route === 'GET /health') return { status: 200, body: { status: 'ok', service: 'inventory' } }

    if (route === 'GET /stock') return { status: 200, body: { stock: store.getStock() } }

    if (route === 'POST /stock/check') {
      const problem = itemsProblem(body.items)
      if (problem) return { status: 400, body: { error: problem } }
      return { status: 200, body: store.check(body.items) }
    }

    if (route === 'POST /deductions') {
      if (!isNonEmptyString(body.orderId)) return { status: 400, body: { error: 'orderId is required' } }
      const problem = itemsProblem(body.items)
      if (problem) return { status: 400, body: { error: problem } }
      return store.deduct(body.orderId, body.items)
    }

    // For testing only: puts stock back to test-data/stock.json.
    if (route === 'POST /reset') return { status: 200, body: { stock: store.reset() } }

    return undefined
  }
}
