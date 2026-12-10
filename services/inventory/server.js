import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { createJsonServer } from '../shared/http.mjs'
import { createInventoryHandler } from './app.js'
import { createStockStore } from './stock-store.js'

const initialStock = JSON.parse(
  readFileSync(new URL('../../test-data/stock.json', import.meta.url), 'utf8'),
)

const store = createStockStore({
  initialStock,
  statePath: fileURLToPath(new URL('./data/stock-state.json', import.meta.url)),
})

const port = Number(process.env.PORT ?? 4001)
createJsonServer(createInventoryHandler(store)).listen(port, () => {
  console.log(`Inventory service on http://localhost:${port}`)
})
