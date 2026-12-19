import { NextResponse } from 'next/server'
import {
  APP_COMMUNITY_MEDIA_BASE,
  appCommunityErrorResponse,
  requireAppCommunityUser,
} from '@/lib/app-community-auth'
import { listUserCommunitySubmissions } from '@/lib/community'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: Request) {
  try {
    const user = await requireAppCommunityUser(request)
    const items = await listUserCommunitySubmissions(user.userId, APP_COMMUNITY_MEDIA_BASE)
    return NextResponse.json(
      { items, isAdmin: user.isAdmin },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (err) {
    return appCommunityErrorResponse(err, 'Failed to load your submissions')
  }
}
