
// De-duplicates identical GET requests made at (almost) the same time.
// The dashboard renders eight widgets that each loaded /api/applications
// or /api/jobs on their own — eight requests for two datasets. Each caller
// now gets a clone of one shared response; the cached original is never
// read, so it can be cloned any number of times.

const TTL_MS = 5_000
const cache = new Map<string, { at: number; response: Promise<Response> }>()

export async function sharedFetch(url: string): Promise<Response> {
  const now = Date.now()
  const hit = cache.get(url)
  if (!hit || now - hit.at > TTL_MS) {
    const response = fetch(url)
    cache.set(url, { at: now, response })
    response.catch(() => cache.delete(url))
  }
  const response = await cache.get(url)!.response
  return response.clone()
}
