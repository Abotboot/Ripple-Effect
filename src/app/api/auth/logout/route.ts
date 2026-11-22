import { NextRequest, NextResponse } from 'next/server'
import { destroySession, SESSION_COOKIE_NAME } from '@/lib/auth'
import { fromThisSite } from '@/lib/same-origin'
import { cookies } from 'next/headers'

export async function POST(req: NextRequest) {
  if (!fromThisSite(req)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  const store = await cookies()
  const token = store.get(SESSION_COOKIE_NAME)?.value
  try {
    await destroySession(token)
  } catch {
    console.error('[auth/logout] Session deletion failed.')
    return NextResponse.json({ error: 'Could not sign out.' }, { status: 500 })
  }
  const res = NextResponse.json({ ok: true })
  res.cookies.delete(SESSION_COOKIE_NAME)
  return res
}
