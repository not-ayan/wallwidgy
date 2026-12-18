import { NextResponse } from 'next/server'
import { AppAuthError, authenticateAppRequest } from '@/lib/app-auth'
import { buildSessionSummary, getUserAppAccountSnapshot } from '@/lib/app-account'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
}

export async function GET(request: Request) {
  try {
    const authCtx = await authenticateAppRequest(request, 'profile')
    const snapshot = await getUserAppAccountSnapshot(authCtx.userId)

    return NextResponse.json(
      {
        ...snapshot,
        session: buildSessionSummary(authCtx),
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    if (err instanceof AppAuthError) {
      return NextResponse.json(
        { error: err.code, error_description: err.message },
        { status: err.status, headers: NO_STORE_HEADERS }
      )
    }
    console.error('Error in GET /api/v1/app/me:', err)
    return NextResponse.json(
      { error: 'server_error', error_description: 'Failed to load profile' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}

