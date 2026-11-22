import type { Metadata } from 'next'
import { Prisma } from '@prisma/client'
import '@/components/blog/blog.css'
import { LoginForm } from '@/components/blog/login-form'
import { PostDesk } from '@/components/blog/post-desk'
import { requireAdmin } from '@/lib/auth'
import { allPosts, type PostRecord } from '@/lib/posts'

export const metadata: Metadata = { title: 'Crew login', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function Admin() {
  const user = await requireAdmin()
  if (!user) return <LoginForm />
  let posts: PostRecord[] = []
  let needsSetup = false
  try {
    posts = await allPosts()
  } catch (error) {
    // Keep the desk available before the posts migration runs.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2021') needsSetup = true
    else throw error
  }
  return <PostDesk user={{ name: user.name, email: user.email }} initialPosts={posts} needsSetup={needsSetup} />
}
