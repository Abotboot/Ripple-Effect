import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { deletePost, readPostInput, updatePost } from '@/lib/posts'
import { fromThisSite } from '@/lib/same-origin'

type Params = { params: Promise<{ id: string }> }

export async function PATCH(req: NextRequest, { params }: Params) {
  if (!fromThisSite(req)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const input = readPostInput(await req.json().catch(() => null), true)
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 })
  const post = await updatePost((await params).id, input)
  if (!post) return NextResponse.json({ error: 'That post no longer exists.' }, { status: 404 })
  return NextResponse.json({ post })
}

export async function DELETE(req: NextRequest, { params }: Params) {
  if (!fromThisSite(req)) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  if (!(await deletePost((await params).id))) return NextResponse.json({ error: 'That post no longer exists.' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
