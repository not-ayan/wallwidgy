import { NextRequest, NextResponse } from 'next/server'
import { MAX_SETUPS } from '@/lib/setups-utils'
import { AppAuthError, authenticateAppRequest } from '@/lib/app-auth'
import {
  buildSessionSummary,
  getUserAppAccountSnapshot,
  syncAppUserFavorites,
  updateAppUserSetupsAndBackdrop,
} from '@/lib/app-account'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
}

export async function GET(request: NextRequest) {
  try {
    const authCtx = await authenticateAppRequest(request, 'profile')
    const snapshot = await getUserAppAccountSnapshot(authCtx.userId)

    return NextResponse.json(
      {
        ...snapshot,
        favorites: authCtx.scopes.includes('favorites') ? snapshot.favorites : [],
        setups: authCtx.scopes.includes('setups') ? snapshot.setups : [],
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
    console.error('Error in GET /api/v1/app/sync:', err)
    return NextResponse.json({ error: 'Failed to fetch sync state' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function POST(request: NextRequest) {
  try {
    const authCtx = await authenticateAppRequest(request, 'profile')
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid sync payload' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    if (Array.isArray(body.favorites)) {
      if (!authCtx.scopes.includes('favorites')) {
        return NextResponse.json(
          { error: 'insufficient_scope', error_description: 'Missing favorites scope' },
          { status: 403, headers: NO_STORE_HEADERS }
        )
      }
      const mode = body.favoritesMode === 'replace' ? 'replace' : 'merge'
      await syncAppUserFavorites({
        userId: authCtx.userId,
        favorites: body.favorites.filter((item: unknown): item is string => typeof item === 'string'),
        mode,
      })
    }

    if (Array.isArray(body.setups) || body.backdrop !== undefined || body.hiddenKeywords !== undefined) {
      if (!authCtx.scopes.includes('setups') && (Array.isArray(body.setups) || body.backdrop !== undefined)) {
        return NextResponse.json(
          { error: 'insufficient_scope', error_description: 'Missing setups scope' },
          { status: 403, headers: NO_STORE_HEADERS }
        )
      }
      if (Array.isArray(body.setups) && body.setups.length > MAX_SETUPS) {
        return NextResponse.json(
          { error: `Maximum limit of ${MAX_SETUPS} setups exceeded` },
          { status: 400, headers: NO_STORE_HEADERS }
        )
      }
      await updateAppUserSetupsAndBackdrop({
        userId: authCtx.userId,
        setups: Array.isArray(body.setups) ? body.setups : undefined,
        backdrop: body.backdrop === undefined ? undefined : body.backdrop,
        hiddenKeywords: body.hiddenKeywords === undefined ? undefined : body.hiddenKeywords,
      })
    }

    const latest = await getUserAppAccountSnapshot(authCtx.userId)
    return NextResponse.json(
      {
        ...latest,
        favorites: authCtx.scopes.includes('favorites') ? latest.favorites : [],
        setups: authCtx.scopes.includes('setups') ? latest.setups : [],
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
    console.error('Error in POST /api/v1/app/sync:', err)
    return NextResponse.json({ error: 'Failed to sync state' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}
