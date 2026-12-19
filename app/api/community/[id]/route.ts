import { NextResponse } from 'next/server'
import {
  communityErrorResponse,
  deleteOwnCommunitySubmission,
  getCommunitySubmissionById,
} from '@/lib/community'
import { requireClerkCommunityUser } from '@/lib/community-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireClerkCommunityUser()
    const { id } = await context.params
    const item = await getCommunitySubmissionById(id, user.userId, {
      allowOwnerOrAdmin: true,
      isAdmin: user.isAdmin,
      mediaApiBase: '/api/community',
    })
    if (!item) {
      return NextResponse.json({ error: 'not_found', message: 'Wallpaper not found' }, { status: 404 })
    }
    return NextResponse.json({ item, isAdmin: user.isAdmin }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to load submission')
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireClerkCommunityUser()
    const { id } = await context.params
    const deleted = await deleteOwnCommunitySubmission(id, user.userId, user.isAdmin)
    if (!deleted) {
      return NextResponse.json({ error: 'not_found', message: 'Submission not found' }, { status: 404 })
    }
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to delete submission')
  }
}
