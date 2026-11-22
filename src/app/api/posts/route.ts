import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { allPosts, createPost, readPostInput, type PostInput } from '@/lib/posts'
import { fromThisSite } from '@/lib/same-origin'

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  return NextResponse.json({ items: await allPosts() })
}

export async function POST(req: NextRequest) {
  if (!fromThisSite(req)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  const user = await requireAdmin()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const input = readPostInput(await req.json().catch(() => null))
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 })
  const post = await createPost({ summary: null, published: true, announce: true, ...input } as PostInput, user.name)
  return NextResponse.json({ post }, { status: 201 })
}
