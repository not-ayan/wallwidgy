import { NextResponse } from 'next/server'
import { communityErrorResponse, incrementCommunityDownload } from '@/lib/community'
import { requireClerkCommunityUser } from '@/lib/community-auth'

export const dynamic = 'force-dynamic'

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireClerkCommunityUser()
    const { id } = await context.params
    await incrementCommunityDownload(id)
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to record download')
  }
}
