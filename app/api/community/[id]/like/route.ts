import { NextResponse } from 'next/server'
import { communityErrorResponse, toggleCommunityLike } from '@/lib/community'
import { requireClerkCommunityUser } from '@/lib/community-auth'

export const dynamic = 'force-dynamic'

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireClerkCommunityUser()
    const { id } = await context.params
    const result = await toggleCommunityLike(id, user.userId)
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to update like')
  }
}
