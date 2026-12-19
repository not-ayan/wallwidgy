import { NextRequest, NextResponse } from 'next/server'
import { appCommunityErrorResponse, requireAppCommunityUser } from '@/lib/app-community-auth'
import { reportCommunitySubmission, type CommunityReportReason } from '@/lib/community'

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAppCommunityUser(request)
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
    return appCommunityErrorResponse(err, 'Failed to submit report')
  }
}
