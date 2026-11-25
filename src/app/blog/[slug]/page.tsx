import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import '@/components/blog/blog.css'
import { formatDate } from '@/lib/dates'
import { renderPost } from '@/lib/post-format'
import { publishedPost } from '@/lib/posts'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await publishedPost((await params).slug)
  return post ? { title: post.title, description: post.summary } : { title: 'Update not found' }
}

export default async function Update({ params }: Props) {
  const post = await publishedPost((await params).slug)
  if (!post) notFound()
  const firstName = post.authorName?.trim().split(/\s+/, 1)[0]
  return (
    <article className="blog post">
      <header className="wrap post-head">
        <Link href="/blog" className="post-back">All updates</Link>
        <h1>{post.title}</h1>
        <p className="post-meta">
          <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
          {firstName && <span>By {firstName}</span>}
        </p>
      </header>
      <div className="wrap">
        <div className="prose">{renderPost(post.body)}</div>
      </div>
    </article>
  )
}
