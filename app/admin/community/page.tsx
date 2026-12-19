import { Metadata } from "next"
import AdminCommunityClient from "./AdminCommunityClient"

export const metadata: Metadata = {
  title: "Moderation queue",
  description: "Review and moderate WallWidgy community wallpaper submissions.",
}

export default function AdminCommunityPage() {
  return <AdminCommunityClient />
}
