import { NextRequest, NextResponse } from 'next/server'
import {
  communityErrorResponse,
  getCommunityConfig,
  updateCommunityConfig,
} from '@/lib/community'
import { requireClerkCommunityAdmin } from '@/lib/community-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    await requireClerkCommunityAdmin()
    const config = await getCommunityConfig()
    return NextResponse.json(config, {
      headers: { 'Cache-Control': 'private, no-store' },
    })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to load community rules')
  }
}

export async function PUT(request: NextRequest) {
  try {
    const admin = await requireClerkCommunityAdmin()
    const body = (await request.json().catch(() => null)) as {
      notice?: string | null
      rules?: string[] | null
    } | null

    if (!body || !Array.isArray(body.rules)) {
      return NextResponse.json(
        { error: 'invalid_request', message: 'Expected a rules array' },
        { status: 400 }
      )
    }

    const updated = await updateCommunityConfig({
      notice: body.notice,
      rules: body.rules,
      adminUserId: admin.userId,
    })
    return NextResponse.json(updated, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to save community rules')
  }
}
