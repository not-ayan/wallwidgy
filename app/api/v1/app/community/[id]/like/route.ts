import { NextResponse } from 'next/server'
import { appCommunityErrorResponse, requireAppCommunityUser } from '@/lib/app-community-auth'
import { toggleCommunityLike } from '@/lib/community'

export const dynamic = 'force-dynamic'

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAppCommunityUser(request)
    const { id } = await context.params
    const result = await toggleCommunityLike(id, user.userId)
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return appCommunityErrorResponse(err, 'Failed to update like')
  }
}
