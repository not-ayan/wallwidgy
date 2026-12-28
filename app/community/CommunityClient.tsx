"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { SignInButton, useAuth } from "@clerk/nextjs"
import {
  BookOpen,
  Check,
  ChevronDown,
  Download,
  Expand,
  Heart,
  Lock,
  Monitor,
  Search,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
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

const SORT_OPTIONS: { value: CommunitySort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "popular", label: "Most liked" },
  { value: "downloads", label: "Most downloaded" },
]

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
  const [sortMenuOpen, setSortMenuOpen] = useState(false)
  const sortMenuRef = useRef<HTMLDivElement>(null)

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
  const [communityConfig, setCommunityConfig] = useState<{
    notice: string
    rules: string[]
    updatedAt: number
  } | null>(null)
  const [rulesModalOpen, setRulesModalOpen] = useState(false)
  const [dismissedNotice, setDismissedNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetch("/api/community/config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !Array.isArray(data.rules)) return
        setCommunityConfig({
          notice: typeof data.notice === "string" ? data.notice : "",
          rules: data.rules,
          updatedAt: Number(data.updatedAt || 0),
        })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setIsMac(navigator?.platform?.includes("Mac") || false)
  }, [])

  useEffect(() => {
    if (!sortMenuOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSortMenuOpen(false)
    }
    document.addEventListener("mousedown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [sortMenuOpen])

  useEffect(() => {
    if (!isSignedIn || tab !== "gallery" || selected) return
    const handleKeydown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setIsSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener("keydown", handleKeydown)
    return () => window.removeEventListener("keydown", handleKeydown)
  }, [isSignedIn, tab, selected])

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
      setModalList((prev) => (prev ? prev.map(patch) : null))
      setSelected((prev) => (prev ? patch(prev) : null))
    } catch {
      showSakugaToast("Could not update like")
    }
  }

  const handleDownload = async (item: CommunitySubmissionDTO) => {
    try {
      if (item.status === "approved") {
        fetch(`/api/community/${encodeURIComponent(item.id)}/download`, { method: "POST" }).catch(
          () => {}
        )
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
        setModalList((prev) => (prev ? prev.map(bump) : null))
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
    setModalList((prev) => (prev ? prev.filter((r) => r.id !== item.id) : null))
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
      setModalList((prev) => (prev ? prev.filter((r) => r.id !== item.id) : null))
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
  const currentSortLabel = SORT_OPTIONS.find((o) => o.value === sort)?.label ?? "Newest"

  return (
    <main className="min-h-screen bg-[#0A0A0A] text-[#EDEDED] flex flex-col">
      <Header showBackButton={true} backUrl="/" />

      <div className="flex-1 pt-24 pb-28 px-4 sm:px-6 lg:px-8 max-w-[90%] md:max-w-[88%] xl:max-w-[85%] w-full mx-auto">
        {!isLoaded ? (
          <div className="py-24 flex items-center justify-center">
            <div className="w-5 h-5 border border-white/20 border-t-[#EDEDED] rounded-full animate-spin" />
          </div>
        ) : !isSignedIn ? (
          <section className="max-w-md mx-auto my-20 rounded-2xl bg-[#111112] border border-white/[0.08] p-8">
            <div className="w-10 h-10 rounded-xl bg-[#18181A] border border-white/[0.08] flex items-center justify-center mb-6">
              <Lock className="w-4 h-4 stroke-[1.5] text-[#8E8E8E]" />
            </div>
            <h1 className="font-aspekta text-2xl font-normal tracking-tight text-[#EDEDED]">
              Members archive
            </h1>
            <p className="text-sm text-[#8E8E8E] mt-2 leading-relaxed">
              Sign in with your WallWidgy account to browse reviewed uploads and submit your own.
            </p>
            <div className="mt-6 flex items-center gap-2">
              <SignInButton mode="modal">
                <button
                  type="button"
                  className="h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors"
                >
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
            {/* Compact Editorial Header */}
            <header className="pb-6 border-b border-white/[0.06]">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="font-aspekta text-3xl sm:text-4xl font-normal tracking-tight text-[#EDEDED] leading-none">
                    Community
                  </h1>
                  <p className="mt-2 text-xs text-[#8E8E8E]">
                    {tab === "mine" ? "Your submissions and review status" : "Reviewed member uploads"}
                    {!loading && (
                      <span className="font-mono tabular-nums text-[#66666A]">
                        {" · "}
                        {tab === "mine" ? mineItems.length : total}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {communityConfig && communityConfig.rules.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRulesModalOpen(true)}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Rules</span>
                    </button>
                  )}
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
                        ? "bg-white/[0.10] border-white/[0.16] text-[#EDEDED]"
                        : "bg-white/[0.04] border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.08]"
                    }`}
                  >
                    {tab === "mine" ? "All uploads" : "My uploads"}
                  </button>
                  <Link
                    href="/community/submit"
                    className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors"
                  >
                    <Upload className="w-4 h-4 stroke-[1.5]" />
                    <span>Submit</span>
                  </Link>
                </div>
              </div>
            </header>

            {communityConfig?.notice && dismissedNotice !== communityConfig.notice && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] border border-white/[0.08] px-4 py-2.5 text-xs text-[#EDEDED]">
                <span className="leading-relaxed">{communityConfig.notice}</span>
                <button
                  type="button"
                  onClick={() => setDismissedNotice(communityConfig.notice)}
                  aria-label="Dismiss notice"
                  className="p-1 rounded-full text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.08] shrink-0 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {rulesModalOpen && communityConfig && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
                onClick={() => setRulesModalOpen(false)}
              >
                <div
                  className="w-full max-w-md rounded-2xl bg-[#121212] border border-white/[0.10] p-6 space-y-4 shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-medium text-[#EDEDED]">Community rules</h2>
                    <button
                      type="button"
                      onClick={() => setRulesModalOpen(false)}
                      aria-label="Close rules"
                      className="p-1.5 rounded-full text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.08]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <ol className="space-y-2.5 list-decimal list-inside text-sm text-[#A6A6A6] leading-relaxed">
                    {communityConfig.rules.map((rule, idx) => (
                      <li key={idx}>{rule}</li>
                    ))}
                  </ol>
                  {communityConfig.updatedAt > 0 && (
                    <p className="text-[11px] font-mono text-[#66666A] pt-2 border-t border-white/[0.06]">
                      Updated {new Date(communityConfig.updatedAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Tight Filter Toolbar */}
            {tab === "gallery" && (
              <div className="py-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/[0.04] border border-white/[0.08] self-start">
                    {(["All", "Mobile", "Desktop"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setOrientation(opt)}
                        className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-medium transition-colors ${
                          orientation === opt
                            ? "bg-[#EDEDED] text-[#0A0A0A]"
                            : "text-[#8E8E8E] hover:text-[#EDEDED]"
                        }`}
                      >
                        {opt === "Mobile" && <Smartphone className="w-3.5 h-3.5 stroke-[1.5]" />}
                        {opt === "Desktop" && <Monitor className="w-3.5 h-3.5 stroke-[1.5]" />}
                        <span>{opt}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Custom Darkroom Sort Menu */}
                    <div ref={sortMenuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setSortMenuOpen((prev) => !prev)}
                        aria-haspopup="menu"
                        aria-expanded={sortMenuOpen}
                        className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-[#EDEDED] transition-colors"
                      >
                        <span>{currentSortLabel}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 stroke-[1.5] text-[#8E8E8E] transition-transform duration-150 ${
                            sortMenuOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {sortMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 mt-2 w-44 rounded-xl bg-[#141416] border border-white/[0.08] py-1 z-30 shadow-[0_12px_32px_rgba(0,0,0,0.6)]"
                        >
                          {SORT_OPTIONS.map((opt) => {
                            const active = sort === opt.value
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setSort(opt.value)
                                  setSortMenuOpen(false)
                                }}
                                className={`w-full px-3 h-8 flex items-center justify-between text-xs transition-colors ${
                                  active
                                    ? "text-[#EDEDED] bg-white/[0.06]"
                                    : "text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.04]"
                                }`}
                              >
                                <span>{opt.label}</span>
                                {active && <Check className="w-3.5 h-3.5 stroke-[1.5] text-[#EDEDED]" />}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    <LayoutModePill layoutMode={layoutMode} onChange={handleLayoutChange} />
                  </div>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {categoryOptions.map((cat) => {
                    const active = category === cat
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`h-8 px-3 rounded-full text-xs font-medium shrink-0 transition-colors border ${
                          active
                            ? "bg-[#EDEDED] text-[#0A0A0A] border-transparent"
                            : "bg-white/[0.04] text-[#8E8E8E] border-white/[0.08] hover:bg-white/[0.08] hover:text-[#EDEDED]"
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Gallery Body */}
            <div className={tab === "mine" ? "pt-6" : "pt-2"}>
              {error ? (
                <div className="my-12 rounded-2xl bg-[#111112] border border-white/[0.08] p-8 text-center">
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
                <div className="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div
                      key={i}
                      className={`rounded-2xl bg-[#141416] border border-white/[0.05] ${
                        orientation === "Mobile" ? "aspect-[9/16]" : "aspect-[3/2]"
                      }`}
                    />
                  ))}
                </div>
              ) : visibleItems.length === 0 ? (
                <div className="my-20 text-center max-w-sm mx-auto">
                  <p className="text-sm font-medium text-[#EDEDED]">
                    {tab === "mine" ? "No submissions yet" : "No wallpapers match these filters"}
                  </p>
                  <p className="text-xs text-[#8E8E8E] mt-2 leading-relaxed">
                    {tab === "mine"
                      ? "Upload a wallpaper to track its review status here."
                      : "Change the filters above or share the first wallpaper here."}
                  </p>
                  <Link
                    href="/community/submit"
                    className="inline-flex items-center gap-2 mt-6 h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium hover:bg-white transition-colors"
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
                          onClick={() => {
                            setModalList(null)
                            setSelected(item)
                          }}
                          className={`group relative ${
                            isPortraitAspect ? "aspect-[9/16]" : "aspect-[3/2]"
                          } overflow-hidden rounded-2xl bg-[#141416] cursor-pointer focus-within:ring-1 focus-within:ring-white/30`}
                          style={{ contain: "layout style paint" }}
                        >
                          <img
                            src={item.thumbUrl}
                            alt={item.title}
                            loading={index < 12 ? "eager" : "lazy"}
                            decoding="async"
                            className="absolute inset-0 w-full h-full object-cover"
                          />

                          {/* Quiet darkroom scrim on hover (or always on My uploads) */}
                          <div
                            className={`absolute inset-0 transition-opacity duration-200 pointer-events-none ${
                              tab === "mine"
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100"
                            }`}
                            style={{
                              background:
                                "linear-gradient(to top, rgba(10,10,10,0.88) 0%, rgba(10,10,10,0.36) 42%, rgba(10,10,10,0) 75%)",
                            }}
                          />

                          {/* Status pill only on My uploads; subtle resolution on hover in gallery */}
                          <div className="absolute top-3 left-3 flex items-center gap-2 z-10 pointer-events-none">
                            {tab === "mine" && statusMeta ? (
                              <span className="h-6 px-2 rounded-full bg-[#0A0A0A]/80 border border-white/[0.1] text-[11px] font-medium inline-flex items-center">
                                <span className={statusMeta.tone}>{statusMeta.label}</span>
                              </span>
                            ) : (
                              <span className="h-6 px-2 rounded-full bg-[#0A0A0A]/75 border border-white/[0.1] text-[11px] font-mono tabular-nums text-[#EDEDED] inline-flex items-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                                {item.width}×{item.height}
                              </span>
                            )}
                          </div>

                          {/* Orientation pill on hover */}
                          <div className="absolute top-3 right-3 z-10 pointer-events-none">
                            <span className="h-6 px-2 rounded-full bg-[#0A0A0A]/75 border border-white/[0.1] text-[11px] text-[#EDEDED] inline-flex items-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                              {item.orientation}
                            </span>
                          </div>

                          {/* Bottom metadata & actions */}
                          <div
                            className={`absolute inset-x-0 bottom-0 p-4 flex flex-col gap-3 transition-opacity duration-200 pointer-events-none ${
                              tab === "mine"
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100"
                            }`}
                          >
                            <div className="min-w-0">
                              <h3 className="text-sm font-medium text-[#EDEDED] truncate">
                                {item.title}
                              </h3>
                              <p className="text-xs text-[#EDEDED]/65 truncate mt-0.5">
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
                                className="w-8 h-8 rounded-full bg-[#0A0A0A]/75 border border-white/[0.1] text-[#EDEDED] hover:bg-[#0A0A0A] inline-flex items-center justify-center transition-colors"
                              >
                                <Download className="w-4 h-4 stroke-[1.5]" />
                              </button>

                              {item.status === "approved" && (
                                <button
                                  type="button"
                                  onClick={(e) => handleToggleLike(item, e)}
                                  aria-label={item.likedByMe ? "Unlike" : "Like"}
                                  className={`h-8 px-2.5 rounded-full bg-[#0A0A0A]/75 border border-white/[0.1] hover:bg-[#0A0A0A] inline-flex items-center gap-1.5 text-xs font-mono tabular-nums transition-colors ${
                                    item.likedByMe ? "text-[#DF8484]" : "text-[#EDEDED]"
                                  }`}
                                >
                                  <Heart
                                    className={`w-3.5 h-3.5 stroke-[1.5] ${
                                      item.likedByMe ? "fill-[#DF8484]" : ""
                                    }`}
                                  />
                                  <span>{item.likeCount}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setModalList(null)
                                  setSelected(item)
                                }}
                                aria-label="Open preview"
                                className="w-8 h-8 rounded-full bg-[#0A0A0A]/75 border border-white/[0.1] text-[#EDEDED] hover:bg-[#0A0A0A] inline-flex items-center justify-center transition-colors"
                              >
                                <Expand className="w-4 h-4 stroke-[1.5]" />
                              </button>
                            </div>
                          </div>

                          {/* Quiet hairline highlight on hover */}
                          <div className="absolute inset-0 rounded-2xl border border-transparent group-hover:border-white/[0.14] transition-colors duration-200 pointer-events-none" />
                        </article>
                      </div>
                    )
                  })}
                </MasonryOrGrid>
              )}
            </div>
          </>
        )}
      </div>

      <CommunityWallpaperModal
        isOpen={Boolean(selected)}
        item={selected}
        currentIndex={selectedIndex}
        totalCount={activeModalItems.length}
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
      {isSignedIn && tab === "gallery" && !selected && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 w-full max-w-[90%] md:max-w-[88%] xl:max-w-[85%] px-4 md:px-6 lg:px-8 pointer-events-none z-40 flex justify-center">
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            onMouseEnter={() => {
              void preloadCommunitySearch()
            }}
            onFocus={() => {
              void preloadCommunitySearch()
            }}
            className="pointer-events-auto group relative bg-[#0A0A0A] rounded-full flex items-center justify-center border border-white/[0.12] hover:border-white/[0.24] hover:bg-[#141416] transition-colors duration-150 w-10 h-10 md:w-auto md:h-10 md:px-4 shadow-[0_8px_28px_rgba(0,0,0,0.65)]"
            aria-label="Search community"
          >
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 stroke-[1.5] text-[#8E8E8E] group-hover:text-[#EDEDED] transition-colors" />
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
