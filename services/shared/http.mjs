import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname } from 'node:path'

// Each service only says what to do with a request. This file turns that into
// a JSON HTTP server, so the three services share one way of reading bodies
// and answering errors.
export function createJsonServer(handle) {
  return createServer(async (req, res) => {
    let result
    try {
      const url = new URL(req.url, 'http://localhost')
      const body = req.method === 'POST' ? await readBody(req) : undefined
      result = await handle({
        method: req.method,
        path: url.pathname,
        query: url.searchParams,
        body,
      })
    } catch (err) {
      if (err instanceof SyntaxError) {
        result = { status: 400, body: { error: 'Request body must be valid JSON' } }
      } else {
        console.error(err)
        result = { status: 500, body: { error: 'Internal error' } }
      }
    }
    result ??= { status: 404, body: { error: 'Not found' } }
    // charset is stated so clients such as Windows PowerShell 5.1 show £ correctly
    res.writeHead(result.status, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(result.body))
  })
}

async function readBody(req) {
  let text = ''
  for await (const chunk of req) text += chunk
  return text.trim() === '' ? {} : JSON.parse(text)
}

// State is kept in a JSON file so it survives a restart. Without a path
// (in the unit tests) it stays in memory only.
export function jsonFileState(path, makeFresh) {
  let state = path && existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : makeFresh()
  return {
    get: () => state,
    replace(next) {
      state = next
      this.save()
    },
    save() {
      if (!path) return
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, JSON.stringify(state, null, 2))
    },
  }
}

export const isNonEmptyString = (value) =>
  typeof value === 'string' && value.trim() !== ''

export const isPositiveWholeNumber = (value) =>
  Number.isInteger(value) && value > 0

export const nextId = (prefix, list) =>
  `${prefix}-${String(list.length + 1).padStart(4, '0')}`
