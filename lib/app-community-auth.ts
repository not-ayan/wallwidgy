import { NextResponse } from 'next/server'
import { AppAuthError, authenticateAppRequest } from '@/lib/app-auth'
import { communityErrorResponse, isAdminUserId, type CommunityAuthor } from '@/lib/community'
import { getUserAppAccountSnapshot } from '@/lib/app-account'

export const APP_COMMUNITY_MEDIA_BASE = '/api/v1/app/community'

export async function requireAppCommunityUser(request: Request) {
  const authCtx = await authenticateAppRequest(request, 'profile')
  const isAdmin = await isAdminUserId(authCtx.userId)
  return {
    authCtx,
    userId: authCtx.userId,
    isAdmin,
  }
}

export async function resolveAppCommunityAuthor(userId: string): Promise<CommunityAuthor> {
  const snapshot = await getUserAppAccountSnapshot(userId)
  return {
    id: snapshot.user.id || userId,
    name: snapshot.user.displayName || snapshot.user.username || 'Curator',
    handle: snapshot.user.username || null,
    avatarUrl: snapshot.user.imageUrl || null,
  }
}

export function appCommunityErrorResponse(err: unknown, fallback = 'Community request failed'): Response {
  if (err instanceof AppAuthError) {
    return NextResponse.json(
      { error: err.code, message: err.message, error_description: err.message },
      { status: err.status, headers: { 'Cache-Control': 'no-store' } }
    )
  }
  return communityErrorResponse(err, fallback)
}
