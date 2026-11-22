'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { NAV } from '@/lib/site'
import { BrandMark } from './brand-mark'

export function SiteNav() {
  const header = useRef<HTMLElement>(null)
  const menu = useRef<HTMLButtonElement>(null)
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const el = header.current
    if (!el) return
    let last = window.scrollY
    let queued = false
    const update = () => {
      queued = false
      const y = window.scrollY
      if (Math.abs(y - last) < 5 && y > 160) return
      const hide = y > 160 && y > last
      if (hide !== el.hasAttribute('data-hidden')) el.toggleAttribute('data-hidden', hide)
      last = y
    }
    const onScroll = () => {
      if (!queued) {
        queued = true
        requestAnimationFrame(update)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      menu.current?.focus()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])

  return (
    <header ref={header} className="nav" data-open={open ? '' : undefined}>
      <Link href="/" className="nav-mark" aria-label="A Ripple Effect Initiative, home" onClick={() => setOpen(false)}>
        <BrandMark />
      </Link>
      <nav className="nav-pill" aria-label="Main">
        {NAV.map(item => (
          <Link key={item.href} href={item.href} aria-current={item.href === pathname || (item.href === '/blog' && pathname.startsWith('/blog')) ? 'page' : undefined}>
            {item.label}
          </Link>
        ))}
      </nav>
      <Link href="/#join" className="pill pill--light nav-cta">Get involved</Link>
      <button ref={menu} type="button" className="nav-menu" aria-expanded={open} aria-controls="nav-sheet" onClick={() => setOpen(v => !v)}>
        {open ? 'Close' : 'Menu'}
      </button>
      <nav id="nav-sheet" className="nav-sheet" aria-label="Main">
        {NAV.map(item => <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>{item.label}</Link>)}
        <Link href="/#join" onClick={() => setOpen(false)}>Get involved</Link>
      </nav>
    </header>
  )
}
