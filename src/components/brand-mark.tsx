// The initiative's mark, drawn as a single line: the logo's drop with the ring
// of water around it. The ring passes behind the drop at the top and in
// front of it at the bottom.
export function BrandMark({ className = 'mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 6.5C24 6.5 13.2 19.6 13.2 27.6A10.8 10.8 0 0 0 34.8 27.6C34.8 19.6 24 6.5 24 6.5Z" />
      <path d="M3.5 29.5C3.5 27.3 6.6 25.2 11.6 23.8M36.4 23.8C41.4 25.2 44.5 27.3 44.5 29.5C44.5 33.4 35.3 36.5 24 36.5C12.7 36.5 3.5 33.4 3.5 29.5" />
    </svg>
  )
}
