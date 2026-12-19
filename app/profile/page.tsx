import { Metadata } from "next"
import { auth } from "@clerk/nextjs/server"
import { isAdminUserId } from "@/lib/community"
import { isWebCommunityVisible } from "@/lib/community-visibility"
import ProfileClient from "./ProfileClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Profile",
  description: "View and manage your curated digital canvases, phone setups, and personal collection on WallWidgy.",
}

export default async function ProfilePage() {
  const showCommunity = await isWebCommunityVisible()
  let isAdmin = false
  if (showCommunity) {
    try {
      const { userId } = await auth()
      if (userId) isAdmin = await isAdminUserId(userId)
    } catch {
      isAdmin = false
    }
  }
  return <ProfileClient showCommunity={showCommunity} isAdmin={isAdmin} />
}
