import { NextRequest, NextResponse } from 'next/server'
import {
  communityErrorResponse,
  listAdminCommunitySubmissions,
  reviewCommunitySubmission,
  type CommunityMetadataInput,
} from '@/lib/community'
import { requireClerkCommunityAdmin } from '@/lib/community-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: NextRequest) {
  try {
    const admin = await requireClerkCommunityAdmin()
    const { searchParams } = new URL(request.url)
    const rawFilter = searchParams.get('status') || 'pending'
    const filter =
      rawFilter === 'reported' || rawFilter === 'approved' || rawFilter === 'rejected'
        ? rawFilter
        : 'pending'

    const data = await listAdminCommunitySubmissions({
      adminUserId: admin.userId,
      filter,
      limit: Number(searchParams.get('limit') || 60),
      mediaApiBase: '/api/community',
    })
    return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to load moderation queue')
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireClerkCommunityAdmin()
    const body = (await request.json().catch(() => null)) as {
      id?: string
      action?: 'approve' | 'reject' | 'remove' | 'dismiss_reports' | 'edit'
      rejectReason?: string | null
      metadata?: Partial<CommunityMetadataInput>
    } | null

    if (!body?.id || !body?.action) {
      return NextResponse.json(
        { error: 'invalid_request', message: 'Missing submission id or action' },
        { status: 400 }
      )
    }

    const updated = await reviewCommunitySubmission({
      id: body.id,
      adminUserId: admin.userId,
      action: body.action,
      rejectReason: body.rejectReason,
      metadataPatch: body.metadata,
      mediaApiBase: '/api/community',
    })
    return NextResponse.json({ item: updated }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to review submission')
  }
}
