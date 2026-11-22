import type { NextRequest } from 'next/server'

export function matchesOrigin(
  origin: string | null,
  host: string | null,
  forwardedHost: string | null,
  trustedOrigins?: string
): boolean {
  if (!origin || origin === 'null') return false
  if (trustedOrigins !== undefined) {
    return trustedOrigins.split(',').some(allowed => allowed.trim() === origin)
  }
  try {
    const { host: originHost, protocol } = new URL(origin)
    const requestHost = (forwardedHost?.split(',', 1)[0] ?? host)?.trim().toLowerCase()
    if (!requestHost) return false
    const defaultPort = protocol === 'https:' ? ':443' : protocol === 'http:' ? ':80' : ''
    const normalizedHost = defaultPort && requestHost.endsWith(defaultPort)
      ? requestHost.slice(0, -defaultPort.length)
      : requestHost
    return originHost.toLowerCase() === normalizedHost
  } catch {
    return false
  }
}

export function fromThisSite(req: NextRequest): boolean {
  return matchesOrigin(
    req.headers.get('origin'),
    req.headers.get('host'),
    req.headers.get('x-forwarded-host'),
    process.env.TRUSTED_ORIGINS
  )
}
