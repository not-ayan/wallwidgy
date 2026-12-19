import { auth, currentUser } from '@clerk/nextjs/server'
import { CommunityError, isAdminUserId, type CommunityAuthor } from '@/lib/community'

export async function requireClerkCommunityUser(): Promise<{
  userId: string
  isAdmin: boolean
  author: CommunityAuthor
}> {
  const { userId } = await auth()
  if (!userId) {
    throw new CommunityError('unauthorized', 'Sign in to access WallWidgy Community', 401)
  }
  const user = await currentUser()
  const isAdmin = await isAdminUserId(userId)
  return {
    userId,
    isAdmin,
    author: {
      id: userId,
      name: user?.fullName || user?.firstName || user?.username || 'Curator',
      handle: user?.username || null,
      avatarUrl: user?.imageUrl || null,
    },
  }
}

export async function requireClerkCommunityAdmin(): Promise<{
  userId: string
  author: CommunityAuthor
}> {
  const ctx = await requireClerkCommunityUser()
  if (!ctx.isAdmin) {
    throw new CommunityError('forbidden', 'Admin access required', 403)
  }
  return { userId: ctx.userId, author: ctx.author }
}
