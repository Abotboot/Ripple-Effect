import { createHash } from 'crypto'
import type { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { checkRateLimit, releaseRateLimit } from '@/lib/rate-limit'

export type ThrottleRule = { windowMs: number; max: number }
export type ThrottleResult = { allowed: boolean; retryAfterSec: number }
type ThrottleReservation = ThrottleResult & { window: Date | number | null }

const PEPPER = process.env.THROTTLE_KEY_SECRET ?? 'ripple-throttle-v1'
let warnedFallback = false

function digest(scope: string, identifier: string): string {
  return createHash('sha256').update(`${PEPPER}\u0000${scope}\u0000${identifier}`).digest('hex')
}

function retryAfterSeconds(resetAt: number): number {
  return Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))
}

function isMissingThrottleTable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const candidate = error as { code?: unknown; meta?: { code?: unknown } }
  // P2010 wraps PostgreSQL's undefined-table error.
  return candidate.code === 'P2021' || (candidate.code === 'P2010' && candidate.meta?.code === '42P01')
}

export async function consumeThrottle(scope: string, identifier: string, rule: ThrottleRule): Promise<ThrottleReservation> {
  const key = digest(scope, identifier)
  const windowSeconds = Math.ceil(rule.windowMs / 1000)
  try {
    const rows = await db.$queryRaw<Array<{ count: number; windowStart: Date }>>`
      INSERT INTO "RequestThrottle" ("key", "count", "windowStart")
      VALUES (${key}, 1, NOW())
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RequestThrottle"."windowStart" <= NOW() - make_interval(secs => ${windowSeconds}::int)
                       THEN 1 ELSE "RequestThrottle"."count" + 1 END,
        "windowStart" = CASE WHEN "RequestThrottle"."windowStart" <= NOW() - make_interval(secs => ${windowSeconds}::int)
                             THEN NOW() ELSE "RequestThrottle"."windowStart" END
      RETURNING "count", "windowStart"`
    const row = rows[0]
    if (Math.random() < 0.02) {
      // Sample cleanup to limit the table's growth.
      void db.$executeRaw`DELETE FROM "RequestThrottle" WHERE "windowStart" < NOW() - INTERVAL '2 days'`.catch(() => {})
    }
    const resetAt = row.windowStart.getTime() + rule.windowMs
    return { allowed: row.count <= rule.max, retryAfterSec: retryAfterSeconds(resetAt), window: row.windowStart }
  } catch (error) {
    if (!isMissingThrottleTable(error)) throw error
    if (!warnedFallback) {
      warnedFallback = true
      console.warn('[throttle] RequestThrottle table missing; using per-process limits until migrations are applied.')
    }
    const { allowed, resetAt } = checkRateLimit(key, rule)
    return { allowed, retryAfterSec: retryAfterSeconds(resetAt), window: allowed ? resetAt : null }
  }
}

export async function releaseThrottle(
  scope: string,
  identifier: string,
  { window }: ThrottleReservation,
  action: 'clear' | 'decrement'
): Promise<void> {
  if (window === null) return
  const key = digest(scope, identifier)
  if (typeof window === 'number') {
    releaseRateLimit(key, window, action)
    return
  }

  // A late release must leave the next window untouched.
  try {
    if (action === 'clear') {
      await db.$executeRaw`DELETE FROM "RequestThrottle" WHERE "key" = ${key} AND "windowStart" = ${window}`
    } else {
      await db.$executeRaw`UPDATE "RequestThrottle" SET "count" = "count" - 1
        WHERE "key" = ${key} AND "windowStart" = ${window} AND "count" > 0`
    }
  } catch (error) {
    if (!isMissingThrottleTable(error)) throw error
  }
}

// Count rejected requests toward every rule to limit bursts.
export async function consumeThrottles(checks: Array<[scope: string, identifier: string, rule: ThrottleRule]>): Promise<ThrottleResult> {
  let result: ThrottleResult = { allowed: true, retryAfterSec: 0 }
  for (const [scope, identifier, rule] of checks) {
    const next = await consumeThrottle(scope, identifier, rule)
    if (!next.allowed) result = { allowed: false, retryAfterSec: Math.max(result.retryAfterSec, next.retryAfterSec) }
  }
  return result
}

export function clientAddress(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() || req.headers.get('x-real-ip')?.trim() || 'unknown'
}

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
