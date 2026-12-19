"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import Masonry from "react-masonry-css"
import { SignInButton, useAuth } from "@clerk/nextjs"
import {
  Heart,
  Lock,
  Monitor,
  Search,
  ShieldCheck,
  Smartphone,
  Upload,
} from "lucide-react"
import Header from "@/app/components/Header"
import Footer from "@/app/components/Footer"
import BackToTop from "@/app/components/BackToTop"
import {
  COMMUNITY_CATEGORIES,
  type CommunityReportReason,
  type CommunitySort,
  type CommunitySubmissionDTO,
} from "@/lib/community-client"
import { resolveResponsiveLayoutMode } from "@/lib/ui-state-helpers"
import { showSakugaToast } from "@/lib/toast"

const CommunityWallpaperModal = dynamic(
  () => import("@/app/components/CommunityWallpaperModal"),
  { ssr: false }
)

const MASONRY_BREAKPOINTS = {
  default: 4,
  1400: 3,
  1100: 2,
  700: 1,
}

const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  pending: { label: "In review", tone: "text-[#D9B675]" },
  approved: { label: "Published", tone: "text-[#78C496]" },
  rejected: { label: "Returned", tone: "text-[#DF8484]" },
}

type ViewTab = "gallery" | "mine"
type OrientationFilter = "All" | "Mobile" | "Desktop"
type LayoutMode = "masonry" | "grid"

export default function CommunityClient() {
  const { isLoaded, isSignedIn } = useAuth()
  const [tab, setTab] = useState<ViewTab>("gallery")
  const [orientation, setOrientation] = useState<OrientationFilter>("All")
  const [category, setCategory] = useState<string>("All")
  const [sort, setSort] = useState<CommunitySort>("newest")
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("masonry")
  const layoutModeRef = useRef<LayoutMode>("masonry")
  layoutModeRef.current = layoutMode
  const hasManualLayoutRef = useRef(false)
  const lastViewportWidthRef = useRef<number | null>(null)
  const [searchInput, setSearchInput] = useState("")

  const handleLayoutChange = useCallback((mode: LayoutMode) => {
    hasManualLayoutRef.current = true
    setLayoutMode(mode)
  }, [])

  useEffect(() => {
    let rafId = 0
    const checkViewport = () => {
      rafId = 0
      const width = window.innerWidth
      const result = resolveResponsiveLayoutMode({
        prevWidth: lastViewportWidthRef.current,
        nextWidth: width,
        currentLayout: layoutModeRef.current,
        hasManualOverride: hasManualLayoutRef.current,
      })
      if (!result.shouldUpdate) return
      lastViewportWidthRef.current = width
      setLayoutMode((prev) => (prev === result.layoutMode ? prev : result.layoutMode))
    }
    const scheduleResize = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(checkViewport)
    }
    checkViewport()
    window.addEventListener("resize", scheduleResize, { passive: true })
    return () => {
      window.removeEventListener("resize", scheduleResize)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [])
  const [query, setQuery] = useState("")

  const [items, setItems] = useState<CommunitySubmissionDTO[]>([])
  const [mineItems, setMineItems] = useState<CommunitySubmissionDTO[]>([])
  const [total, setTotal] = useState(0)
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [selected, setSelected] = useState<CommunitySubmissionDTO | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(searchInput.trim()), 240)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const loadGallery = useCallback(async () => {
    if (!isSignedIn) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (category !== "All") params.set("category", category)
      if (orientation !== "All") params.set("orientation", orientation)
      params.set("sort", sort)
      if (query) params.set("q", query)
      params.set("limit", "60")

      const res = await fetch(`/api/community?${params.toString()}`, { cache: "no-store" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Could not load community archive")
      }
      const data = (await res.json()) as {
        items: CommunitySubmissionDTO[]
        total: number
        isAdmin?: boolean
      }
      setItems(Array.isArray(data.items) ? data.items : [])
      setTotal(Number(data.total || 0))
      setIsAdmin(Boolean(data.isAdmin))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load community archive")
    } finally {
      setLoading(false)
    }
  }, [isSignedIn, category, orientation, sort, query])

  const loadMine = useCallback(async () => {
    if (!isSignedIn) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/community/mine", { cache: "no-store" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Could not load your uploads")
      }
      const data = (await res.json()) as {
        items: CommunitySubmissionDTO[]
        isAdmin?: boolean
      }
      setMineItems(Array.isArray(data.items) ? data.items : [])
      setIsAdmin(Boolean(data.isAdmin))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your uploads")
    } finally {
      setLoading(false)
    }
  }, [isSignedIn])

  useEffect(() => {
    if (!isSignedIn) return
    if (tab === "gallery") loadGallery()
    else loadMine()
  }, [isSignedIn, tab, loadGallery, loadMine])

  useEffect(() => {
    if (!selected) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelected(null)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [selected])

  const handleToggleLike = async (item: CommunitySubmissionDTO, e?: React.MouseEvent) => {
    e?.stopPropagation()
    if (item.status !== "approved") return
    try {
      const res = await fetch(`/api/community/${encodeURIComponent(item.id)}/like`, {
        method: "POST",
      })
      if (!res.ok) throw new Error("Could not update like")
      const data = (await res.json()) as { liked: boolean; likeCount: number }
      const patch = (row: CommunitySubmissionDTO) =>
        row.id === item.id ? { ...row, likedByMe: data.liked, likeCount: data.likeCount } : row
      setItems((prev) => prev.map(patch))
      setMineItems((prev) => prev.map(patch))
      setSelected((prev) => (prev ? patch(prev) : null))
    } catch {
      showSakugaToast("Could not update like")
    }
  }

  const handleDownload = async (item: CommunitySubmissionDTO) => {
    try {
      if (item.status === "approved") {
        fetch(`/api/community/${encodeURIComponent(item.id)}/download`, { method: "POST" }).catch(() => {})
      }
      const res = await fetch(item.fullUrl)
      if (!res.ok) throw new Error("Download failed")
      const blob = await res.blob()
      const objectUrl = URL.createObjectURL(blob)
      const a = document.createElement("a")
      const safeTitle =
        item.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "wallpaper"
      const ext =
        item.mimeType === "image/png" ? "png" : item.mimeType === "image/webp" ? "webp" : "jpg"
      a.href = objectUrl
      a.download = `${safeTitle}.${ext}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)

      if (item.status === "approved") {
        const bump = (row: CommunitySubmissionDTO) =>
          row.id === item.id ? { ...row, downloadCount: row.downloadCount + 1 } : row
        setItems((prev) => prev.map(bump))
        setSelected((prev) => (prev ? bump(prev) : null))
      }
      showSakugaToast("Download started")
    } catch {
      window.open(item.fullUrl, "_blank", "noopener,noreferrer")
    }
  }

  const handleDelete = async (item: CommunitySubmissionDTO) => {
    const res = await fetch(`/api/community/${encodeURIComponent(item.id)}`, {
      method: "DELETE",
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      showSakugaToast(body.message || "Could not delete submission")
      return
    }
    setItems((prev) => prev.filter((r) => r.id !== item.id))
    setMineItems((prev) => prev.filter((r) => r.id !== item.id))
    setSelected(null)
    showSakugaToast("Submission deleted")
  }

  const handleSubmitReport = async (
    item: CommunitySubmissionDTO,
    reason: CommunityReportReason,
    details?: string
  ) => {
    const res = await fetch(`/api/community/${encodeURIComponent(item.id)}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason, details }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      showSakugaToast(data.message || "Could not submit report")
      return
    }
    if (data.autoHidden) {
      setItems((prev) => prev.filter((r) => r.id !== item.id))
      setSelected(null)
      showSakugaToast("Reported and queued for review")
    } else {
      showSakugaToast("Report sent")
    }
  }

  const visibleItems = tab === "gallery" ? items : mineItems
  const selectedIndex = selected ? visibleItems.findIndex((i) => i.id === selected.id) : -1
  const categoryOptions = useMemo(() => ["All", ...COMMUNITY_CATEGORIES], [])

  return (
    <main className="min-h-screen bg-[#0A0A0A] text-[#EDEDED] flex flex-col">
      <Header showBackButton={true} backUrl="/" />

      <div className="flex-1 pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-[90%] md:max-w-[88%] xl:max-w-[85%] w-full mx-auto">
        {!isLoaded ? (
          <div className="py-28 flex items-center justify-center">
            <div className="w-5 h-5 border border-white/20 border-t-[#EDEDED] rounded-full animate-spin" />
          </div>
        ) : !isSignedIn ? (
          <section className="max-w-md mx-auto my-16 rounded-2xl bg-[#121212] border border-white/[0.08] p-8">
            <div className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-white/[0.08] flex items-center justify-center mb-6">
              <Lock className="w-4 h-4 stroke-[1.5] text-[#8E8E8E]" />
            </div>
            <h1 className="font-aspekta text-2xl font-normal tracking-tight text-[#EDEDED]">
              Members archive
            </h1>
            <p className="text-sm text-[#8E8E8E] mt-2 leading-relaxed">
              Sign in with your WallWidgy account to view community uploads and submit your own
              wallpapers.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <SignInButton mode="modal">
                <button className="h-9 px-4 rounded-lg bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors">
                  Sign in
                </button>
              </SignInButton>
              <Link
                href="/"
                className="h-9 px-4 rounded-lg border border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] text-xs font-medium inline-flex items-center transition-colors"
              >
                Back
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Editorial Header — matches home page weight and restraint */}
            <header className="pb-8 border-b border-white/[0.06]">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div>
                  <h1 className="font-aspekta text-4xl sm:text-5xl font-normal tracking-tight text-[#EDEDED] leading-none">
                    Community
                  </h1>
                  <p className="mt-3 text-sm text-[#8E8E8E]">
                    Reviewed wallpapers submitted by WallWidgy members
                    {tab === "gallery" && !loading ? (
                      <span className="font-mono tabular-nums text-[#5E5E64]"> · {total}</span>
                    ) : null}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <Link
                      href="/admin/community"
                      className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-[#121212] hover:bg-[#1A1A1A] border border-white/[0.08] text-xs font-medium text-[#EDEDED] transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4 stroke-[1.5] text-[#8E8E8E]" />
                      <span>Moderation</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab(tab === "gallery" ? "mine" : "gallery")}
                    className={`h-9 px-3.5 rounded-lg border text-xs font-medium transition-colors ${
                      tab === "mine"
                        ? "bg-[#1A1A1A] border-white/[0.16] text-[#EDEDED]"
                        : "bg-transparent border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED]"
                    }`}
                  >
                    {tab === "mine" ? "All uploads" : "My uploads"}
                  </button>
                  <Link
                    href="/community/submit"
                    className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors"
                  >
                    <Upload className="w-4 h-4 stroke-[1.5]" />
                    <span>Submit</span>
                  </Link>
                </div>
              </div>
            </header>

            {/* Filter Rail */}
            {tab === "gallery" && (
              <div className="py-6 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 stroke-[1.5] text-[#5E5E64] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search title, series, tag"
                      className="w-full h-9 bg-[#121212] border border-white/[0.08] rounded-lg pl-10 pr-14 text-xs text-[#EDEDED] placeholder-[#5E5E64] focus:outline-none focus:border-white/[0.2] transition-colors"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => setSearchInput("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#8E8E8E] hover:text-[#EDEDED]"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="inline-flex items-center p-1 rounded-lg bg-[#121212] border border-white/[0.08]">
                      {(["All", "Mobile", "Desktop"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setOrientation(opt)}
                          className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-md text-xs font-medium transition-colors ${
                            orientation === opt
                              ? "bg-[#222224] text-[#EDEDED]"
                              : "text-[#8E8E8E] hover:text-[#EDEDED]"
                          }`}
                        >
                          {opt === "Mobile" && <Smartphone className="w-3.5 h-3.5 stroke-[1.5]" />}
                          {opt === "Desktop" && <Monitor className="w-3.5 h-3.5 stroke-[1.5]" />}
                          <span>{opt}</span>
                        </button>
                      ))}
                    </div>

                    <select
                      aria-label="Sort community wallpapers"
                      value={sort}
                      onChange={(e) => setSort(e.target.value as CommunitySort)}
                      className="h-9 px-3 rounded-lg bg-[#121212] border border-white/[0.08] text-xs font-medium text-[#EDEDED] focus:outline-none focus:border-white/[0.2] cursor-pointer"
                    >
                      <option value="newest">Newest</option>
                      <option value="popular">Most liked</option>
                      <option value="downloads">Most downloaded</option>
                    </select>

                    <div className="inline-flex items-center gap-0.5 bg-white/[0.04] rounded-full p-1 border border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => handleLayoutChange("masonry")}
                        className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                          layoutMode === "masonry"
                            ? "bg-[#EDEDED] text-black"
                            : "text-[#8E8E8E] hover:text-[#EDEDED]"
                        }`}
                        title="Masonry layout"
                      >
                        Masonry
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLayoutChange("grid")}
                        className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                          layoutMode === "grid"
                            ? "bg-[#EDEDED] text-black"
                            : "text-[#8E8E8E] hover:text-[#EDEDED]"
                        }`}
                        title="Grid layout"
                      >
                        Grid
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {categoryOptions.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`h-8 px-3 rounded-lg text-xs font-medium shrink-0 transition-colors border ${
                        category === cat
                          ? "bg-[#EDEDED] text-[#0A0A0A] border-[#EDEDED]"
                          : "bg-transparent text-[#8E8E8E] border-white/[0.08] hover:text-[#EDEDED] hover:border-white/[0.16]"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Gallery Body */}
            {error ? (
              <div className="my-12 rounded-2xl bg-[#121212] border border-white/[0.08] p-8 text-center">
                <p className="text-sm text-[#EDEDED]">{error}</p>
                <button
                  type="button"
                  onClick={() => (tab === "gallery" ? loadGallery() : loadMine())}
                  className="mt-4 h-9 px-4 rounded-lg bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium hover:bg-white transition-colors"
                >
                  Retry
                </button>
              </div>
            ) : loading ? (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 mt-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className={`rounded-xl bg-[#121212] border border-white/[0.06] ${
                      i % 2 === 0 ? "aspect-[9/16]" : "aspect-[3/4]"
                    }`}
                  />
                ))}
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="my-16 text-center max-w-sm mx-auto">
                <p className="text-sm font-medium text-[#EDEDED]">
                  {tab === "mine"
                    ? "No submissions yet"
                    : "No community wallpapers match these filters"}
                </p>
                <p className="text-xs text-[#8E8E8E] mt-1.5 leading-relaxed">
                  {tab === "mine"
                    ? "Submit a wallpaper to see its review status here."
                    : "Adjust the filters above or share the first wallpaper in this category."}
                </p>
                <Link
                  href="/community/submit"
                  className="inline-flex items-center gap-2 mt-5 h-9 px-4 rounded-lg bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium hover:bg-white transition-colors"
                >
                  <Upload className="w-4 h-4 stroke-[1.5]" />
                  <span>Submit wallpaper</span>
                </Link>
              </div>
            ) : layoutMode === "grid" ? (
              <div className="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 mt-2">
                {visibleItems.map((item) => {
                  const statusMeta = STATUS_LABEL[item.status]
                  const isPortrait = item.orientation !== "Desktop"
                  return (
                    <article
                      key={item.id}
                      onClick={() => setSelected(item)}
                      className={`group relative rounded-2xl overflow-hidden bg-[#121212] border border-white/[0.06] hover:border-white/[0.16] cursor-pointer transition-colors ${
                        isPortrait ? "aspect-[9/16]" : "aspect-[3/2]"
                      }`}
                    >
                      <img
                        src={item.thumbUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full block object-cover"
                      />

                      <div
                        className={`inset-x-0 bottom-0 px-3 py-2.5 bg-[#0A0A0A]/90 border-t border-white/[0.06] flex items-center justify-between gap-2 transition-opacity ${
                          tab === "mine"
                            ? "absolute opacity-100"
                            : "absolute opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#EDEDED] truncate">{item.title}</p>
                          <p className="text-[11px] text-[#8E8E8E] truncate">
                            {tab === "mine" && statusMeta ? (
                              <span className={statusMeta.tone}>{statusMeta.label}</span>
                            ) : (
                              item.author.name
                            )}
                          </p>
                        </div>

                        {item.status === "approved" && (
                          <button
                            type="button"
                            onClick={(e) => handleToggleLike(item, e)}
                            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-mono tabular-nums border shrink-0 transition-colors ${
                              item.likedByMe
                                ? "bg-[#EDEDED] text-[#0A0A0A] border-[#EDEDED]"
                                : "bg-[#1A1A1A] text-[#EDEDED] border-white/[0.08] hover:border-white/[0.2]"
                            }`}
                            aria-label={item.likedByMe ? "Unlike" : "Like"}
                          >
                            <Heart
                              className={`w-3.5 h-3.5 stroke-[1.5] ${
                                item.likedByMe ? "fill-[#0A0A0A]" : ""
                              }`}
                            />
                            <span>{item.likeCount}</span>
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <Masonry
                breakpointCols={MASONRY_BREAKPOINTS}
                className="my-masonry-grid mt-2"
                columnClassName="my-masonry-grid_column"
              >
                {visibleItems.map((item) => {
                  const statusMeta = STATUS_LABEL[item.status]
                  return (
                    <article
                      key={item.id}
                      onClick={() => setSelected(item)}
                      className="mb-4 sm:mb-6 group relative rounded-2xl overflow-hidden bg-[#121212] border border-white/[0.06] hover:border-white/[0.16] cursor-pointer transition-colors"
                    >
                      <img
                        src={item.thumbUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-auto block object-cover"
                      />

                      {/* Hover-only quiet caption on Gallery; persistent hairline footer on My Uploads */}
                      <div
                        className={`inset-x-0 bottom-0 px-3 py-2.5 bg-[#0A0A0A]/90 border-t border-white/[0.06] flex items-center justify-between gap-2 transition-opacity ${
                          tab === "mine"
                            ? "relative opacity-100"
                            : "absolute opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#EDEDED] truncate">{item.title}</p>
                          <p className="text-[11px] text-[#8E8E8E] truncate">
                            {tab === "mine" && statusMeta ? (
                              <span className={statusMeta.tone}>{statusMeta.label}</span>
                            ) : (
                              item.author.name
                            )}
                          </p>
                        </div>

                        {item.status === "approved" && (
                          <button
                            type="button"
                            onClick={(e) => handleToggleLike(item, e)}
                            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-mono tabular-nums border shrink-0 transition-colors ${
                              item.likedByMe
                                ? "bg-[#EDEDED] text-[#0A0A0A] border-[#EDEDED]"
                                : "bg-[#1A1A1A] text-[#EDEDED] border-white/[0.08] hover:border-white/[0.2]"
                            }`}
                            aria-label={item.likedByMe ? "Unlike" : "Like"}
                          >
                            <Heart
                              className={`w-3.5 h-3.5 stroke-[1.5] ${
                                item.likedByMe ? "fill-[#0A0A0A]" : ""
                              }`}
                            />
                            <span>{item.likeCount}</span>
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </Masonry>
            )}
          </>
        )}
      </div>

      <CommunityWallpaperModal
        isOpen={Boolean(selected)}
        item={selected}
        isAdmin={isAdmin}
        hasPrevious={selectedIndex > 0}
        hasNext={selectedIndex >= 0 && selectedIndex < visibleItems.length - 1}
        onPrevious={() => {
          if (selectedIndex > 0) setSelected(visibleItems[selectedIndex - 1])
        }}
        onNext={() => {
          if (selectedIndex >= 0 && selectedIndex < visibleItems.length - 1) {
            setSelected(visibleItems[selectedIndex + 1])
          }
        }}
        onClose={() => setSelected(null)}
        onToggleLike={handleToggleLike}
        onDownload={handleDownload}
        onReport={handleSubmitReport}
        onDelete={handleDelete}
      />

      <Footer />
      <BackToTop />
    </main>
  )
}
