import Link from 'next/link'
import { formatDate } from '@/lib/dates'
import type { PostCard } from '@/lib/posts'
import { CREW, EMAIL, GITHUB, INSTAGRAM, MEETING_DAY } from '@/lib/site'

const JOIN_MEETING = `mailto:${EMAIL}?subject=Joining%20the%20crew`

const PROGRAMS = [
  {
    name: 'Build affordable tools',
    description: 'We’re working on a low-cost tool to help volunteers examine water samples.',
    action: { label: 'See our work on GitHub', href: GITHUB, external: true },
  },
  {
    name: 'Document samples',
    description: 'We record where each sample came from and how it was tested. We label volunteer readings separately and show whether they’ve been reviewed.',
  },
]

export function WhatWeDo() {
  return (
    <section id="what-we-do" className="paper" aria-labelledby="what-title">
      <div className="wrap paper-head">
        <h2 id="what-title" className="display title-lg">What we do</h2>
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
  { title: 'From street to stream', description: 'See how rain can carry litter from sidewalks into creeks.' },
  { title: 'Less plastic waste', description: 'Find small ways to cut down on the plastic you throw away.' },
]

export function Learn() {
  return (
    <section id="learn" className="learn" aria-labelledby="learn-title">
      <div className="wrap learn-grid">
        <div className="learn-head">
          <h2 id="learn-title" className="display title-lg">Public education and events</h2>
          <p className="lede">We run public education activities about local water. Follow us on Instagram for event dates and details.</p>
          <ul className="learn-links">
            <li><a className="pill pill--mint" href={INSTAGRAM} target="_blank" rel="noopener noreferrer">Follow AREI on Instagram</a></li>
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
          <p className="lede">Everyone on the team is a volunteer.</p>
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
        <div className="crew-meet">
          <p><strong>We meet {MEETING_DAY}.</strong> You’re welcome to sit in. Email the team for the time and link.</p>
          <a className="pill pill--ghost" href={JOIN_MEETING}>Email the team</a>
        </div>
      </div>
    </section>
  )
}
