'use client'

import { useState, useEffect, type ReactNode } from "react"
import { Download, ChevronDown, ExternalLink, Github, Share2 } from "lucide-react"
import * as DropdownMenu from "@radix-ui/react-dropdown-menu"
import ScreenshotGallery from "./ScreenshotGallery"
import { fetchAndroidDownloads, formatDownloads } from "@/lib/android-downloads"
import Header from "../components/Header"
import Footer from "../components/Footer"
import BackToTop from "../components/BackToTop"

const ANDROID_RELEASE_SEEN_KEY = "wallwidgy_android_seen_release"
const ANDROID_RELEASE_CACHE_KEY = "wallwidgy_android_latest_tag_cache"

interface ReleaseAsset {
  name: string
  browser_download_url: string
  size: number
}

interface GithubRelease {
  tag_name: string
  name: string
  published_at: string
  html_url: string
  assets: ReleaseAsset[]
  body: string
}

const FALLBACK_RELEASE: GithubRelease = {
  tag_name: "v2.0",
  name: "Wallwidgy v2.0",
  published_at: "2026-12-24T06:27:00Z",
  html_url: "https://github.com/not-ayan/Wallwidgy_Android/releases/tag/v2.0",
  assets: [
    {
      name: "Wallwidgy-v2.0-arm64-v8a-release.apk",
      browser_download_url: "https://github.com/not-ayan/Wallwidgy_Android/releases/download/v2.0/Wallwidgy-v2.0-arm64-v8a-release.apk",
      size: 13930130
    },
    {
      name: "Wallwidgy-v2.0-armeabi-v7a-release.apk",
      browser_download_url: "https://github.com/not-ayan/Wallwidgy_Android/releases/download/v2.0/Wallwidgy-v2.0-armeabi-v7a-release.apk",
      size: 10801502
    },
    {
      name: "Wallwidgy-v2.0-all-universal-release.apk",
      browser_download_url: "https://github.com/not-ayan/Wallwidgy_Android/releases/download/v2.0/Wallwidgy-v2.0-all-universal-release.apk",
      size: 49394331
    }
  ],
  body: [
    "Wallwidgy 2.0 is released — and oh boy, this is a big one!",
    "",
    "- **Brand-new UI** — thanks to **Zeel Walls** on the Play Store for the inspiration",
    "- **Performance & animations** — a ton of performance fixes and smoother animations, thanks to **@ego1s1** for the idea",
    "- **Community gallery & submissions (finally!)** — you can now submit your own wallpapers to Wallwidgy",
    "- **Remade app icons & switcher** — they're actually beautiful now, with a switcher to pick between **Winter**, **OG**, and **Neo**",
    "- **Editor effects** — added Atmosphere, Waves, Pixelate, Hexagons, Grid, and Dot Grid (more polish coming later)",
    "- **Auto Rotate fixes** — fixed auto-rotate and added a new option to rotate from on-device wallpapers",
    "- **Misc** — save current wallpapers before rotating, a nicer scrollbar, scroll-to-top button, tag viewer with back-gesture mapping back to the wallpaper you were viewing, and plenty more quality-of-life touches",
    "",
    "I honestly enjoyed working on this update — hope you enjoy it too!"
  ].join("\n")
}

const REPOSITORY = "https://github.com/not-ayan/Wallwidgy_Android"

function ShareButton() {
  const [feedback, setFeedback] = useState("")
  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(""), 2500)
    return () => clearTimeout(timer)
  }, [feedback])

  async function share() {
    const url = "https://wallwidgy.app/android"
    if (navigator.share) {
      try {
        await navigator.share({ title: "WallWidgy for Android", url })
        return
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setFeedback("Link copied")
    } catch {
      window.prompt("Copy the app link", url)
    }
  }

  return (
    <button type="button" onClick={share} aria-label="Share" title="Share" className="relative flex min-h-11 min-w-11 items-center justify-center gap-2 text-sm font-medium text-[#97ED8C] hover:brightness-110">
      <Share2 size={18} /><span className="hidden sm:inline">Share</span>
      <span role="status" className="absolute bottom-full whitespace-nowrap rounded-lg bg-[#222] px-3 py-2 text-xs text-white empty:hidden">{feedback}</span>
    </button>
  )
}

function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC"
    })
  } catch {
    return iso
  }
}

function parseApkArch(fileName: string) {
  const nameLower = fileName.toLowerCase()
  if (nameLower.includes("arm64-v8a")) {
    return {
      arch: "ARM64-v8a",
      desc: "Most Android phones and tablets",
      order: 0
    }
  } else if (nameLower.includes("armeabi-v7a")) {
    return {
      arch: "ARMEABI-v7a",
      desc: "Older 32-bit Android devices",
      order: 1
    }
  } else if (nameLower.includes("universal") || nameLower.includes("all-universal")) {
    return {
      arch: "Universal",
      desc: "Choose this if you’re unsure",
      order: 2
    }
  }
  return {
    arch: "Standard Build",
    desc: "Default Android archive",
    order: 3
  }
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-medium text-[#EDEDED]">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.06] text-[12px] font-mono text-[#EDEDED]"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    return <span key={i}>{part}</span>
  })
}

function ReleaseNotesBody({ markdown }: { markdown: string }) {
  const mainBody = markdown.split(/\r?\n---\r?\n/)[0] || markdown
  const lines = mainBody.split(/\r?\n/)

  const blocks: ReactNode[] = []
  let bullets: string[] = []

  const flushBullets = (keyPrefix: number) => {
    if (bullets.length === 0) return
    blocks.push(
      <ul key={`ul-${keyPrefix}`} className="space-y-2.5 my-3">
        {bullets.map((b, idx) => (
          <li key={idx} className="flex items-start gap-2.5 text-sm text-[#A6A6A6] leading-relaxed">
            <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#97ED8C] shrink-0" aria-hidden="true" />
            <span>{renderInlineMarkdown(b)}</span>
          </li>
        ))}
      </ul>
    )
    bullets = []
  }

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim()
    if (!line) {
      flushBullets(idx)
      return
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      bullets.push(line.slice(2).trim())
      return
    }
    flushBullets(idx)
    if (line.startsWith("### ")) {
      blocks.push(
        <h3 key={`h3-${idx}`} className="text-base font-medium tracking-tight text-[#EDEDED] mt-4 mb-2">
          {line.slice(4).trim()}
        </h3>
      )
      return
    }
    if (line.startsWith("## ")) {
      blocks.push(
        <h3 key={`h2-${idx}`} className="text-base font-medium text-[#EDEDED] mt-4 mb-2">
          {line.slice(3).trim()}
        </h3>
      )
      return
    }
    blocks.push(
      <p key={`p-${idx}`} className="text-sm text-[#A6A6A6] leading-relaxed my-2">
        {renderInlineMarkdown(line)}
      </p>
    )
  })
  flushBullets(lines.length)

  return <div>{blocks}</div>
}

export default function AndroidPage() {
  const [release, setRelease] = useState<GithubRelease>(FALLBACK_RELEASE)
  const [loading, setLoading] = useState(true)
  const [downloads, setDownloads] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchAndroidDownloads(controller.signal).then(setDownloads).catch(() => {
      // Omit the statistic when a complete release history isn't available.
    })
    return () => controller.abort()
  }, [])

  const markReleaseSeen = (tag: string) => {
    if (!tag) return
    try {
      window.localStorage.setItem(ANDROID_RELEASE_SEEN_KEY, tag)
      window.sessionStorage.setItem(ANDROID_RELEASE_CACHE_KEY, tag)
    } catch {
      // Ignore storage errors
    }
  }

  useEffect(() => {
    async function fetchRelease() {
      try {
        const response = await fetch("https://api.github.com/repos/not-ayan/Wallwidgy_Android/releases/latest")
        if (response.ok) {
          const data = await response.json()
          const apkAssets = (data.assets || []).filter((a: ReleaseAsset) => a.name?.endsWith(".apk"))
          if (apkAssets.length > 0) {
            const nextRelease: GithubRelease = {
              tag_name: data.tag_name || FALLBACK_RELEASE.tag_name,
              name: data.name || FALLBACK_RELEASE.name,
              published_at: data.published_at || FALLBACK_RELEASE.published_at,
              html_url: data.html_url || FALLBACK_RELEASE.html_url,
              assets: apkAssets,
              body: data.body || FALLBACK_RELEASE.body
            }
            setRelease(nextRelease)
            markReleaseSeen(nextRelease.tag_name)
            return
          }
        }
        markReleaseSeen(FALLBACK_RELEASE.tag_name)
      } catch (err) {
        console.warn("Could not fetch release from GitHub API, using fallback data:", err)
        markReleaseSeen(FALLBACK_RELEASE.tag_name)
      } finally {
        setLoading(false)
      }
    }
    fetchRelease()
  }, [])

  const builds = [...release.assets].sort(
    (a, b) => parseApkArch(a.name).order - parseApkArch(b.name).order
  )
  const primary = builds[0]
  const stats: { value: string, label: string, title?: string }[] = [
    { value: release.tag_name, label: "Version" },
    { value: formatSize(primary.size), label: "APK size" },
    ...(downloads !== null ? [{
      value: formatDownloads(downloads),
      label: "Downloads",
      title: `${downloads.toLocaleString("en-US")} APK downloads across all releases`
    }] : []),
    { value: "Free", label: "No ads" },
  ]

  return (
    <div className="min-h-screen bg-[#0A0A0A] font-aspekta text-[#EDEDED] antialiased selection:bg-white selection:text-black">
      <Header showBackButton backUrl="/" />
      <main className="mx-auto w-[88%] max-w-[1120px] pt-28 md:w-[82%] md:pt-32">
        <section className="mb-10 grid grid-cols-[auto_1fr] items-center gap-x-5 md:mb-14 md:grid-cols-[1fr_auto]">
          <img
            src="/android/winter-icon.png" alt="" width={1000} height={1000}
            className="size-[clamp(4.5rem,20vw,6rem)] rounded-[23%] ring-1 ring-inset ring-white/10 md:col-start-2 md:row-span-3 md:size-[clamp(12rem,20vw,16rem)]"
          />
          <div className="md:col-start-1 md:row-start-1">
            <h1 className="text-[clamp(1.75rem,8vw,2.5rem)] font-medium leading-[1.1] tracking-[-0.045em] md:text-[clamp(3.25rem,5vw,4.5rem)]">WallWidgy</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm md:mt-3 md:text-base">
              <a href="https://github.com/not-ayan" className="font-medium text-[#97ED8C] hover:underline">Ayan Biswas</a>
              <span aria-hidden="true" className="hidden size-1 rounded-full bg-white/30 sm:block" />
              <span className="basis-full text-[#aaa] sm:basis-auto">Wallpaper App for Android</span>
            </div>
          </div>

          <dl aria-busy={loading} className="col-span-2 my-7 flex items-center divide-x divide-white/15 md:col-span-1 md:my-8">
            {stats.map(({ label, value, title }) => (
              <div key={label} title={title} className="flex flex-1 flex-col-reverse items-center gap-1 md:flex-none md:px-6 md:first:pl-0 lg:px-8">
                <dt className="text-[11px] text-[#aaa] sm:text-xs">{label}</dt>
                <dd className="whitespace-nowrap text-sm font-medium tabular-nums sm:text-base">{value}</dd>
              </div>
            ))}
          </dl>

          <div id="downloads" className="col-span-2 flex scroll-mt-24 items-center gap-1 min-[370px]:gap-3 sm:gap-4 md:col-span-1 lg:gap-6">
            <div className="flex h-12 flex-1 items-stretch rounded-full bg-[#97ED8C] text-sm font-semibold text-[#0b200e] sm:flex-none">
              <a
                href={primary.browser_download_url}
                title={`Download ${parseApkArch(primary.name).arch} · ${formatSize(primary.size)}`}
                className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-l-full px-2 transition-colors hover:bg-white/20 sm:px-7 lg:px-9"
              >
                <Download size={17} strokeWidth={2.2} /> Download APK
              </a>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger aria-label="Choose APK build" title="Choose APK build" className="grid w-12 place-items-center rounded-r-full border-l border-black/20 hover:bg-white/20">
                  <ChevronDown size={18} />
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content sideOffset={8} align="end" collisionPadding={16} className="z-[200] w-[min(21rem,90vw)] rounded-2xl border border-white/10 bg-[#181818] p-1.5 font-aspekta text-[#ededed] shadow-xl">
                    <DropdownMenu.Label className="px-3 py-2 text-xs text-[#aaa]">Download {release.tag_name}</DropdownMenu.Label>
                    {builds.map(asset => {
                      const { arch, desc } = parseApkArch(asset.name)
                      return (
                        <DropdownMenu.Item key={asset.name} asChild>
                          <a href={asset.browser_download_url} className="flex items-center justify-between gap-2 rounded-xl px-3 py-3 text-sm outline-none data-[highlighted]:bg-white/10">
                            <span>{arch}<span className="mt-1 block text-xs text-[#aaa]">{desc}</span></span>
                            <span className="whitespace-nowrap text-xs">{formatSize(asset.size)}</span>
                          </a>
                        </DropdownMenu.Item>
                      )
                    })}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
            <ShareButton />
            <a href={REPOSITORY} aria-label="GitHub" title="GitHub" className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full text-sm font-medium text-[#ccc] hover:text-white">
              <Github size={19} /><span className="hidden sm:inline">GitHub</span>
            </a>
          </div>
        </section>

        <ScreenshotGallery />

        <div className="mt-12 grid gap-x-20 gap-y-10 md:mt-16 md:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
          <section>
            <h2 className="text-2xl font-medium tracking-tight">About this app</h2>
            <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-[#aaa]">
              <p>Browse curated wallpapers and community uploads on your Android phone or tablet. Search by tag, save your favorites or share a wallpaper of your own.</p>
              <p>Try effects like Waves and Pixelate before you set a wallpaper. Copy colors from its palette, or let Android match the app icon to your theme.</p>
              <p>Set different schedules for your home and lock screens. WallWidgy can rotate through your favorites or a folder on your device and back up the pair you’re using now.</p>
            </div>
          </section>

          <aside className="md:row-span-2">
            <h2 className="text-2xl font-medium tracking-tight">App info</h2>
            <dl className="mt-3 divide-y divide-white/10 text-sm">
              {[
                ["Updated", formatDate(release.published_at)],
                ["Platform", "Android"],
                ["Default build", parseApkArch(primary.name).arch],
                ["License", "MIT"],
              ].map(([key, value]) => (
                <div key={key} className="flex justify-between gap-3 py-3.5">
                  <dt className="text-[#aaa]">{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <a href={release.html_url} className="mt-4 inline-flex items-center gap-2 text-sm text-[#97ED8C] hover:underline">Release on GitHub <ExternalLink size={14} /></a>
          </aside>

          <section className="min-w-0 border-t border-white/10 pt-9">
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="text-2xl font-medium tracking-tight">What’s new</h2>
              <a className="inline-flex items-center gap-2 text-sm text-[#97ED8C] hover:underline" href={`${REPOSITORY}/releases`}>All releases <ExternalLink size={14} /></a>
            </div>
            <div className="break-words"><ReleaseNotesBody markdown={release.body} /></div>
          </section>
        </div>
      </main>
      <Footer />
      <BackToTop />
    </div>
  )
}
