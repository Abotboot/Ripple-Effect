import Link from 'next/link'
import '@/components/blog/blog.css'

export default function NotFound() {
  return (
    <div className="wrap missing-page">
      <h1>Page not found</h1>
      <p>That page does not exist or has moved.</p>
      <p><Link href="/">Go to the home page</Link></p>
    </div>
  )
}
