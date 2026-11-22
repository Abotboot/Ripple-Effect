import { Fragment, type ReactNode } from 'react'

// Announcements are written as plain text with a few marks, and turned into
// elements here, never into raw HTML, so a post cannot inject markup:
//
//   blank line     new paragraph          ## / ###    heading
//   - item         bulleted list          1. item     numbered list
//   > quote        quote                  **bold**  *italic*
//   [words](https://…) link; bare https:// addresses become links too.

const INLINE = /\*\*([^*\n]+)\*\*|\*([^*\s][^*\n]*?)\*|\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g

function safeHref(href: string): string | null {
  if (/^https?:\/\//i.test(href) || /^mailto:[^\s@]+@[^\s@]+$/i.test(href)) return href
  if (href.startsWith('/') && !href.startsWith('//')) return href
  return null
}

function link(href: string, label: ReactNode, key: string): ReactNode {
  const safe = safeHref(href)
  if (!safe) return <Fragment key={key}>{label}</Fragment>
  const external = /^https?:\/\//i.test(safe)
  return (
    <a key={key} href={safe} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {label}
    </a>
  )
}

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let n = 0
  for (const match of text.matchAll(INLINE)) {
    const at = match.index ?? 0
    if (at > last) out.push(text.slice(last, at))
    const key = `${keyBase}-${n++}`
    const [whole, bold, italic, label, href, bare] = match
    if (bold) out.push(<strong key={key}>{bold}</strong>)
    else if (italic) out.push(<em key={key}>{italic}</em>)
    else if (label && href) out.push(link(href, label, key))
    else if (bare) out.push(link(bare, bare, key))
    else out.push(whole)
    last = at + whole.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

function lines(block: string, keyBase: string): ReactNode[] {
  return block.split('\n').flatMap((line, i) => (i ? [<br key={`${keyBase}-br${i}`} />, ...inline(line, `${keyBase}-${i}`)] : inline(line, `${keyBase}-${i}`)))
}

/** The elements of a post's body. */
export function renderPost(body: string): ReactNode[] {
  const blocks = body.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean)
  return blocks.map((block, i) => {
    const key = `b${i}`
    const rows = block.split('\n')
    if (/^###\s+/.test(block)) return <h3 key={key}>{inline(block.replace(/^###\s+/, ''), key)}</h3>
    if (/^##\s+/.test(block)) return <h2 key={key}>{inline(block.replace(/^##\s+/, ''), key)}</h2>
    if (rows.every(r => /^[-*]\s+/.test(r))) return <ul key={key}>{rows.map((r, j) => <li key={j}>{inline(r.replace(/^[-*]\s+/, ''), `${key}-${j}`)}</li>)}</ul>
    if (rows.every(r => /^\d+[.)]\s+/.test(r))) return <ol key={key}>{rows.map((r, j) => <li key={j}>{inline(r.replace(/^\d+[.)]\s+/, ''), `${key}-${j}`)}</li>)}</ol>
    if (rows.every(r => /^>\s?/.test(r))) return <blockquote key={key}>{lines(rows.map(r => r.replace(/^>\s?/, '')).join('\n'), key)}</blockquote>
    return <p key={key}>{lines(block, key)}</p>
  })
}

/** A post's words without the marks, for summaries. */
export function plainText(body: string): string {
  return body
    .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/^(#{2,3}|[-*]|\d+[.)]|>)\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
}
