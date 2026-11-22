'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

export function LoginForm() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      })
      if (!res.ok) {
        if (res.status === 429) {
          const seconds = Number(res.headers.get('Retry-After'))
          setError(Number.isInteger(seconds) && seconds > 0
            ? `Too many attempts. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`
            : 'Too many attempts. Try again later.')
        } else if (res.status === 401) {
          setError('Wrong email or password.')
        } else if (res.status === 400) {
          setError('Check your email and password and try again.')
        } else if (res.status === 413) {
          setError('Your sign-in details are too long. Check them and try again.')
        } else if (res.status === 403 || res.status === 415) {
          setError('Could not sign in. Reload the page and try again.')
        } else {
          setError('Could not sign in. Try again.')
        }
        return
      }
      router.refresh()
    } catch {
      setError('Could not sign in. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="desk desk--login">
      <form className="desk-card login" method="post" onSubmit={submit}>
        <h1>Crew login</h1>
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label className="field">
          <span>Password</span>
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && <p className="desk-error" role="alert">{error}</p>}
        <button className="pill pill--mint" type="submit" disabled={!mounted || busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  )
}
