"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { SignInButton, useAuth } from "@clerk/nextjs"
import {
  Download,
  Expand,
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
import {
  DEFAULT_MASONRY_BREAKPOINTS,
  LayoutModePill,
  MasonryOrGrid,
  useResponsiveGridLayout,
} from "@/app/components/WallpaperLayoutGrid"
import { showSakugaToast } from "@/lib/toast"

const CommunityWallpaperModal = dynamic(
  () => import("@/app/components/CommunityWallpaperModal"),
  { ssr: false }
)

const preloadCommunitySearch = () => import("@/app/components/CommunityInteractiveSearch")
const CommunityInteractiveSearch = dynamic(preloadCommunitySearch, { ssr: false })

type ViewTab = "gallery" | "mine"
type OrientationFilter = "All" | "Mobile" | "Desktop"

const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  pending: { label: "In review", tone: "text-[#D9B675]" },
  approved: { label: "Published", tone: "text-[#78C496]" },
  rejected: { label: "Returned", tone: "text-[#DF8484]" },
}

export default function CommunityClient() {
  const { isLoaded, isSignedIn } = useAuth()
  const [tab, setTab] = useState<ViewTab>("gallery")
  const [orientation, setOrientation] = useState<OrientationFilter>("All")
  const [category, setCategory] = useState<string>("All")
  const [sort, setSort] = useState<CommunitySort>("newest")
  const { layoutMode, handleLayoutChange } = useResponsiveGridLayout("masonry")
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [isMac, setIsMac] = useState(false)

  const [items, setItems] = useState<CommunitySubmissionDTO[]>([])
  const [mineItems, setMineItems] = useState<CommunitySubmissionDTO[]>([])
  const [total, setTotal] = useState(0)
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [selected, setSelected] = useState<CommunitySubmissionDTO | null>(null)
  const [modalList, setModalList] = useState<CommunitySubmissionDTO[] | null>(null)

  useEffect(() => {
    setIsMac(navigator?.platform?.includes("Mac") || false)
  }, [])

  useEffect(() => {
    if (!isSignedIn || tab !== "gallery") return
    const handleKeydown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault()
        setIsSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener("keydown", handleKeydown)
    return () => window.removeEventListener("keydown", handleKeydown)
  }, [isSignedIn, tab])

  const loadGallery = useCallback(async () => {
    if (!isSignedIn) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (category !== "All") params.set("category", category)
      if (orientation !== "All") params.set("orientation", orientation)
      params.set("sort", sort)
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
  }, [isSignedIn, category, orientation, sort])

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
  const activeModalItems = modalList ?? visibleItems
  const selectedIndex = selected ? activeModalItems.findIndex((i) => i.id === selected.id) : -1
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
                <button className="h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors">
                  Sign in
                </button>
              </SignInButton>
              <Link
                href="/"
                className="h-9 px-4 rounded-full border border-white/[0.08] bg-white/[0.04] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.08] text-xs font-medium inline-flex items-center transition-colors"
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
                      className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-[#EDEDED] transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4 stroke-[1.5] text-[#8E8E8E]" />
                      <span>Moderation</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab(tab === "gallery" ? "mine" : "gallery")}
                    className={`h-9 px-4 rounded-full border text-xs font-medium transition-colors ${
                      tab === "mine"
                        ? "bg-white/[0.12] border-white/[0.18] text-[#EDEDED]"
                        : "bg-white/[0.04] border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.08]"
                    }`}
                  >
                    {tab === "mine" ? "All uploads" : "My uploads"}
                  </button>
                  <Link
                    href="/community/submit"
                    className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors active:scale-95"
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
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-0.5 p-1 rounded-full bg-white/[0.04] border border-white/[0.08] self-start">
                    {(["All", "Mobile", "Desktop"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setOrientation(opt)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all ${
                          orientation === opt
                            ? "bg-[#EDEDED] text-black shadow-xs"
                            : "text-[#8E8E8E] hover:text-[#EDEDED]"
                        }`}
                      >
                        {opt === "Mobile" && <Smartphone className="w-3.5 h-3.5 stroke-[1.5]" />}
                        {opt === "Desktop" && <Monitor className="w-3.5 h-3.5 stroke-[1.5]" />}
                        <span>{opt}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <select
                      aria-label="Sort community wallpapers"
                      value={sort}
                      onChange={(e) => setSort(e.target.value as CommunitySort)}
                      className="h-9 px-3.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#EDEDED] focus:outline-none focus:border-white/[0.2] cursor-pointer"
                    >
                      <option value="newest" className="bg-[#121212]">Newest</option>
                      <option value="popular" className="bg-[#121212]">Most liked</option>
                      <option value="downloads" className="bg-[#121212]">Most downloaded</option>
                    </select>

                    <LayoutModePill layoutMode={layoutMode} onChange={handleLayoutChange} />
                  </div>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {categoryOptions.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-all duration-200 active:scale-95 border ${
                        category === cat
                          ? "bg-[#EDEDED] text-black border-transparent shadow-xs"
                          : "bg-white/[0.04] text-[#8E8E8E] border-white/[0.08] hover:bg-white/[0.08] hover:text-[#EDEDED]"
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
                  className="mt-4 h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium hover:bg-white transition-colors"
                >
                  Retry
                </button>
              </div>
            ) : loading ? (
              <div className="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 mt-2">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className={`rounded-2xl bg-white/[0.04] animate-pulse ${
                      orientation === "Mobile" ? "aspect-[9/16]" : "aspect-[3/2]"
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
                  className="inline-flex items-center gap-2 mt-5 h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium hover:bg-white transition-colors"
                >
                  <Upload className="w-4 h-4 stroke-[1.5]" />
                  <span>Submit wallpaper</span>
                </Link>
              </div>
            ) : (
              <MasonryOrGrid
                layoutMode={layoutMode}
                breakpointCols={DEFAULT_MASONRY_BREAKPOINTS}
                gridClassName="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4"
                masonryClassName="my-masonry-grid"
              >
                {visibleItems.map((item, index) => {
                  const statusMeta = STATUS_LABEL[item.status]
                  // Matches WallpaperGrid.tsx verbatim:
                  // - Masonry: each card uses its own orientation (Mobile -> 9/16, Desktop -> 3/2)
                  // - Grid: uniform contact-sheet cells driven by active filter (Mobile -> 9/16, All/Desktop -> 3/2)
                  const isPortraitAspect =
                    layoutMode === "masonry"
                      ? item.orientation === "Mobile"
                      : orientation === "Mobile"
                  return (
                    <div
                      key={item.id}
                      className={`${layoutMode === "masonry" ? "mb-4 sm:mb-6" : ""} ${
                        index >= 8 ? "wallpaper-card-deferred" : ""
                      }`}
                    >
                      <article
                        onClick={() => setSelected(item)}
                        className={`group relative ${
                          isPortraitAspect ? "aspect-[9/16]" : "aspect-[3/2]"
                        } overflow-hidden rounded-2xl bg-white/5 cursor-pointer transition-all duration-300 md:duration-500 hover:scale-[1.02] hover:shadow-2xl hover:shadow-black/30`}
                        style={{ contain: "layout style paint" }}
                      >
                        <img
                          src={item.thumbUrl}
                          alt={item.title}
                          loading={index < 12 ? "eager" : "lazy"}
                          decoding="async"
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />

                        {/* Gradient overlay matching main WallpaperCard */}
                        <div
                          className={`absolute inset-0 transition-opacity duration-300 pointer-events-none ${
                            tab === "mine"
                              ? "opacity-90"
                              : "opacity-0 group-hover:opacity-100"
                          }`}
                          style={{
                            background:
                              "linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.7) 30%, rgba(0,0,0,0.4) 60%, rgba(0,0,0,0.2) 100%)",
                          }}
                        />

                        {/* Top badges matching main WallpaperCard */}
                        <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10 pointer-events-none">
                          {tab === "mine" && statusMeta ? (
                            <div className="bg-black/65 backdrop-blur-md border border-white/10 px-2.5 py-1 rounded-full text-[11px] font-medium shadow-sm">
                              <span className={statusMeta.tone}>{statusMeta.label}</span>
                            </div>
                          ) : (
                            <div className="bg-black/60 backdrop-blur-md text-white/90 border border-white/10 px-2.5 py-1 rounded-full text-xs font-mono font-medium shadow-sm transition-all duration-300 group-hover:shadow-lg">
                              {item.width}×{item.height}
                            </div>
                          )}
                        </div>

                        <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10 pointer-events-none">
                          <div className="bg-white/10 text-white px-2.5 py-1 rounded-full text-xs font-medium backdrop-blur-sm transition-all duration-300 group-hover:bg-white/20">
                            {item.orientation}
                          </div>
                        </div>

                        {/* Bottom overlay matching main WallpaperCard */}
                        <div
                          className={`absolute inset-0 flex flex-col justify-end p-5 transition-all duration-300 pointer-events-none ${
                            tab === "mine"
                              ? "opacity-100"
                              : "opacity-0 group-hover:opacity-100"
                          }`}
                        >
                          <div className="mb-3 min-w-0">
                            <h3 className="text-[15px] font-medium text-white/90 truncate transition-all duration-300 transform translate-y-1 group-hover:translate-y-0">
                              {item.title}
                            </h3>
                            <p className="text-[11px] text-white/65 truncate">
                              {item.author.name}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 pointer-events-auto">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                void handleDownload(item)
                              }}
                              aria-label="Download wallpaper"
                              className="p-2 rounded-full bg-black/60 text-white hover:bg-black/70 backdrop-blur-sm transition-all duration-300 hover:scale-105 transform translate-y-2 group-hover:translate-y-0 z-10"
                            >
                              <Download className="w-4 h-4" />
                            </button>

                            {item.status === "approved" && (
                              <button
                                type="button"
                                onClick={(e) => handleToggleLike(item, e)}
                                aria-label={item.likedByMe ? "Unlike" : "Like"}
                                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full backdrop-blur-sm transition-all duration-300 hover:scale-105 transform translate-y-2 group-hover:translate-y-0 text-xs font-mono tabular-nums z-10 ${
                                  item.likedByMe
                                    ? "bg-black/60 text-rose-400"
                                    : "bg-black/60 text-white hover:bg-black/70"
                                }`}
                              >
                                <Heart
                                  className={`w-4 h-4 ${item.likedByMe ? "fill-rose-400" : ""}`}
                                />
                                <span>{item.likeCount}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelected(item)
                              }}
                              aria-label="Open preview"
                              className="p-2 rounded-full bg-black/60 text-white hover:bg-black/70 backdrop-blur-sm transition-all duration-300 hover:scale-105 transform translate-y-2 group-hover:translate-y-0 z-10"
                            >
                              <Expand className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Highlight border matching main WallpaperCard */}
                        <div className="absolute inset-0 rounded-2xl border-2 border-transparent transition-all duration-300 group-hover:border-white/20 pointer-events-none" />
                      </article>
                    </div>
                  )
                })}
              </MasonryOrGrid>
            )}
          </>
        )}
      </div>

      <CommunityWallpaperModal
        isOpen={Boolean(selected)}
        item={selected}
        isAdmin={isAdmin}
        hasPrevious={selectedIndex > 0}
        hasNext={selectedIndex >= 0 && selectedIndex < activeModalItems.length - 1}
        onPrevious={() => {
          if (selectedIndex > 0) setSelected(activeModalItems[selectedIndex - 1])
        }}
        onNext={() => {
          if (selectedIndex >= 0 && selectedIndex < activeModalItems.length - 1) {
            setSelected(activeModalItems[selectedIndex + 1])
          }
        }}
        onClose={() => {
          setSelected(null)
          setModalList(null)
        }}
        onToggleLike={handleToggleLike}
        onDownload={handleDownload}
        onReport={handleSubmitReport}
        onDelete={handleDelete}
      />

      {/* Persistent floating search trigger capsule (matches main SearchBar.tsx) */}
      {isSignedIn && tab === "gallery" && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 w-full max-w-[90%] md:max-w-[88%] xl:max-w-[85%] px-4 md:px-6 lg:px-8 pointer-events-none z-40 flex justify-center">
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            onMouseEnter={() => { void preloadCommunitySearch() }}
            onFocus={() => { void preloadCommunitySearch() }}
            className="pointer-events-auto group relative bg-[#0A0A0A] rounded-full flex items-center justify-center shadow-xl border border-white/10 hover:border-white/25 hover:bg-[#141414] transition-all duration-200 active:scale-95 w-10 h-10 md:w-auto md:h-10 md:px-4"
            aria-label="Search community wallpapers"
          >
            <div className="flex items-center gap-2.5 relative z-10">
              <Search className="w-4 h-4 text-[#8E8E8E] group-hover:text-[#EDEDED] transition-colors" />
              <span className="text-[#8E8E8E] group-hover:text-[#EDEDED] text-xs hidden md:inline font-normal transition-colors">
                Search community
              </span>
              <kbd className="hidden md:flex items-center gap-0.5 bg-white/[0.04] border border-white/[0.08] px-1.5 py-0.5 rounded text-[10px] text-[#8E8E8E] ml-1 font-mono">
                <span>{isMac ? "⌘" : "Ctrl"}</span>
                <span>K</span>
              </kbd>
            </div>
          </button>
        </div>
      )}

      {isSearchOpen && (
        <CommunityInteractiveSearch
          isOpen={isSearchOpen}
          initialItems={items}
          onClose={() => setIsSearchOpen(false)}
          onSelect={(item, list) => {
            setIsSearchOpen(false)
            setModalList(list)
            setSelected(item)
          }}
          onToggleLike={handleToggleLike}
          onDownload={handleDownload}
        />
      )}

      <Footer />
      <BackToTop />
    </main>
  )
}
