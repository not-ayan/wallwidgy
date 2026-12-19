import { NextRequest } from 'next/server'
import {
  buildCommunityImageResponse,
  communityErrorResponse,
  getCommunityObject,
  getCommunitySubmissionRow,
} from '@/lib/community'
import { requireClerkCommunityUser } from '@/lib/community-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireClerkCommunityUser()
    const { id } = await context.params
    const variant = new URL(request.url).searchParams.get('variant') === 'full' ? 'full' : 'thumb'

    const row = await getCommunitySubmissionRow(id)
    if (!row) {
      return new Response('Not found', { status: 404 })
    }
    const isPublic = row.status === 'approved'
    const canView = isPublic || user.isAdmin || row.user_id === user.userId
    if (!canView) {
      return new Response('Forbidden', { status: 403 })
    }

    const key = variant === 'full' ? row.r2_full_key : row.r2_thumb_key
    const obj = await getCommunityObject(key)
    if (!obj) {
      return new Response('Media missing', { status: 404 })
    }
    return buildCommunityImageResponse(obj, isPublic)
  } catch (err) {
    return communityErrorResponse(err, 'Failed to load media')
  }
}
