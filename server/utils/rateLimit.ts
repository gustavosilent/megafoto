import type { H3Event } from 'h3'

interface RateBucketEntry {
  count: number
  resetAt: number
}

const buckets = new Map<string, RateBucketEntry>()
const MAX_BUCKETS = 5000

function getClientIp(event: H3Event): string {
  const xff = getHeader(event, 'x-forwarded-for')
  if (xff) {
    const first = xff.split(',')[0]?.trim()
    if (first) return first
  }
  const realIp = getHeader(event, 'x-real-ip')?.trim()
  if (realIp) return realIp
  return getRequestIP(event) || 'unknown'
}

function pruneExpired(now: number): void {
  if (buckets.size < MAX_BUCKETS) return
  for (const [key, entry] of buckets.entries()) {
    if (entry.resetAt <= now) {
      buckets.delete(key)
    }
  }
}

export function assertRateLimit(
  event: H3Event,
  options: { bucket: string; limit: number; windowMs: number }
): void {
  const now = Date.now()
  pruneExpired(now)

  const ip = getClientIp(event)
  const key = `${options.bucket}:${ip}`
  const existing = buckets.get(key)

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + options.windowMs })
    return
  }

  existing.count += 1
  if (existing.count > options.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
    setHeader(event, 'Retry-After', retryAfterSec)
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      message: `Muitas requisições seguidas. Tente novamente em ${retryAfterSec}s.`
    })
  }
}
