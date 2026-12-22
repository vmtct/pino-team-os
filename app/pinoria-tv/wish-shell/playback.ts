export type Timing = 'J' | 'L'

export function phaseDelay(mode: Timing, now: number, frame: number | null) {
  if (mode === 'J' || frame === null) return 0
  return Math.max(0, 8 - Math.max(0, now - frame))
}

// Only the validated Base URL is eligible. Never concatenate different revisions.
export async function bufferBase(url: string, signal: AbortSignal, request = fetch) {
  const limit = 80 * 1024 * 1024
  const chunk = 2 * 1024 * 1024
  let offset = 0
  let size = 0
  let etag: string | null = null
  const parts: Blob[] = []
  do {
    const response = await request(url, {
      signal, credentials: 'omit', redirect: 'error',
      headers: { Range: 'bytes=' + offset + '-' + (offset + chunk - 1) },
    })
    const range = response.headers.get('Content-Range')?.match(/^bytes (\d+)-(\d+)\/(\d+)$/)
    const tag = response.headers.get('ETag')
    if (response.status !== 206 || !range || Number(range[1]) !== offset ||
        Number(range[3]) > limit || Number(range[2]) !== Math.min(offset + chunk, Number(range[3])) - 1 ||
        (offset && (size !== Number(range[3]) || tag !== etag))) {
      await response.body?.cancel()
      return null
    }
    size = Number(range[3])
    etag = tag
    const part = await response.blob()
    if (signal.aborted || !part.size || part.size !== Number(range[2]) + 1 - offset) return null
    parts.push(part)
    offset += part.size
  } while (offset < size)
  return new Blob(parts, {type: url.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4'})
}
