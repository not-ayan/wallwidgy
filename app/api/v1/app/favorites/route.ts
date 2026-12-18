import { NextRequest, NextResponse } from 'next/server'
import { AppAuthError, authenticateAppRequest } from '@/lib/app-auth'
import {
  getUserAppAccountSnapshot,
  mutateAppUserFavorite,
  syncAppUserFavorites,
} from '@/lib/app-account'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
}

export async function GET(request: NextRequest) {
  try {
    const authCtx = await authenticateAppRequest(request, 'favorites')
    const snapshot = await getUserAppAccountSnapshot(authCtx.userId)

    return NextResponse.json(
      {
        favorites: snapshot.favorites,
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
    console.error('Error in GET /api/v1/app/favorites:', err)
    return NextResponse.json({ error: 'Failed to fetch favorites' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function POST(request: NextRequest) {
  try {
    const authCtx = await authenticateAppRequest(request, 'favorites')
    const body = await request.json().catch(() => null)
    if (!body || !Array.isArray(body.favorites)) {
      return NextResponse.json({ error: 'Invalid favorites payload' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const mode = body.mode === 'replace' ? 'replace' : 'merge'
    const favorites = await syncAppUserFavorites({
      userId: authCtx.userId,
      favorites: body.favorites.filter((item: unknown): item is string => typeof item === 'string'),
      mode,
    })

    return NextResponse.json(
      {
        success: true,
        mode,
        favorites,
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
    console.error('Error in POST /api/v1/app/favorites:', err)
    return NextResponse.json({ error: 'Failed to sync favorites' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authCtx = await authenticateAppRequest(request, 'favorites')
    const body = await request.json().catch(() => null)
    const wallpaperId = body?.wallpaperId
    const action = body?.action

    if (!wallpaperId || typeof wallpaperId !== 'string' || (action !== 'add' && action !== 'remove')) {
      return NextResponse.json({ error: 'Invalid favorite mutation request' }, { status: 400, headers: NO_STORE_HEADERS })
    }

    const favorites = await mutateAppUserFavorite({
      userId: authCtx.userId,
      wallpaperId,
      action,
    })

    return NextResponse.json(
      {
        success: true,
        favorites,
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
    console.error('Error in PATCH /api/v1/app/favorites:', err)
    return NextResponse.json({ error: 'Failed to update favorite' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

