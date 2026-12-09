import { fileURLToPath } from 'node:url'

import { createJsonServer } from '../shared/http.mjs'
import { createNotificationsHandler } from './app.js'
import { createOutboxStore } from './outbox-store.js'

const store = createOutboxStore({
  statePath: fileURLToPath(new URL('./data/outbox-state.json', import.meta.url)),
})

const port = Number(process.env.PORT ?? 4003)
createJsonServer(createNotificationsHandler(store)).listen(port, () => {
  console.log(`Notification outbox on http://localhost:${port}`)
})
