interface RateLimitOptions {
  windowMs: number
  max: number
}

const tracker = new Map<string, { count: number; resetAt: number }>()

export function checkRateLimit(
  key: string,
  options: RateLimitOptions = { windowMs: 10 * 60 * 1000, max: 5 }
): { allowed: boolean; resetAt: number } {
  const now = Date.now()
  const record = tracker.get(key)

  if (!record || now > record.resetAt) {
    const resetAt = now + options.windowMs
    tracker.set(key, { count: 1, resetAt })
    return { allowed: true, resetAt }
  }

  if (record.count >= options.max) return { allowed: false, resetAt: record.resetAt }

  record.count += 1
  return { allowed: true, resetAt: record.resetAt }
}

export function releaseRateLimit(key: string, resetAt: number, action: 'clear' | 'decrement'): void {
  const record = tracker.get(key)
  if (!record || record.resetAt !== resetAt) return
  if (action === 'clear') tracker.delete(key)
  else record.count = Math.max(0, record.count - 1)
}

if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now()
    for (const [key, record] of tracker.entries()) {
      if (now > record.resetAt) {
        tracker.delete(key)
      }
    }
  }, 5 * 60 * 1000)
}
