import { Metadata } from "next"
import CommunityClient from "./CommunityClient"

export const metadata: Metadata = {
  title: "Community",
  description: "Discover and share curated wallpapers from WallWidgy members.",
}

export default function CommunityPage() {
  return <CommunityClient />
}
