import { NextRequest, NextResponse } from 'next/server'
import {
  communityErrorResponse,
  reportCommunitySubmission,
  type CommunityReportReason,
} from '@/lib/community'
import { requireClerkCommunityUser } from '@/lib/community-auth'

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireClerkCommunityUser()
    const { id } = await context.params
    const body = (await request.json().catch(() => ({}))) as {
      reason?: CommunityReportReason
      details?: string
    }
    const result = await reportCommunitySubmission({
      submissionId: id,
      reporterUserId: user.userId,
      reason: body.reason || 'other',
      details: body.details,
    })
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to submit report')
  }
}
