import type { Metadata } from 'next'
import Link from 'next/link'
import '@/components/blog/blog.css'
import { formatDate } from '@/lib/dates'
import { publishedPosts } from '@/lib/posts'
import { INSTAGRAM, INSTAGRAM_HANDLE } from '@/lib/site'

export const metadata: Metadata = { title: 'Updates', description: 'News and announcements from A Ripple Effect Initiative.' }
export const dynamic = 'force-dynamic'

export default async function Blog() {
  const posts = await publishedPosts()
  const [latest, ...rest] = posts
  return (
    <div className="blog">
      <header className="wrap blog-head">
        <h1>Updates</h1>
        <p>News and announcements from the team.</p>
      </header>
      <div className="wrap">
        {!latest ? (
          <p className="blog-empty">No updates yet. Follow <a href={INSTAGRAM}>{INSTAGRAM_HANDLE}</a> on Instagram for the latest.</p>
        ) : (
          <>
            <Link href={`/blog/${latest.slug}`} className="blog-feature">
              <time dateTime={latest.publishedAt}>{formatDate(latest.publishedAt)}</time>
              <h2>{latest.title}</h2>
              <p>{latest.summary}</p>
            </Link>
            {rest.length > 0 && (
              <ol className="blog-list">
                {rest.map(post => (
                  <li key={post.id}>
                    <Link href={`/blog/${post.slug}`}>
                      <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                      <h2>{post.title}</h2>
                      <p>{post.summary}</p>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
    </div>
  )
}
