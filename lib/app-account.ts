import { sanitizeSetups, type UserSetup } from '@/lib/setups-utils'
import {
  applyFavoriteAction,
  createKeyedTaskQueue,
  deduplicateIds,
} from '@/lib/favorites-state'
import { isAdminUserId } from '@/lib/community'
import type { AuthenticatedAppContext } from '@/lib/app-auth'

export interface AppUserProfile {
  id: string
  username: string | null
  displayName: string
  email: string | null
  imageUrl: string
  createdAt: number
  isAdmin?: boolean
}

export interface AppAccountSnapshot {
  user: AppUserProfile
  backdrop: string | null
  favorites: string[]
  setups: UserSetup[]
  hiddenKeywords: string[]
  syncedAt: number
}

export function sanitizeHiddenKeywords(raw: unknown): string[] {
  const parts: string[] = Array.isArray(raw)
    ? raw.filter((v): v is string => typeof v === 'string')
    : typeof raw === 'string'
      ? raw.split(/[,\n]+/)
      : []

  const seen = new Set<string>()
  const out: string[] = []
  for (const part of parts) {
    const clean = part.trim().toLowerCase().slice(0, 60)
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    out.push(clean)
    if (out.length >= 100) break
  }
  return out
}

const userSyncQueue = createKeyedTaskQueue()

let clerkClientFactoryOverride: (() => Promise<any>) | null = null

export function setClerkClientFactoryForTests(factory: (() => Promise<any>) | null) {
  clerkClientFactoryOverride = factory
}

async function resolveClerkClient() {
  if (clerkClientFactoryOverride) {
    return clerkClientFactoryOverride()
  }
  const { clerkClient } = await import('@clerk/nextjs/server')
  return clerkClient()
}

export function extractSnapshotFromClerkUser(user: any): AppAccountSnapshot {
  const emailAddresses = Array.isArray(user?.emailAddresses) ? user.emailAddresses : []
  const primaryEmail =
    emailAddresses.find((e: any) => e?.id === user?.primaryEmailAddressId)?.emailAddress ||
    emailAddresses[0]?.emailAddress ||
    null

  const rawFavs = Array.isArray(user?.publicMetadata?.favorites)
    ? user.publicMetadata.favorites.filter((item: unknown): item is string => typeof item === 'string')
    : []

  const rawBackdrop = typeof user?.publicMetadata?.backdrop === 'string'
    ? user.publicMetadata.backdrop.trim()
    : ''

  return {
    user: {
      id: String(user?.id || ''),
      username: typeof user?.username === 'string' ? user.username : null,
      displayName: user?.fullName || user?.firstName || user?.username || 'Curator',
      email: typeof primaryEmail === 'string' ? primaryEmail : null,
      imageUrl: typeof user?.imageUrl === 'string' ? user.imageUrl : '',
      createdAt: typeof user?.createdAt === 'number' ? user.createdAt : Date.now(),
    },
    backdrop: rawBackdrop || null,
    favorites: deduplicateIds(rawFavs),
    setups: sanitizeSetups(user?.publicMetadata?.setups),
    hiddenKeywords: sanitizeHiddenKeywords(user?.publicMetadata?.hiddenKeywords),
    syncedAt: Date.now(),
  }
}

export async function getUserAppAccountSnapshot(userId: string): Promise<AppAccountSnapshot> {
  const client = await resolveClerkClient()
  const user = await client.users.getUser(userId)
  const snapshot = extractSnapshotFromClerkUser(user)
  snapshot.user.isAdmin = await isAdminUserId(snapshot.user.id || userId)
  return snapshot
}

export async function syncAppUserFavorites(params: {
  userId: string
  favorites: string[]
  mode: 'merge' | 'replace'
}): Promise<string[]> {
  return userSyncQueue.enqueue(params.userId, async () => {
    const client = await resolveClerkClient()
    const cleanIncoming = deduplicateIds(params.favorites)

    let nextFavorites: string[]
    if (params.mode === 'merge') {
      const user = await client.users.getUser(params.userId)
      const currentRaw = Array.isArray(user?.publicMetadata?.favorites)
        ? user.publicMetadata.favorites.filter((v: unknown): v is string => typeof v === 'string')
        : []
      // Keep cloud items plus newly added local items without duplicates
      nextFavorites = deduplicateIds([...currentRaw, ...cleanIncoming])
    } else {
      nextFavorites = cleanIncoming
    }

    await client.users.updateUserMetadata(params.userId, {
      publicMetadata: {
        favorites: nextFavorites,
      },
    })

    return nextFavorites
  })
}

export async function mutateAppUserFavorite(params: {
  userId: string
  wallpaperId: string
  action: 'add' | 'remove'
}): Promise<string[]> {
  return userSyncQueue.enqueue(params.userId, async () => {
    const client = await resolveClerkClient()
    const user = await client.users.getUser(params.userId)
    const currentRaw = Array.isArray(user?.publicMetadata?.favorites)
      ? user.publicMetadata.favorites.filter((v: unknown): v is string => typeof v === 'string')
      : []

    const next = applyFavoriteAction(currentRaw, params.wallpaperId, params.action)
    await client.users.updateUserMetadata(params.userId, {
      publicMetadata: {
        favorites: next,
      },
    })
    return next
  })
}

export async function updateAppUserSetupsAndBackdrop(params: {
  userId: string
  setups?: any[]
  backdrop?: string | null
  hiddenKeywords?: string[] | string
}): Promise<{ setups: UserSetup[]; backdrop: string | null; hiddenKeywords: string[] }> {
  return userSyncQueue.enqueue(params.userId, async () => {
    const client = await resolveClerkClient()
    const user = await client.users.getUser(params.userId)
    const current = extractSnapshotFromClerkUser(user)

    const patch: Record<string, unknown> = {}
    let nextSetups = current.setups
    let nextBackdrop = current.backdrop
    let nextHiddenKeywords = current.hiddenKeywords

    if (Array.isArray(params.setups)) {
      nextSetups = sanitizeSetups(params.setups)
      patch.setups = nextSetups
    }

    if (params.backdrop !== undefined) {
      nextBackdrop = typeof params.backdrop === 'string' && params.backdrop.trim()
        ? params.backdrop.trim()
        : null
      patch.backdrop = nextBackdrop
    }

    if (params.hiddenKeywords !== undefined) {
      nextHiddenKeywords = sanitizeHiddenKeywords(params.hiddenKeywords)
      patch.hiddenKeywords = nextHiddenKeywords
    }

    if (Object.keys(patch).length > 0) {
      await client.users.updateUserMetadata(params.userId, {
        publicMetadata: patch,
      })
    }

    return { setups: nextSetups, backdrop: nextBackdrop, hiddenKeywords: nextHiddenKeywords }
  })
}

export function buildSessionSummary(authCtx: AuthenticatedAppContext) {
  return {
    id: authCtx.sessionId,
    clientId: authCtx.clientId,
    deviceName: authCtx.deviceName,
    scopes: authCtx.scopes,
  }
}
