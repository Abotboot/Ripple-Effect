import { cookies } from 'next/headers'
import { db } from './db'
import { scrypt, scryptSync, randomBytes, timingSafeEqual, createHash } from 'crypto'
import { promisify } from 'node:util'

const SCRYPT_KEYLEN = 64
const SCRYPT_SALTLEN = 16
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 }
// Reset legacy hashes with scripts/maintenance/create-admin.ts.
const SCRYPT_FORMAT = new RegExp(`^scrypt:[0-9a-fA-F]{${SCRYPT_SALTLEN * 2}}:[0-9a-fA-F]{${SCRYPT_KEYLEN * 2}}$`)
const TIMING_DECOY = `scrypt:${'00'.repeat(SCRYPT_SALTLEN)}:${'00'.repeat(SCRYPT_KEYLEN)}`
const deriveKey = promisify((password: string, salt: Buffer, done: (error: Error | null, key: Buffer) => void) => {
  scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, done)
})

export const MAX_LOGIN_PASSWORD_LENGTH = 1024

export function normalizeLoginEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function hashPassword(s: string): string {
  const salt = randomBytes(SCRYPT_SALTLEN)
  const hash = scryptSync(s, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS)
  return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`
}

export function isPasswordHash(stored: string | null | undefined): stored is string {
  return typeof stored === 'string' && SCRYPT_FORMAT.test(stored)
}

export async function verifyPassword(s: string, stored: string | null | undefined): Promise<boolean> {
  // Match verification timing for accounts without a usable hash.
  const usable = isPasswordHash(stored)
  const [, salt, expectedHash] = (usable ? stored : TIMING_DECOY).split(':')
  const hash = await deriveKey(s, Buffer.from(salt, 'hex'))

  return timingSafeEqual(hash, Buffer.from(expectedHash, 'hex')) && usable
}

const SESSION_COOKIE = 'ag_session'
const SESSION_TTL_HOURS = 12

// Store digests so database values cannot be replayed as cookies.
function sessionDigest(token: string): string {
  return 'sha256:' + createHash('sha256').update(token).digest('hex')
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await db.session.create({
    data: { token: sessionDigest(token), userId, expiresAt: new Date(Date.now() + SESSION_TTL_HOURS * 3600_000) },
  })
  return token
}

export async function getSession(token?: string) {
  if (!token || token.length > 128) return null
  const digest = sessionDigest(token)
  const session = await db.session.findUnique({ where: { token: digest } })
  if (!session) return null
  if (session.expiresAt < new Date()) {
    await db.session.delete({ where: { token: digest } }).catch(() => {})
    return null
  }
  return session
}

export async function destroySession(token?: string) {
  if (!token || token.length > 128) return
  await db.session.deleteMany({ where: { token: sessionDigest(token) } })
}

export async function requireAdmin(): Promise<{ id: string; email: string; name: string; role: string } | null> {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  const session = await getSession(token)
  if (!session) return null
  const user = await db.user.findUnique({ where: { id: session.userId } })
  if (!user || user.role !== 'admin') return null
  return { id: user.id, email: user.email, name: user.name, role: user.role }
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE
export const SESSION_COOKIE_MAX_AGE = SESSION_TTL_HOURS * 3600
