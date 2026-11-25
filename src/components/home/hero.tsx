'use client'

import { useEffect, type ReactNode } from 'react'
import { SplatStage } from '@/components/splat/splat-stage'

export function Hero({ children }: { children: ReactNode }) {
  useEffect(() => {
    try { sessionStorage.setItem('ripple:intro', '1') } catch { /* Storage may be blocked. */ }
    const seen = window.setTimeout(() => { document.documentElement.dataset.seen = '1' }, 1300)
    return () => window.clearTimeout(seen)
  }, [])

  return (
    <div className="opening">
      <SplatStage />
      <div className="opening-content">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="hero-kicker">A Ripple Effect Initiative</p>
            <h1 id="hero-title" className="hero-title">
              <span className="reveal-line"><span>We study microplastics</span></span>{' '}
              <span className="reveal-line"><span>in local water.</span></span>
            </h1>
          </div>
          <div className="hero-aside">
            <p>We’re a student-led volunteer group based in Fort Worth, Texas.</p>
            <div className="hero-actions">
              <a className="pill pill--mint" href="#join">Get involved</a>
            </div>
            <a className="hero-scroll" href="#about"><span className="hero-scroll-line" aria-hidden="true" />Scroll</a>
          </div>
        </section>
        {children}
      </div>
    </div>
  )
}
