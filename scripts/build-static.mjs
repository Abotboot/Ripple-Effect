import { access, cp, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { resolve, sep } from 'node:path'

const root = process.cwd()
const site = resolve(root, 'build/public-site')
const origin = new URL(process.env.CREW_ORIGIN || 'https://arei-web.onrender.com')
if (origin.username || origin.password || (origin.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(origin.hostname))) {
  throw new Error('CREW_ORIGIN must use HTTPS.')
}
const crew = new URL('/admin', origin).href
const res = await fetch(new URL('/api/publication', origin), { signal: AbortSignal.timeout(150000) })
if (!res.ok) throw new Error(`Could not load published posts (HTTP ${res.status}). Keeping previous output.`)
const posts = await res.json()
if (!Array.isArray(posts) || posts.some(post => !post || !/^[a-z0-9-]+$/.test(post.slug) || typeof post.body !== 'string')) {
  throw new Error('Invalid publication response.')
}

await rm(site, { recursive: true, force: true })
await mkdir(resolve(site, 'app/blog'), { recursive: true })
await cp('public', resolve(site, 'public'), { recursive: true })
await cp('src/app/icon.png', resolve(site, 'app/icon.png'))
await writeFile(resolve(site, 'publication.json'), JSON.stringify(posts))
await writeFile(resolve(site, 'next.config.mjs'), "export default { output: 'export', trailingSlash: true }\n")
await writeFile(resolve(site, 'postcss.config.mjs'), "export { default } from '../../postcss.config.mjs'\n")
await writeFile(resolve(site, 'tsconfig.json'), JSON.stringify({
  extends: '../../tsconfig.json',
  compilerOptions: { paths: { '@/lib/posts': ['./posts.ts'], '@/*': ['../../src/*'] } },
  include: ['next-env.d.ts', 'app/**/*.tsx', '.next/types/**/*.ts'],
  exclude: ['node_modules'],
}))
await writeFile(resolve(site, 'posts.ts'), `
import data from './publication.json'
import type { PostCard } from '../../src/lib/posts'
export type { PostCard } from '../../src/lib/posts'
const posts = data as (PostCard & { body: string; announce: boolean })[]
export const publishedPosts = (limit?: number) => posts.slice(0, limit ?? posts.length)
export const publishedPost = (slug: string) => posts.find(post => post.slug === slug) ?? null
export const currentAnnouncement = () => posts.find(post => post.announce) ?? null
`)
await writeFile(resolve(site, 'app/layout.tsx'), "export { default, metadata, viewport } from '@/app/layout'\n")
await writeFile(resolve(site, 'app/page.tsx'), "export { default } from '@/app/page'\n")
await writeFile(resolve(site, 'app/not-found.tsx'), "export { default } from '@/app/not-found'\n")
await writeFile(resolve(site, 'app/blog/page.tsx'), "export { default, metadata } from '@/app/blog/page'\n")
if (posts.length) {
  await mkdir(resolve(site, 'app/blog/[slug]'))
  await writeFile(resolve(site, 'app/blog/[slug]/page.tsx'), `
export { default, generateMetadata } from '@/app/blog/[slug]/page'
export function generateStaticParams() { return ${JSON.stringify(posts.map(({ slug }) => ({ slug })))} }
`)
}
const next = resolve(root, 'node_modules/next/dist/bin/next')
const build = spawnSync(process.execPath, [next, 'build', site, '--webpack'], {
  stdio: 'inherit',
  env: { ...process.env, NEXT_PUBLIC_CREW_URL: crew },
})
if (build.status !== 0) process.exit(build.status ?? 1)
const output = resolve(site, 'out')
// Next 16.3 on Windows writes segment directories where its router expects dots.
if (process.platform === 'win32') {
  for (const file of await readdir(output, { recursive: true })) {
    const parts = file.split(sep)
    const segment = parts.findIndex(part => part.startsWith('__next.'))
    if (segment >= 0 && segment < parts.length - 1 && file.endsWith('.txt')) {
      await rename(resolve(output, file), resolve(output, ...parts.slice(0, segment), parts.slice(segment).join('.')))
    }
  }
}
await mkdir(resolve(output, 'admin'), { recursive: true })
await writeFile(resolve(output, 'admin/index.html'), `<!doctype html><title>Crew login</title><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${crew}"><a href="${crew}">Crew login</a>`)
for (const page of ['index.html', '404.html', 'blog/index.html', ...posts.map(post => `blog/${post.slug}/index.html`)]) {
  await access(resolve(output, page))
}
await rm(resolve(root, 'out'), { recursive: true, force: true })
await rename(output, resolve(root, 'out'))
console.log(`Published ${posts.length} posts to out/.`)
