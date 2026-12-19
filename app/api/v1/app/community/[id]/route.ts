import { NextResponse } from 'next/server'
import {
  APP_COMMUNITY_MEDIA_BASE,
  appCommunityErrorResponse,
  requireAppCommunityUser,
} from '@/lib/app-community-auth'
import {
  deleteOwnCommunitySubmission,
  getCommunitySubmissionById,
} from '@/lib/community'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAppCommunityUser(request)
    const { id } = await context.params
    const item = await getCommunitySubmissionById(id, user.userId, {
      allowOwnerOrAdmin: true,
      isAdmin: user.isAdmin,
      mediaApiBase: APP_COMMUNITY_MEDIA_BASE,
    })
    if (!item) {
      return NextResponse.json(
        { error: 'not_found', message: 'Wallpaper not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      )
    }
    return NextResponse.json(
      { item, isAdmin: user.isAdmin },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (err) {
    return appCommunityErrorResponse(err, 'Failed to load submission')
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAppCommunityUser(request)
    const { id } = await context.params
    const deleted = await deleteOwnCommunitySubmission(id, user.userId, user.isAdmin)
    if (!deleted) {
      return NextResponse.json(
        { error: 'not_found', message: 'Submission not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      )
    }
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return appCommunityErrorResponse(err, 'Failed to delete submission')
  }
}
