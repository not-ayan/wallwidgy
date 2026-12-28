import { NextResponse } from 'next/server'
import { communityErrorResponse, getCommunityConfig } from '@/lib/community'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    const config = await getCommunityConfig()
    return NextResponse.json(config, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to load community rules')
  }
}
