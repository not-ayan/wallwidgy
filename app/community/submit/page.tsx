import { Metadata } from "next"
import SubmitClient from "./SubmitClient"

export const metadata: Metadata = {
  title: "Submit wallpaper",
  description: "Share a high-resolution wallpaper with the WallWidgy community.",
}

export default function SubmitPage() {
  return <SubmitClient />
}
