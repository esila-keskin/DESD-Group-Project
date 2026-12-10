import { fileURLToPath } from 'node:url'

import { createJsonServer } from '../shared/http.mjs'
import { createPaymentHandler } from './app.js'
import { createPaymentStore } from './payment-store.js'

const store = createPaymentStore({
  statePath: fileURLToPath(new URL('./data/payments-state.json', import.meta.url)),
})

const port = Number(process.env.PORT ?? 4002)
createJsonServer(createPaymentHandler(store)).listen(port, () => {
  console.log(`Payment simulator on http://localhost:${port} (test cards only)`)
})
