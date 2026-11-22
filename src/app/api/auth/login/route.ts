import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { createSession, MAX_LOGIN_PASSWORD_LENGTH, normalizeLoginEmail, SESSION_COOKIE_NAME, SESSION_COOKIE_MAX_AGE, verifyPassword } from '@/lib/auth'
import { clientAddress, consumeThrottle, HOUR, MINUTE, releaseThrottle } from '@/lib/durable-throttle'
import { fromThisSite } from '@/lib/same-origin'
import { readLoginBody } from './body'

const CLIENT_RULE = { windowMs: 15 * MINUTE, max: 10 }
const ACCOUNT_CLIENT_RULE = { windowMs: 15 * MINUTE, max: 5 }
const ACCOUNT_RULE = { windowMs: HOUR, max: 50 }

function tooMany(retryAfterSec: number, message: string) {
  return NextResponse.json(
    { error: `${message} Try again in ${retryAfterSec} seconds.` },
    { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
  )
}

export async function POST(req: NextRequest) {
  if (!fromThisSite(req)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  const mediaType = req.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
  if (mediaType !== 'application/json') {
    return NextResponse.json({ error: 'Content-Type must be application/json.' }, { status: 415 })
  }

  try {
    return await signIn(req, clientAddress(req))
  } catch {
    console.error('[auth/login] Sign-in failed.')
    return NextResponse.json({ error: 'Could not sign in.' }, { status: 500 })
  }
}

async function signIn(req: NextRequest, client: string) {
  const ipCheck = await consumeThrottle('login:ip', client, CLIENT_RULE)
  if (!ipCheck.allowed) return tooMany(ipCheck.retryAfterSec, 'Too many login attempts.')

  let body
  try {
    const text = await readLoginBody(req)
    if (text === null) return NextResponse.json({ error: 'Request body is too large.' }, { status: 413 })
    body = JSON.parse(text)
  } catch {
    body = null
  }
  if (!body) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
  const email = normalizeLoginEmail(String(body?.email ?? ''))
  const password = String(body?.password ?? '')
  if (!email || !password) {
    return NextResponse.json(
      { error: 'Email and password are required' },
      { status: 400 }
    )
  }

  if (email.length > 254 || password.length > MAX_LOGIN_PASSWORD_LENGTH) {
    return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
  }

  const accountClient = `${email}\u0000${client}`
  const accountClientCheck = await consumeThrottle('login:account-client', accountClient, ACCOUNT_CLIENT_RULE)
  let accountCheck: Awaited<ReturnType<typeof consumeThrottle>> | undefined
  let accountClientAction: 'decrement' | 'clear' | 'keep' = 'decrement'
  try {
    if (!accountClientCheck.allowed) {
      return tooMany(accountClientCheck.retryAfterSec, 'Too many failed login attempts for this account.')
    }

    // A blocked client cannot spend the shared account limit.
    accountCheck = await consumeThrottle('login:account', email, ACCOUNT_RULE)
    if (!accountCheck.allowed) {
      return tooMany(accountCheck.retryAfterSec, 'Too many failed login attempts for this account.')
    }

    const user = await db.user.findUnique({ where: { email } })
    const valid = await verifyPassword(password, user?.password)
    if (!user || !valid) {
      accountClientAction = 'keep'
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }

    const token = await createSession(user.id)
    const res = NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    })
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_COOKIE_MAX_AGE,
    })
    // Resetting failures requires clearing the shared count of failures and pending attempts.
    accountClientAction = 'clear'
    return res
  } finally {
    if (accountClientAction !== 'keep') {
      const releases = await Promise.allSettled([
        releaseThrottle('login:account-client', accountClient, accountClientCheck, accountClientAction),
        accountCheck && releaseThrottle('login:account', email, accountCheck, 'decrement'),
      ])
      if (releases.some(release => release.status === 'rejected')) {
        console.error('[auth/login] Throttle release failed.')
      }
    }
  }
}
