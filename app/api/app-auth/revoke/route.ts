import { NextRequest, NextResponse } from 'next/server'
import { revokeAppSession } from '@/lib/app-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const authHeader = request.headers.get('authorization') || ''
    const bearerToken = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]
    const refreshToken = typeof body?.refresh_token === 'string'
      ? body.refresh_token
      : typeof body?.token === 'string'
        ? body.token
        : undefined

    const revoked = await revokeAppSession({
      refreshToken,
      accessToken: bearerToken,
    })

    return NextResponse.json({ success: true, revoked }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    console.error('Error in POST /api/app-auth/revoke:', err)
    return NextResponse.json(
      { error: 'server_error', error_description: 'Failed to revoke session' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}

