const LOGIN_BODY_LIMIT = 4096

export function exceedsLoginBodyLimit(bytes: number): boolean {
  return bytes > LOGIN_BODY_LIMIT
}

export async function readLoginBody(req: Request): Promise<string | null> {
  if (exceedsLoginBodyLimit(Number(req.headers.get('content-length')))) return null
  if (!req.body) return ''

  const reader = req.body.getReader()
  const decoder = new TextDecoder()
  let body = ''
  let bytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return body + decoder.decode()
      bytes += value.byteLength
      if (exceedsLoginBodyLimit(bytes)) {
        void reader.cancel().catch(() => {})
        return null
      }
      body += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
}
