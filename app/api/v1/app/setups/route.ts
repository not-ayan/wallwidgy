import { NextRequest, NextResponse } from 'next/server'
import { MAX_SETUPS } from '@/lib/setups-utils'
import { AppAuthError, authenticateAppRequest } from '@/lib/app-auth'
import {
  getUserAppAccountSnapshot,
  updateAppUserSetupsAndBackdrop,
} from '@/lib/app-account'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
}

export async function GET(request: NextRequest) {
  try {
    const authCtx = await authenticateAppRequest(request, 'setups')
    const snapshot = await getUserAppAccountSnapshot(authCtx.userId)

    return NextResponse.json(
      {
        setups: snapshot.setups,
        backdrop: snapshot.backdrop,
        syncedAt: snapshot.syncedAt,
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
    console.error('Error in GET /api/v1/app/setups:', err)
    return NextResponse.json({ error: 'Failed to fetch setups' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function POST(request: NextRequest) {
  try {
    const authCtx = await authenticateAppRequest(request, 'setups')
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    if (body.setups !== undefined) {
      if (!Array.isArray(body.setups)) {
        return NextResponse.json({ error: 'Invalid setups format' }, { status: 400, headers: NO_STORE_HEADERS })
      }
      if (body.setups.length > MAX_SETUPS) {
        return NextResponse.json(
          { error: `Maximum limit of ${MAX_SETUPS} setups exceeded` },
          { status: 400, headers: NO_STORE_HEADERS }
        )
      }
    }

    const updated = await updateAppUserSetupsAndBackdrop({
      userId: authCtx.userId,
      setups: Array.isArray(body.setups) ? body.setups : undefined,
      backdrop: body.backdrop === undefined ? undefined : body.backdrop,
    })

    return NextResponse.json(
      {
        success: true,
        ...updated,
        syncedAt: Date.now(),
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
    console.error('Error in POST /api/v1/app/setups:', err)
    return NextResponse.json({ error: 'Failed to update setups' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}
