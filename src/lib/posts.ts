import { Prisma } from '@prisma/client'
import { db } from './db'
import { plainText } from './post-format'

export type PostCard = {
  id: string
  slug: string
  title: string
  summary: string
  publishedAt: string
  authorName: string | null
}

export type PostRecord = {
  id: string
  slug: string
  title: string
  summary: string | null
  body: string
  published: boolean
  announce: boolean
  authorName: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export const LIMITS = { title: 140, summary: 240, body: 20000 } as const

type Row = Prisma.PostGetPayload<object>

function summaryOf(row: Pick<Row, 'summary' | 'body'>): string {
  if (row.summary?.trim()) return row.summary.trim()
  const blocks = row.body.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean)
  const first = blocks.find(b => !/^(#{2,3}|[-*]|\d+[.)]|>)\s/.test(b)) ?? blocks[0] ?? ''
  const text = plainText(first)
  return text.length > 180 ? `${text.slice(0, 177).trimEnd()}…` : text
}

function toCard(row: Row): PostCard {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: summaryOf(row),
    publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
    authorName: row.authorName,
  }
}

function toRecord(row: Row): PostRecord {
  return {
    ...row,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

// Keep public pages usable while posts are unavailable.
async function quietly<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read()
  } catch (error) {
    const missing = error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2021' || error.code === 'P2022')
    if (!missing) console.error('[posts]', error instanceof Error ? error.message : error)
    return fallback
  }
}

const NEWEST_FIRST = [{ publishedAt: 'desc' as const }, { createdAt: 'desc' as const }]

export function publishedPosts(limit?: number): Promise<PostCard[]> {
  return quietly(async () => (await db.post.findMany({ where: { published: true }, orderBy: NEWEST_FIRST, take: limit })).map(toCard), [])
}

export function publishedPost(slug: string): Promise<(PostCard & { body: string }) | null> {
  return quietly(async () => {
    const row = await db.post.findFirst({ where: { slug, published: true } })
    return row ? { ...toCard(row), body: row.body } : null
  }, null)
}

export async function publication() {
  const rows = await db.post.findMany({ where: { published: true }, orderBy: NEWEST_FIRST })
  return rows.map(row => ({
    ...toCard(row),
    authorName: row.authorName?.trim().split(/\s+/, 1)[0] || null,
    body: row.body,
    announce: row.announce,
  }))
}

export function currentAnnouncement(): Promise<PostCard | null> {
  return quietly(async () => {
    const row = await db.post.findFirst({ where: { published: true, announce: true }, orderBy: NEWEST_FIRST })
    return row ? toCard(row) : null
  }, null)
}

export async function allPosts(): Promise<PostRecord[]> {
  return (await db.post.findMany({ orderBy: [{ createdAt: 'desc' }] })).map(toRecord)
}

export type PostInput = { title: string; summary: string | null; body: string; published: boolean; announce: boolean }

export function readPostInput(raw: unknown, partial = false): Partial<PostInput> | string {
  if (!raw || typeof raw !== 'object') return 'Invalid request.'
  const input = raw as Record<string, unknown>
  const out: Partial<PostInput> = {}
  if (input.title !== undefined || !partial) {
    const title = typeof input.title === 'string' ? input.title.replace(/\s+/g, ' ').trim() : ''
    if (!title) return 'Give the announcement a title.'
    if (title.length > LIMITS.title) return `Keep the title under ${LIMITS.title} characters.`
    out.title = title
  }
  if (input.summary !== undefined) {
    const summary = typeof input.summary === 'string' ? input.summary.replace(/\s+/g, ' ').trim() : ''
    if (summary.length > LIMITS.summary) return `Keep the summary under ${LIMITS.summary} characters.`
    out.summary = summary || null
  }
  if (input.body !== undefined || !partial) {
    const body = typeof input.body === 'string' ? input.body.replace(/\r\n?/g, '\n').trim() : ''
    if (!body) return 'Write something in the announcement.'
    if (body.length > LIMITS.body) return `Keep the announcement under ${LIMITS.body.toLocaleString('en-US')} characters.`
    out.body = body
  }
  for (const key of ['published', 'announce'] as const) {
    if (input[key] !== undefined) {
      if (typeof input[key] !== 'boolean') return 'Invalid request.'
      out[key] = input[key] as boolean
    }
  }
  return out
}

function slugify(title: string): string {
  const base = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '')
  return base || 'announcement'
}

export async function createPost(input: PostInput, authorName: string): Promise<PostRecord> {
  const base = slugify(input.title)
  const taken = new Set((await db.post.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map(p => p.slug))
  const publishedAt = input.published ? new Date() : null
  let suffix = 1
  let slug = base

  for (let attempt = 0; ; attempt++) {
    while (taken.has(slug)) slug = `${base}-${++suffix}`
    try {
      const row = await db.post.create({ data: { ...input, slug, authorName, publishedAt } })
      return toRecord(row)
    } catch (error) {
      if (attempt === 5 || !(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error
      slug = `${base}-${++suffix}`
    }
  }
}

// Keep the slug stable so shared links survive edits.
export async function updatePost(id: string, input: Partial<PostInput>): Promise<PostRecord | null> {
  const current = await db.post.findUnique({ where: { id } })
  if (!current) return null
  try {
    const row = await db.post.update({
      where: { id },
      data: { ...input, publishedAt: input.published && !current.publishedAt ? new Date() : undefined },
    })
    return toRecord(row)
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return null
    throw error
  }
}

export async function deletePost(id: string): Promise<boolean> {
  try {
    const { count } = await db.post.deleteMany({ where: { id } })
    return count > 0
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return false
    throw error
  }
}
