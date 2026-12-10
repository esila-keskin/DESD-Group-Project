import { isNonEmptyString, isPositiveWholeNumber, jsonFileState } from '../shared/http.mjs'

export function createStockStore({ initialStock, statePath }) {
  const fresh = () => ({ stock: { ...initialStock }, processedOrders: {} })
  const state = jsonFileState(statePath, fresh)

  const available = (productId) => state.get().stock[productId] ?? 0

  function findShortItems(items) {
    return items
      .filter((item) => item.quantity > available(item.productId))
      .map((item) => ({
        productId: item.productId,
        productName: item.productName,
        requested: item.quantity,
        available: available(item.productId),
      }))
  }

  return {
    getStock: () => ({ ...state.get().stock }),

    check(items) {
      const shortItems = findShortItems(items)
      return { stockOk: shortItems.length === 0, shortItems }
    },

    // All or nothing: if any line is short, nothing is taken. The same
    // orderId is only ever deducted once, because Camunda can hand a job out
    // again if the worker stops before completing it.
    deduct(orderId, items) {
      const previous = state.get().processedOrders[orderId]
      if (previous) return { status: 200, body: previous }

      const shortItems = findShortItems(items)
      if (shortItems.length > 0) {
        return { status: 409, body: { error: 'INSUFFICIENT_STOCK', shortItems } }
      }

      const { stock, processedOrders } = state.get()
      for (const item of items) stock[item.productId] -= item.quantity
      const result = { orderId, remaining: { ...stock } }
      processedOrders[orderId] = result
      state.save()
      return { status: 201, body: result }
    },

    reset() {
      state.replace(fresh())
      return { ...state.get().stock }
    },
  }
}

// Returns a message for the first problem found, or null if the items are fine.
export function itemsProblem(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return 'items must be a non-empty list'
  }
  for (const item of items) {
    if (!isNonEmptyString(item?.productId)) return 'each item needs a productId'
    if (!isPositiveWholeNumber(item.quantity)) {
      return `quantity for ${item.productId} must be a positive whole number`
    }
  }
  return null
}
