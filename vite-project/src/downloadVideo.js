const PART_SIZE = 512 * 1024
const PARALLEL = 4
const RETRIES = 8
const STALL_MS = 20_000
const CACHE_NAME = 'hero-video'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Storage can be unavailable (private windows, full disk); then parts are
// simply not remembered.
async function openCache() {
  try {
    return await caches.open(CACHE_NAME)
  } catch {
    return null
  }
}

/** Downloads one byte range, giving up if no data arrives for a while. */
async function fetchPart(url, index, signal, onBytes) {
  const abort = new AbortController()
  const cancel = () => abort.abort()
  signal.addEventListener('abort', cancel, { once: true })
  let stallTimer = setTimeout(cancel, STALL_MS)
  let received = 0

  try {
    const start = index * PART_SIZE
    const response = await fetch(url, {
      signal: abort.signal,
      cache: 'no-store', // finished parts go into our own cache instead
      headers: { Range: `bytes=${start}-${start + PART_SIZE - 1}` },
    })
    if (!response.ok) throw new Error(`${url}: ${response.status}`)

    const chunks = []
    const reader = response.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      clearTimeout(stallTimer)
      stallTimer = setTimeout(cancel, STALL_MS)
      chunks.push(value)
      received += value.length
      onBytes(value.length)
    }

    // A server without range support answers 200 with the whole file.
    const whole = response.status === 200
    const total = whole
      ? received
      : Number(response.headers.get('Content-Range').split('/')[1])
    const expected = whole ? total : Math.min(PART_SIZE, total - start)
    if (received !== expected) throw new Error(`${url}: incomplete part`)
    return { blob: new Blob(chunks), total, whole }
  } catch (error) {
    onBytes(-received)
    throw error
  } finally {
    clearTimeout(stallTimer)
    signal.removeEventListener('abort', cancel)
  }
}

/**
 * Downloads a video in small parts and returns it as a blob. Finished parts
 * are kept in the browser, so a dropped connection or a page reload continues
 * where it stopped, and a returning visitor needs no download at all.
 */
export async function downloadVideo(url, signal, onProgress = () => {}) {
  // index.html may have started this one before any script was loaded.
  const early = window.earlyVideo
  if (early?.url === url) {
    const blob = await early.blob
    if (blob) return blob
  }

  const cache = await openCache()
  const keyOf = (index) => `${url}?part=${index}`
  let loaded = 0
  let total = 0

  const addBytes = (bytes) => {
    loaded += bytes
    if (total) onProgress(Math.min(loaded / total, 1))
  }

  const getPart = async (index) => {
    try {
      const saved = await cache?.match(keyOf(index))
      if (saved) {
        // Copied into memory: Safari can lose blobs backed by its cache.
        const blob = new Blob([await saved.arrayBuffer()])
        addBytes(blob.size)
        return { blob, total: Number(saved.headers.get('X-Total')), whole: false }
      }
    } catch {
      // Unreadable: download it again.
    }

    for (let attempt = 1; ; attempt++) {
      try {
        const part = await fetchPart(url, index, signal, addBytes)
        if (!part.whole) {
          const copy = new Response(part.blob, { headers: { 'X-Total': String(part.total) } })
          cache?.put(keyOf(index), copy).catch(() => {})
        }
        return part
      } catch (error) {
        if (signal.aborted || attempt === RETRIES) throw error
        await wait(Math.min(1000 * attempt, 5000))
      }
    }
  }

  const first = await getPart(0)
  total = first.total
  if (first.whole) return new Blob([first.blob], { type: 'video/mp4' })
  addBytes(0)

  const parts = [first.blob]
  const count = Math.ceil(total / PART_SIZE)
  let next = 1
  const worker = async () => {
    while (next < count) {
      const index = next++
      parts[index] = (await getPart(index)).blob
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker))
  return new Blob(parts, { type: 'video/mp4' })
}
