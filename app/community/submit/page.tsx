import { Metadata } from "next"
import { notFound } from "next/navigation"
import { isWebCommunityVisible } from "@/lib/community-visibility"
import SubmitClient from "./SubmitClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Submit wallpaper",
  description: "Share a high-resolution wallpaper with WallWidgy members.",
}

export default async function SubmitPage() {
  if (!(await isWebCommunityVisible())) {
    notFound()
  }
  return <SubmitClient />
}
