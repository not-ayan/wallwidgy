import { NextResponse } from 'next/server'
import { appCommunityErrorResponse, requireAppCommunityUser } from '@/lib/app-community-auth'
import { incrementCommunityDownload } from '@/lib/community'

export const dynamic = 'force-dynamic'

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAppCommunityUser(request)
    const { id } = await context.params
    await incrementCommunityDownload(id)
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return appCommunityErrorResponse(err, 'Failed to record download')
  }
}
