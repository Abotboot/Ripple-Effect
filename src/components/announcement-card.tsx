'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { PostCard } from '@/lib/posts'

const KEY = 'ripple:announcement-closed'

export function AnnouncementCard({ post }: { post: PostCard }) {
  const pathname = usePathname()
  const [shown, setShown] = useState(false)
  const hiddenHere = pathname.startsWith('/admin') || pathname === `/blog/${post.slug}`

  useEffect(() => {
    if (hiddenHere) return
    let closed: string | null = null
    try { closed = localStorage.getItem(KEY) } catch { /* Show it if storage is blocked. */ }
    if (closed === post.id) return
    const timer = window.setTimeout(() => setShown(true), 1600)
    return () => window.clearTimeout(timer)
  }, [post.id, hiddenHere])

  if (hiddenHere) return null
  const close = () => {
    setShown(false)
    try { localStorage.setItem(KEY, post.id) } catch { /* Dismissal still applies to this page. */ }
  }

  return (
    <aside className="announce" data-shown={shown ? '' : undefined} aria-label="Team update" aria-hidden={!shown} inert={!shown}>
      <div className="announce-head">Team update</div>
      <h2>{post.title}</h2>
      {post.summary && <p>{post.summary}</p>}
      <div className="announce-actions">
        <Link href={`/blog/${post.slug}`} onClick={close}>Read the update</Link>
      </div>
      <button type="button" className="announce-close" onClick={close} aria-label="Close update notice">
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </button>
    </aside>
  )
}
