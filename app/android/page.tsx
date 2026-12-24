'use client'

import { useState, useEffect, type ReactNode } from "react"
import { Download, ChevronLeft, ChevronRight, ExternalLink, Calendar, Sparkles } from "lucide-react"
import Header from "../components/Header"
import Footer from "../components/Footer"
import BackToTop from "../components/BackToTop"

const ANDROID_RELEASE_SEEN_KEY = "wallwidgy_android_seen_release"
const ANDROID_RELEASE_CACHE_KEY = "wallwidgy_android_latest_tag_cache"

interface ReleaseAsset {
  name: string
  browser_download_url: string
  size: number
  download_count: number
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
      size: 13930130,
      download_count: 0
    },
    {
      name: "Wallwidgy-v2.0-armeabi-v7a-release.apk",
      browser_download_url: "https://github.com/not-ayan/Wallwidgy_Android/releases/download/v2.0/Wallwidgy-v2.0-armeabi-v7a-release.apk",
      size: 10801502,
      download_count: 0
    },
    {
      name: "Wallwidgy-v2.0-all-universal-release.apk",
      browser_download_url: "https://github.com/not-ayan/Wallwidgy_Android/releases/download/v2.0/Wallwidgy-v2.0-all-universal-release.apk",
      size: 49394331,
      download_count: 0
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

const SCREENSHOTS = [
  { url: "/android/v2-home.jpg", label: "Home gallery" },
  { url: "/android/v2-details.jpg", label: "Wallpaper details & palette" },
  { url: "/android/v2-community.jpg", label: "Community gallery" },
  { url: "/android/v2-autorotate.jpg", label: "Auto rotate & backup" },
  { url: "/android/v2-icons.jpg", label: "App icon switcher (OG · Winter · Neo)" },
  { url: "/android/v2-search.jpg", label: "Interactive search" },
  { url: "/android/v2-tags.jpg", label: "Active tag filter & back navigation" },
  { url: "/android/v2-profile.jpg", label: "Profile & synced setups" },
  { url: "/android/v2-favorites.jpg", label: "Saved favorites" },
  { url: "/android/v2-updater.jpg", label: "In-app updater" }
]

function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric"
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
      desc: "Modern 64-bit devices (recommended for most phones & tablets)",
      recommend: true,
      order: 0
    }
  } else if (nameLower.includes("armeabi-v7a")) {
    return {
      arch: "ARMEABI-v7a",
      desc: "Older 32-bit Android devices",
      recommend: false,
      order: 1
    }
  } else if (nameLower.includes("universal") || nameLower.includes("all-universal")) {
    return {
      arch: "Universal Package",
      desc: "Compatible with all chipsets",
      recommend: false,
      order: 2
    }
  }
  return {
    arch: "Standard Build",
    desc: "Default Android archive",
    recommend: false,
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
            <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#B2FE78] shrink-0" aria-hidden="true" />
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
        <h3 key={`h3-${idx}`} className="text-xs font-mono uppercase tracking-wider text-[#7A7A7A] mt-4 mb-2">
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
  const [currentScreen, setCurrentScreen] = useState(0)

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

  useEffect(() => {
    if (typeof window === "undefined") return
    const nextIdx = (currentScreen + 1) % SCREENSHOTS.length
    const preloadImg = new window.Image()
    preloadImg.src = SCREENSHOTS[nextIdx].url
    return () => {
      preloadImg.src = ""
    }
  }, [currentScreen])

  const sortedAssets = [...release.assets].sort(
    (a, b) => parseApkArch(a.name).order - parseApkArch(b.name).order
  )
  const totalDownloads = release.assets.reduce((acc, a) => acc + (a.download_count || 0), 0)

  const nextScreenshot = () => {
    setCurrentScreen((prev) => (prev + 1) % SCREENSHOTS.length)
  }

  const prevScreenshot = () => {
    setCurrentScreen((prev) => (prev - 1 + SCREENSHOTS.length) % SCREENSHOTS.length)
  }

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#EDEDED] font-aspekta selection:bg-white selection:text-black antialiased flex flex-col justify-between">
      <Header showBackButton={true} backUrl="/" />

      <main className="pt-28 sm:pt-32 pb-24 max-w-[90%] md:max-w-[88%] xl:max-w-[85%] mx-auto px-4 sm:px-6 lg:px-8 w-full flex-1">
        <div className="max-w-3xl mx-auto">
          {/* Hero */}
          <div className="text-left sm:text-center pb-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-mono text-[#CCCCCC] mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-[#B2FE78]" aria-hidden="true" />
              <span>{loading ? "Checking latest release…" : `Latest ${release.tag_name}`}</span>
              {!loading && (
                <>
                  <span className="text-white/20">•</span>
                  <span className="text-[#8E8E8E]">{formatDate(release.published_at)}</span>
                </>
              )}
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-medium tracking-tight text-[#EDEDED] leading-[1.1] mb-6">
              Carrying the gallery everywhere
            </h1>

            <p className="text-base sm:text-lg text-[#8E8E8E] font-normal leading-relaxed mb-4 max-w-2xl mx-auto">
              Curated wallpapers, a live effects editor, community submissions, automatic rotation, and custom adaptive icons — built natively for Android phones and tablets.
            </p>

            <p className="text-sm sm:text-base font-medium text-[#EDEDED] mb-8">
              100% free, open source, and built without advertisements.
            </p>
          </div>

          <div className="border-t border-white/[0.08] my-12" />

          {/* Section 01: Direct Install Packages */}
          <section className="space-y-6">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <span className="text-xs font-mono text-[#555555] block">01</span>
              <div className="flex items-center gap-3 text-xs font-mono text-[#8E8E8E]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#666666]" />
                  {formatDate(release.published_at)}
                </span>
                {totalDownloads > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.06]">
                    {totalDownloads.toLocaleString()} downloads
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-4 flex-wrap">
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#EDEDED]">
                Download {release.tag_name}
              </h2>
              <a
                href={release.html_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
              >
                <span>GitHub Release</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <p className="text-sm sm:text-base text-[#8E8E8E] leading-relaxed">
              Pick the APK matching your device architecture. Almost all phones and tablets made after 2016 use <span className="text-[#EDEDED]">ARM64-v8a</span>.
            </p>

            <div className="space-y-3 pt-2">
              {sortedAssets.map((asset) => {
                const arch = parseApkArch(asset.name)
                return (
                  <a
                    key={asset.name}
                    href={asset.browser_download_url}
                    className={`flex items-center justify-between gap-4 p-4 rounded-xl border transition-all ${
                      arch.recommend
                        ? "bg-[#EDEDED] text-[#0A0A0A] border-[#EDEDED] hover:bg-white shadow-sm"
                        : "bg-[#121212] text-[#EDEDED] border-white/[0.08] hover:border-white/20 shadow-sm"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm">{arch.arch}</span>
                        {arch.recommend && (
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-black/15 text-black font-semibold">
                            Recommended
                          </span>
                        )}
                      </div>
                      <p className={`text-xs ${arch.recommend ? "text-black/70" : "text-[#707070]"}`}>
                        {arch.desc} &bull; {formatSize(asset.size)}
                      </p>
                    </div>

                    <div className={`flex items-center gap-1.5 text-xs font-medium shrink-0 ${arch.recommend ? "text-black" : "text-[#EDEDED]"}`}>
                      <Download className="w-4 h-4" />
                      <span>Download</span>
                    </div>
                  </a>
                )
              })}
            </div>
          </section>

          {/* Section 02: Release Notes */}
          <section className="space-y-6 mt-16 pt-16 border-t border-white/[0.08]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-[#555555] block">02</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#8E8E8E]">
                <Sparkles className="w-3.5 h-3.5 text-[#B2FE78]" />
                Changelog
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#EDEDED]">
              What&rsquo;s new in {release.tag_name}
            </h2>

            <div className="rounded-2xl bg-[#121212] border border-white/[0.08] p-6 shadow-sm">
              <ReleaseNotesBody markdown={release.body} />
            </div>

            <div className="flex items-center gap-4 text-xs text-[#7A7A7A]">
              <a
                href="https://github.com/not-ayan/Wallwidgy_Android/releases"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 decoration-white/20 hover:text-[#EDEDED] hover:decoration-white transition-colors"
              >
                All releases &rarr;
              </a>
            </div>
          </section>

          {/* Section 03: Interface & Screenshots */}
          <section className="space-y-6 mt-16 pt-16 border-t border-white/[0.08]">
            <span className="text-xs font-mono text-[#555555] block">03</span>

            <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#EDEDED]">
              Visual interface
            </h2>

            <p className="text-sm sm:text-base text-[#8E8E8E] leading-relaxed">
              Fresh captures from Wallwidgy {release.tag_name}. Swipe-friendly details, community gallery, adaptive icon switcher, and auto rotation.
            </p>

            <div className="rounded-2xl bg-[#121212] border border-white/[0.08] p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
                <span className="text-xs font-mono text-[#CCCCCC] truncate pr-2">
                  {SCREENSHOTS[currentScreen].label}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={prevScreenshot}
                    className="p-1.5 rounded-lg border border-white/[0.08] hover:bg-white/[0.06] text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
                    aria-label="Previous screenshot"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono text-[#8E8E8E] min-w-[3.25rem] text-center">
                    {currentScreen + 1} / {SCREENSHOTS.length}
                  </span>
                  <button
                    onClick={nextScreenshot}
                    className="p-1.5 rounded-lg border border-white/[0.08] hover:bg-white/[0.06] text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
                    aria-label="Next screenshot"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex justify-center py-6 bg-[#080808] rounded-xl overflow-hidden border border-white/[0.04]">
                <div className="relative max-w-[260px] rounded-[28px] overflow-hidden shadow-2xl border-4 border-[#1F1F1F] bg-[#000000]">
                  <img
                    src={SCREENSHOTS[currentScreen].url}
                    alt={SCREENSHOTS[currentScreen].label}
                    decoding="async"
                    className="w-full h-auto object-cover"
                  />
                </div>
              </div>

              <div className="flex items-center justify-center gap-1.5 pt-1 flex-wrap">
                {SCREENSHOTS.map((s, idx) => (
                  <button
                    key={s.url}
                    onClick={() => setCurrentScreen(idx)}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === currentScreen ? "w-6 bg-[#EDEDED]" : "w-1.5 bg-white/20 hover:bg-white/40"
                    }`}
                    aria-label={s.label}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* Section 04: Capabilities */}
          <section className="space-y-6 mt-16 pt-16 border-t border-white/[0.08]">
            <span className="text-xs font-mono text-[#555555] block">04</span>

            <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#EDEDED]">
              Engine &amp; capabilities
            </h2>

            <div className="space-y-3 pt-2">
              <div className="p-4 rounded-xl bg-[#121212] border border-white/[0.08] space-y-1 shadow-sm">
                <h3 className="text-sm font-medium text-[#EDEDED]">Studio Effects Editor</h3>
                <p className="text-xs text-[#8E8E8E] leading-relaxed">
                  Apply live Atmosphere, Waves, Pixelate, Hexagons, Grid, and Dot Grid effects with tap-to-fullscreen preview before saving or setting.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#121212] border border-white/[0.08] space-y-1 shadow-sm">
                <h3 className="text-sm font-medium text-[#EDEDED]">Community Gallery &amp; Submissions</h3>
                <p className="text-xs text-[#8E8E8E] leading-relaxed">
                  Browse member uploads, like and download wallpapers, and submit your own directly from the app or web.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#121212] border border-white/[0.08] space-y-1 shadow-sm">
                <h3 className="text-sm font-medium text-[#EDEDED]">Auto Rotate &amp; Backup</h3>
                <p className="text-xs text-[#8E8E8E] leading-relaxed">
                  Schedule separate home and lock screen rotation from favorites, categories, or a local device folder — with one-tap backup of your current wallpapers.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#121212] border border-white/[0.08] space-y-1 shadow-sm">
                <h3 className="text-sm font-medium text-[#EDEDED]">Open Source, Monet &amp; Ad-Free</h3>
                <p className="text-xs text-[#8E8E8E] leading-relaxed">
                  MIT-licensed Kotlin &amp; Compose codebase with zero ads or tracking SDKs, three adaptive icons (OG, Winter, Neo), and layered Monet monochrome support.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <a
                href="https://github.com/not-ayan/Wallwidgy_Android"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-[#EDEDED] underline underline-offset-4 decoration-white/25 hover:decoration-white transition-colors"
              >
                Inspect repository on GitHub &rarr;
              </a>
            </div>
          </section>

          {/* Colophon */}
          <div className="mt-24 pt-12 border-t border-white/[0.08] flex flex-col sm:flex-row items-baseline justify-between gap-4 text-xs text-[#666666]">
            <div>
              Designed &amp; built by{" "}
              <a
                href="https://github.com/not-ayan"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#EDEDED] underline underline-offset-2 hover:opacity-80"
              >
                Ayan Biswas
              </a>
              .
            </div>
            <div className="font-mono">
              WallWidgy &bull; 2026
            </div>
          </div>
        </div>
      </main>

      <Footer />
      <BackToTop />
    </div>
  )
}
