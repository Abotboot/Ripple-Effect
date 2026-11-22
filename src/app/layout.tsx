import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './site.css'
import { MOTION_CHOICE_SCRIPT } from '@/lib/motion-choice'
import { currentAnnouncement } from '@/lib/posts'
import { ORG, TAGLINE } from '@/lib/site'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { AnnouncementCard } from '@/components/announcement-card'
import { MotionNotice } from '@/components/motion-notice'

const sans = Geist({ variable: '--font-sans', subsets: ['latin'] })
const mono = Geist_Mono({ variable: '--font-mono', subsets: ['latin'] })

const DESCRIPTION = 'Students and volunteers testing local freshwater for microplastics, sharing every result in the open, and teaching our community about the water around us.'

export const metadata: Metadata = {
  title: { default: `${ORG} | ${TAGLINE}`, template: `%s | ${ORG}` },
  description: DESCRIPTION,
  openGraph: { title: ORG, description: DESCRIPTION, siteName: ORG, type: 'website' },
  twitter: { card: 'summary_large_image', title: ORG, description: DESCRIPTION },
}

export const viewport: Viewport = { themeColor: '#04090a' }

// Read the current announcement on every request.
export const dynamic = 'force-dynamic'

// Set the headline entrance state before first paint.
const INTRO_SEEN_SCRIPT = `try{if(sessionStorage.getItem('ripple:intro'))document.documentElement.dataset.seen='1'}catch(e){}`

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const announcement = await currentAnnouncement()
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MOTION_CHOICE_SCRIPT + INTRO_SEEN_SCRIPT }} />
      </head>
      <body className={`${sans.variable} ${mono.variable}`}>
        <a className="skip-link" href="#main">Skip to content</a>
        <SiteNav />
        <main id="main">{children}</main>
        <SiteFooter />
        {announcement && <AnnouncementCard post={announcement} />}
        <MotionNotice />
      </body>
    </html>
  )
}
