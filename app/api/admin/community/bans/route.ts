import { NextRequest, NextResponse } from 'next/server'
import {
  banCommunityUser,
  communityErrorResponse,
  listCommunityBans,
  unbanCommunityUser,
} from '@/lib/community'
import { requireClerkCommunityAdmin } from '@/lib/community-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    await requireClerkCommunityAdmin()
    const items = await listCommunityBans()
    return NextResponse.json({ items }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to load banned users')
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireClerkCommunityAdmin()
    const body = (await request.json().catch(() => null)) as {
      userId?: string
      authorName?: string | null
      authorHandle?: string | null
      reason?: string | null
    } | null
    if (!body?.userId) {
      return NextResponse.json(
        { error: 'invalid_request', message: 'Missing userId' },
        { status: 400 }
      )
    }
    const ban = await banCommunityUser({
      userId: body.userId,
      authorName: body.authorName,
      authorHandle: body.authorHandle,
      reason: body.reason,
      adminUserId: admin.userId,
    })
    return NextResponse.json({ item: ban }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to ban user')
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireClerkCommunityAdmin()
    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('userId') || ''
    if (!userId.trim()) {
      return NextResponse.json(
        { error: 'invalid_request', message: 'Missing userId' },
        { status: 400 }
      )
    }
    await unbanCommunityUser(userId)
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return communityErrorResponse(err, 'Failed to unban user')
  }
}
