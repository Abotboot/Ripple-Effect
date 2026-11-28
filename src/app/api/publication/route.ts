import { publication } from '@/lib/posts'

export const dynamic = 'force-dynamic'

export async function GET() {
  return Response.json(await publication(), { headers: { 'Cache-Control': 'no-store' } })
}
