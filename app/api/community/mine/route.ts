import { NextResponse } from 'next/server'
import { communityErrorResponse, listUserCommunitySubmissions } from '@/lib/community'
import { requireClerkCommunityUser } from '@/lib/community-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    const user = await requireClerkCommunityUser()
    const items = await listUserCommunitySubmissions(user.userId, '/api/community')
    return NextResponse.json(
      { items, isAdmin: user.isAdmin },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (err) {
    return communityErrorResponse(err, 'Failed to load your submissions')
  }
}
