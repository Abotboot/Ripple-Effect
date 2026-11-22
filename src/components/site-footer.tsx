import Link from 'next/link'
import { DONATE, EMAIL, GITHUB, NAV, ORG, SOCIALS } from '@/lib/site'
import { MotionSwitch } from './motion-notice'

const [contactName, contactDomain] = EMAIL.split('@')

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link href="/" className="footer-logo">
              <img src="/logo-96.webp" alt="" width={52} height={52} />
              <span>{ORG}</span>
            </Link>
            <p>Students and volunteers testing local freshwater for microplastics, sharing what we find, and teaching our community about the water around us.</p>
          </div>
          <div>
            <h2>Site</h2>
            <ul>{NAV.map(item => <li key={item.href}><Link href={item.href}>{item.label}</Link></li>)}</ul>
          </div>
          <div>
            <h2>Follow</h2>
            <ul>
              {SOCIALS.map(({ label, handle, href }) => (
                <li key={href}><a href={href} target="_blank" rel="noopener noreferrer">{label} {handle}</a></li>
              ))}
            </ul>
          </div>
          <div>
            <h2>Contact</h2>
            <ul>
              <li><a href={`mailto:${EMAIL}`}>{contactName}<wbr />@{contactDomain}</a></li>
              <li><a href={GITHUB} target="_blank" rel="noopener noreferrer">GitHub</a></li>
            </ul>
          </div>
          <div>
            <h2>Support</h2>
            <ul>
              <li><a href={DONATE} target="_blank" rel="noopener noreferrer">Donate through HCB</a></li>
              <li><Link href="/#join">Join a Monday meeting</Link></li>
            </ul>
          </div>
        </div>
        <div className="footer-base">
          <span>© {new Date().getFullYear()} {ORG}. Donations are processed by HCB, our fiscal sponsor.</span>
          <span className="footer-actions">
            <MotionSwitch />
            <Link href="/admin">Crew login</Link>
          </span>
        </div>
      </div>
    </footer>
  )
}
