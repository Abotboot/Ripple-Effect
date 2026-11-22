import { strict as assert } from 'node:assert'
import * as nodeModule from 'node:module'

async function main() {
  // Node needs extensions for these imports.
  const hooks = nodeModule.registerHooks?.({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith('../../src/')) return nextResolve(`${specifier}.ts`, context)
      if (context.parentURL?.endsWith('/src/lib/auth.ts')) {
        if (specifier === './db') return nextResolve('./db.ts', context)
        if (specifier === 'next/headers') return nextResolve('next/headers.js', context)
      }
      return nextResolve(specifier, context)
    },
  })
  const { matchesOrigin } = await import('../../src/lib/same-origin')
  const { exceedsLoginBodyLimit, readLoginBody } = await import('../../src/app/api/auth/login/body')
  const { hashPassword, isPasswordHash, verifyPassword } = await import('../../src/lib/auth')
  hooks?.deregister()

  const origin = 'https://example.org'
  const trusted = `${origin}, https://www.example.org`
  assert.equal(matchesOrigin('http://localhost:3000', 'localhost:3000', null), true)
  assert.equal(matchesOrigin(origin, 'example.org', null), true)
  assert.equal(matchesOrigin(origin, 'other.example.org', null), false)
  assert.equal(matchesOrigin(null, 'example.org', null), false)
  assert.equal(matchesOrigin(origin, 'proxy.internal', 'example.org'), true)
  assert.equal(matchesOrigin(origin, 'example.org', 'proxy.internal'), false)
  assert.equal(matchesOrigin(origin, 'proxy.internal', ' EXAMPLE.ORG:443 , proxy.internal'), true)
  assert.equal(matchesOrigin(origin, 'example.org', ' proxy.internal, example.org'), false)
  assert.equal(matchesOrigin('https://EXAMPLE.ORG:443', 'example.org', null), true)
  assert.equal(matchesOrigin('http://localhost', 'LOCALHOST:80', null), true)
  assert.equal(matchesOrigin('http://localhost:80', 'localhost', null), true)
  assert.equal(matchesOrigin(origin, 'example.org:80', null), false)
  assert.equal(matchesOrigin('http://example.org', 'example.org:443', null), false)
  assert.equal(matchesOrigin('http://localhost:3000', 'localhost:3001', null), false)
  assert.equal(matchesOrigin('https://www.example.org', 'proxy.internal', null, trusted), true)
  assert.equal(matchesOrigin('http://example.org', 'example.org', null, trusted), false)
  assert.equal(matchesOrigin('https://EXAMPLE.ORG', 'example.org', null, trusted), false)
  assert.equal(matchesOrigin('https://example.org:443', 'example.org', null, trusted), false)
  assert.equal(matchesOrigin(null, 'example.org', null, trusted), false)
  assert.equal(matchesOrigin(origin, 'example.org', null, ''), false)

  const localhost = 'http://localhost:3000'
  const atLimit = 'é'.repeat(2048)
  assert.equal(exceedsLoginBodyLimit(4096), false)
  assert.equal(exceedsLoginBodyLimit(4097), true)
  assert.equal(await readLoginBody(new Request(localhost, { method: 'POST', body: atLimit })), atLimit)
  assert.equal(await readLoginBody(new Request(localhost, {
    method: 'POST', body: `${atLimit}a`, headers: { 'content-length': '4096' },
  })), null)
  assert.equal(await readLoginBody(new Request(localhost, {
    method: 'POST', headers: { 'content-length': '4097' },
  })), null)

  const password = 'self-check test password'
  const stored = hashPassword(password)
  const malformed = `scrypt:zz${stored.slice('scrypt:00'.length)}`
  assert.equal(isPasswordHash(stored), true)
  assert.equal(isPasswordHash(malformed), false)
  assert.equal(isPasswordHash('scrypt:00'), false)
  assert.equal(await verifyPassword(password, stored), true)
  assert.equal(await verifyPassword('wrong password', stored), false)
  assert.equal(await verifyPassword(password, malformed), false)
  assert.equal(await verifyPassword(password, undefined), false)

  console.log('Security self-check passed.')
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
