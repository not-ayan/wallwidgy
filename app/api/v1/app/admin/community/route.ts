import { NextRequest, NextResponse } from 'next/server'
import {
  APP_COMMUNITY_MEDIA_BASE,
  appCommunityErrorResponse,
  requireAppCommunityUser,
} from '@/lib/app-community-auth'
import {
  assertAppAdmin,
  listAdminCommunitySubmissions,
  reviewCommunitySubmission,
  type CommunityMetadataInput,
} from '@/lib/community'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: NextRequest) {
  try {
    const user = await requireAppCommunityUser(request)
    await assertAppAdmin(user.authCtx)

    const { searchParams } = new URL(request.url)
    const rawFilter = searchParams.get('status') || 'pending'
    const filter =
      rawFilter === 'reported' || rawFilter === 'approved' || rawFilter === 'rejected'
        ? rawFilter
        : 'pending'

    const data = await listAdminCommunitySubmissions({
      adminUserId: user.userId,
      filter,
      limit: Number(searchParams.get('limit') || 60),
      mediaApiBase: APP_COMMUNITY_MEDIA_BASE,
    })
    return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    return appCommunityErrorResponse(err, 'Failed to load moderation queue')
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAppCommunityUser(request)
    await assertAppAdmin(user.authCtx)

    const body = (await request.json().catch(() => null)) as {
      id?: string
      action?: 'approve' | 'reject' | 'remove' | 'dismiss_reports' | 'edit'
      rejectReason?: string | null
      metadata?: Partial<CommunityMetadataInput>
    } | null

    if (!body?.id || !body?.action) {
      return NextResponse.json(
        { error: 'invalid_request', message: 'Missing submission id or action' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const updated = await reviewCommunitySubmission({
      id: body.id,
      adminUserId: user.userId,
      action: body.action,
      rejectReason: body.rejectReason,
      metadataPatch: body.metadata,
      mediaApiBase: APP_COMMUNITY_MEDIA_BASE,
    })
    return NextResponse.json({ item: updated }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return appCommunityErrorResponse(err, 'Failed to review submission')
  }
}
