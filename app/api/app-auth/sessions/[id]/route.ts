import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { revokeUserAppSession } from '@/lib/app-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
    }

    const { id } = await params
    if (!id || !id.trim()) {
      return NextResponse.json({ error: 'Session id required' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const revoked = await revokeUserAppSession(userId, id.trim())
    if (!revoked) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404, headers: NO_STORE_HEADERS })
    }

    return NextResponse.json({ success: true, revokedId: id.trim() }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    console.error('Error revoking app session:', err)
    return NextResponse.json({ error: 'Failed to revoke session' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

