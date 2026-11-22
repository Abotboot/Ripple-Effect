'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { formatDate } from '@/lib/dates'
import { renderPost } from '@/lib/post-format'
import type { PostRecord } from '@/lib/posts'

const LIMITS = { title: 140, summary: 240, body: 20000 }
const PRESSED_MODE_STYLE = { background: 'rgb(233 243 240 / .1)', color: 'var(--text)' }

type Draft = { title: string; summary: string; body: string; announce: boolean }
const EMPTY: Draft = { title: '', summary: '', body: '', announce: true }

async function call(url: string, method: string, failure: string, body?: unknown) {
  const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined }).catch(() => {
    throw new Error(`${failure} Check your connection and try again.`)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401) throw new Error('Sign in and try again.')
    if (res.status === 403) throw new Error(`${failure} Reload the page and try again.`)
    if (res.status === 404) throw new Error('This update no longer exists. Reload the page.')
    if (res.status === 400 && typeof data?.error === 'string' && data.error && data.error !== 'Invalid request.') {
      throw new Error(data.error.replace(/\bannouncement\b/g, 'update'))
    }
    throw new Error(`${failure} Try again.`)
  }
  return data
}

export function PostDesk({ user, initialPosts, needsSetup }: { user: { name: string; email: string }; initialPosts: PostRecord[]; needsSetup: boolean }) {
  const router = useRouter()
  const [posts, setPosts] = useState(initialPosts)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [editing, setEditing] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ text: string; slug?: string } | null>(null)

  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }))
  const replace = (post: PostRecord) => setPosts(list => list.some(p => p.id === post.id) ? list.map(p => (p.id === post.id ? post : p)) : [post, ...list])

  async function save(published: boolean) {
    setBusy(true)
    setError('')
    setNotice(null)
    try {
      const payload = { title: draft.title, summary: draft.summary, body: draft.body, announce: draft.announce, published }
      const url = editing ? `/api/posts/${editing}` : '/api/posts'
      const { post } = await call(url, editing ? 'PATCH' : 'POST', 'Could not save.', payload)
      replace(post)
      setNotice({
        text: !post.published ? 'Draft saved.'
          : post.announce ? 'Published and set to show as an announcement.'
          : 'Published.',
        slug: post.published ? post.slug : undefined,
      })
      setDraft(EMPTY)
      setEditing(null)
      setPreview(false)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function update(post: PostRecord, patch: Partial<Pick<PostRecord, 'published' | 'announce'>>) {
    setError('')
    try {
      replace((await call(`/api/posts/${post.id}`, 'PATCH', 'Could not update.', patch)).post)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update. Try again.')
    }
  }

  async function remove(post: PostRecord) {
    if (!window.confirm(`Delete update “${post.title}”? This cannot be undone.`)) return
    setError('')
    try {
      await call(`/api/posts/${post.id}`, 'DELETE', 'Could not delete.')
      setPosts(list => list.filter(p => p.id !== post.id))
      if (editing === post.id) { setEditing(null); setDraft(EMPTY) }
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete. Try again.')
    }
  }

  function edit(post: PostRecord) {
    setEditing(post.id)
    setDraft({ title: post.title, summary: post.summary ?? '', body: post.body, announce: post.announce })
    setNotice(null)
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function signOut() {
    setError('')
    const res = await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null)
    if (!res?.ok) {
      setError('Could not sign out. Reload the page and try again.')
      return
    }
    router.refresh()
  }

  const editingPost = editing ? posts.find(p => p.id === editing) : null

  return (
    <div className="desk">
      <header className="desk-top wrap">
        <h1>Write an update</h1>
        <div className="desk-who">
          <span>Signed in as <strong>{user.name}</strong></span>
          <button type="button" className="pill pill--ghost" onClick={signOut}>Sign out</button>
        </div>
      </header>

      <div className="wrap desk-grid">
        <section className="desk-card" aria-label="Update editor">
          {editing && <h2 className="desk-title">Edit update</h2>}
          {needsSetup && (
            <p className="desk-error">The updates table is missing. Run <code>npx prisma migrate deploy</code>, then reload this page.</p>
          )}
          <label className="field">
            <span>Title <em>{draft.title.length}/{LIMITS.title}</em></span>
            <input value={draft.title} maxLength={LIMITS.title} onChange={e => set({ title: e.target.value })} />
          </label>
          <div className="field">
            <label htmlFor="update-summary">Summary (optional) <em>{draft.summary.length}/{LIMITS.summary}</em></label>
            <input id="update-summary" value={draft.summary} maxLength={LIMITS.summary} onChange={e => set({ summary: e.target.value })} aria-describedby="summary-hint" />
            <small id="summary-hint" className="desk-hint">We use the start of the update if you leave this blank.</small>
          </div>
          <div className="field">
            <span className="field-row">
              <span>Update text</span>
              <span className="tabs" role="group" aria-label="Write or preview">
                <button type="button" aria-pressed={!preview} style={!preview ? PRESSED_MODE_STYLE : undefined} onClick={() => setPreview(false)}>Write</button>
                <button type="button" aria-pressed={preview} style={preview ? PRESSED_MODE_STYLE : undefined} onClick={() => setPreview(true)}>Preview</button>
              </span>
            </span>
            {preview ? (
              <div className="prose prose--preview">{draft.body.trim() ? renderPost(draft.body) : <p className="desk-hint">Write some text to see a preview.</p>}</div>
            ) : (
              <textarea value={draft.body} maxLength={LIMITS.body} rows={12} onChange={e => set({ body: e.target.value })} aria-label="Update text" aria-describedby="update-format" />
            )}
            <p id="update-format" className="desk-hint">Leave a blank line between paragraphs. Use <code>**bold**</code>, <code>*italic*</code>, <code>[words](https://link)</code>, <code>- list item</code> or <code>## heading</code> to format text.</p>
          </div>
          <label className="check">
            <input type="checkbox" checked={draft.announce} onChange={e => set({ announce: e.target.checked })} />
            <span><strong>Show as an announcement.</strong> The latest published update with this setting appears across the site until readers close it.</span>
          </label>
          {error && <p className="desk-error" role="alert">{error}</p>}
          {notice && (
            <p className="desk-ok" role="status">
              {notice.text} {notice.slug && <Link href={`/blog/${notice.slug}`}>View update</Link>}
            </p>
          )}
          <div className="desk-actions">
            <button type="button" className="pill pill--mint" disabled={busy || !draft.title.trim() || !draft.body.trim()} onClick={() => save(true)}>
              {editingPost?.published ? 'Publish changes' : 'Publish'}
            </button>
            <button type="button" className="pill pill--ghost" disabled={busy || !draft.title.trim() || !draft.body.trim()} onClick={() => save(false)}>
              {editingPost?.published ? 'Unpublish and save draft' : 'Save draft'}
            </button>
            {editing && <button type="button" className="motion-switch" onClick={() => { setEditing(null); setDraft(EMPTY); setPreview(false) }}>Cancel editing</button>}
          </div>
        </section>

        <section className="desk-card" aria-labelledby="posts-title">
          <h2 id="posts-title" className="desk-title">Updates and drafts ({posts.length})</h2>
          {posts.length === 0 ? (
            <p className="desk-hint">No updates or drafts yet.</p>
          ) : (
            <ul className="desk-posts">
              {posts.map(post => (
                <li key={post.id} data-editing={post.id === editing ? '' : undefined}>
                  <div className="desk-post-main">
                    <span className="desk-post-title">{post.title}</span>
                    <span className="desk-post-meta">
                      <span className={post.published ? 'chip chip--on' : 'chip'}>{post.published ? 'Published' : 'Draft'}</span>
                      {post.published && post.announce && <span className="chip chip--on">Announcement</span>}
                      <span>{formatDate(post.publishedAt ?? post.createdAt)}</span>
                    </span>
                  </div>
                  <div className="desk-post-actions">
                    {post.published && <Link href={`/blog/${post.slug}`}>View update</Link>}
                    <button type="button" onClick={() => edit(post)}>Edit update</button>
                    <button type="button" onClick={() => update(post, { published: !post.published })}>{post.published ? 'Unpublish' : 'Publish'}</button>
                    <button type="button" onClick={() => update(post, { announce: !post.announce })}>{post.announce ? 'Hide announcement' : 'Show as an announcement'}</button>
                    <button type="button" className="danger" onClick={() => remove(post)}>Delete update</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
