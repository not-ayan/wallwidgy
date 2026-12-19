import { Metadata } from "next"
import { notFound } from "next/navigation"
import { isWebCommunityVisible } from "@/lib/community-visibility"
import AdminCommunityClient from "./AdminCommunityClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Moderation",
  description: "Review and moderate WallWidgy community wallpaper submissions.",
}

export default async function AdminCommunityPage() {
  if (!(await isWebCommunityVisible())) {
    notFound()
  }
  return <AdminCommunityClient />
}
