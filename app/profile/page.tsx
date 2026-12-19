import { Metadata } from "next"
import { isWebCommunityVisible } from "@/lib/community-visibility"
import ProfileClient from "./ProfileClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Profile",
  description: "View and manage your curated digital canvases, phone setups, and personal collection on WallWidgy.",
}

export default async function ProfilePage() {
  const showCommunity = await isWebCommunityVisible()
  return <ProfileClient showCommunity={showCommunity} />
}
