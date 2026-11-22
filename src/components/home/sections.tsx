import Link from 'next/link'
import { formatDate } from '@/lib/dates'
import type { PostCard } from '@/lib/posts'
import { CREW, DONATE, EMAIL, GITHUB, INSTAGRAM, INSTAGRAM_HANDLE, MEETING, SOCIALS } from '@/lib/site'

const JOIN_MEETING = `mailto:${EMAIL}?subject=Joining%20the%20crew`

const PROGRAMS = [
  {
    name: 'Build',
    description: 'Our first project is a low-cost microplastics identifier. Anyone can put one together and use it to test the water near them.',
    action: { label: 'See our code on GitHub', href: GITHUB, external: true },
  },
  {
    name: 'Test',
    description: 'Volunteers take samples from local rivers, lakes and creeks. Each reading records where and when it was collected, how it was tested, and its units.',
    action: { label: 'Join a Monday meeting', href: JOIN_MEETING },
  },
  {
    name: 'Share',
    description: 'Every reading goes into one open database, next to the data agencies already collect. Volunteer readings are labeled as community data, and each one shows whether it has been checked.',
  },
]

export function WhatWeDo() {
  return (
    <section id="what-we-do" className="paper" aria-labelledby="what-title">
      <div className="wrap paper-head">
        <h2 id="what-title" className="display title-lg">What we do</h2>
        <p className="lede">We build low-cost tools, test the water where we live, and publish what we find.</p>
      </div>
      <ul className="wrap programs">
        {PROGRAMS.map(({ name, description, action }) => (
          <li key={name} className="program">
            <h3 className="display">{name}</h3>
            <p>{description}</p>
            {action && (
              <a className="pill pill--dark" href={action.href} target={action.external ? '_blank' : undefined} rel={action.external ? 'noopener noreferrer' : undefined}>
                {action.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

const LEARN_TOPICS = [
  { title: 'How water moves', description: 'Where local water comes from and where it goes.' },
  { title: 'What gets into it', description: 'Microplastics and the other things that change local water.' },
  { title: 'What a reading means', description: 'How we test, and how to read a result.' },
]

export function Learn() {
  return (
    <section id="learn" className="learn" aria-labelledby="learn-title">
      <div className="wrap learn-grid">
        <div className="learn-head">
          <h2 id="learn-title" className="display title-lg">Learn about your local water</h2>
          <p className="lede">We teach as well as test. We share plain explanations of how water works and what is changing the rivers, lakes and creeks near you.</p>
          <ul className="learn-links">
            {SOCIALS.map(({ label, handle, href }, index) => (
              <li key={href}>
                <a className={index === 0 ? 'pill pill--mint' : 'pill pill--ghost'} href={href} target="_blank" rel="noopener noreferrer">
                  {index === 0 ? `Follow ${handle} on Instagram` : `${label} ${handle}`}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <ul className="learn-list">
          {LEARN_TOPICS.map(({ title, description }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function Crew() {
  return (
    <section id="crew" className="crew" aria-labelledby="crew-title">
      <div className="wrap">
        <div className="crew-head">
          <h2 id="crew-title" className="display title-lg">Our team</h2>
          <p className="lede">Everyone here is a volunteer. We work in small groups, led by our founder and president, Siddhant Khatiwada.</p>
        </div>
        <div className="crew-grid">
          {CREW.map(group => (
            <div key={group.label} className="crew-group">
              <h3>{group.label}</h3>
              <ul>
                {group.members.map(m => (
                  <li key={m.name}><span className="crew-name">{m.name}</span><span className="crew-role">{m.role}</span></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="crew-meet">
          <p><strong>We meet {MEETING}.</strong> Anyone is welcome to sit in. Email us and we’ll send the link.</p>
          <a className="pill pill--ghost" href={`mailto:${EMAIL}?subject=Sitting%20in%20on%20a%20Monday%20meeting`}>Email us</a>
        </div>
      </div>
    </section>
  )
}

export function RecentUpdates({ posts }: { posts: PostCard[] }) {
  if (posts.length === 0) return null
  return (
    <section className="paper updates" aria-labelledby="updates-title">
      <div className="wrap">
        <div className="updates-head">
          <h2 id="updates-title" className="display title-lg">Latest updates</h2>
          <Link className="pill pill--dark" href="/blog">All updates</Link>
        </div>
        <ul className="updates-grid">
          {posts.map(post => (
            <li key={post.id}>
              <Link href={`/blog/${post.slug}`} className="update-card">
                <time className="kicker" dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                <h3>{post.title}</h3>
                <p>{post.summary}</p>
                <span className="update-more">Read more</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function GetInvolved() {
  return (
    <section id="join" className="join" aria-labelledby="join-title">
      <div className="wrap">
        <h2 id="join-title" className="display title-xl">Get involved</h2>
        <ul className="join-grid">
          <li>
            <a className="join-tile join-tile--primary" href={INSTAGRAM} target="_blank" rel="noopener noreferrer">
              <strong>Follow us on Instagram</strong>
              <span>{INSTAGRAM_HANDLE}. Learn about local water and follow our work.</span>
            </a>
          </li>
          <li>
            <a className="join-tile" href={JOIN_MEETING}>
              <strong>Come to a meeting</strong>
              <span>{MEETING}. Email us and we will send the link.</span>
            </a>
          </li>
          <li>
            <a className="join-tile" href={DONATE} target="_blank" rel="noopener noreferrer">
              <strong>Donate</strong>
              <span>Donations go through HCB, our fiscal sponsor, and pay for the next build.</span>
            </a>
          </li>
        </ul>
      </div>
    </section>
  )
}
