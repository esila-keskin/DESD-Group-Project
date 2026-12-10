// Calls one of the three local services. Never throws: if the service is down
// or takes longer than 3 seconds, the answer is { status: 0 } so the worker
// can decide what to do in one place.
export async function postJson(url, body, timeoutMs = 3000) {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const text = await response.text()
    let parsed = {}
    try {
      parsed = text ? JSON.parse(text) : {}
    } catch {
      parsed = { error: text }
    }
    return { status: response.status, body: parsed }
  } catch (err) {
    return { status: 0, body: { error: err.message } }
  }
}
