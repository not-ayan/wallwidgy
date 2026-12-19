import { Metadata } from "next"
import { notFound } from "next/navigation"
import { isWebCommunityVisible } from "@/lib/community-visibility"
import CommunityClient from "./CommunityClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Community",
  description: "Curated wallpapers shared by WallWidgy members.",
}

export default async function CommunityPage() {
  if (!(await isWebCommunityVisible())) {
    notFound()
  }
  return <CommunityClient />
}
