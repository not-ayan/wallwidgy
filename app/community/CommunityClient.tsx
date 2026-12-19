"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { SignInButton, useAuth } from "@clerk/nextjs"
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Flag,
  Heart,
  Layers,
  Lock,
  Monitor,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  X,
} from "lucide-react"
import Header from "@/app/components/Header"
import Footer from "@/app/components/Footer"
import BackToTop from "@/app/components/BackToTop"
import {
  COMMUNITY_CATEGORIES,
  COMMUNITY_REPORT_REASONS,
  formatBytes,
  formatRelativeDate,
  type CommunityReportReason,
  type CommunitySort,
  type CommunitySubmissionDTO,
} from "@/lib/community-client"
import { showSakugaToast } from "@/lib/toast"

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  pending: {
    label: "Pending",
    cls: "text-[#f2c97d] border-[#f2c97d]/25 bg-[#f2c97d]/[0.08]",
  },
  approved: {
    label: "Approved",
    cls: "text-[#6fd3a1] border-[#6fd3a1]/25 bg-[#6fd3a1]/[0.08]",
  },
  rejected: {
    label: "Rejected",
    cls: "text-[#f08b8b] border-[#f08b8b]/25 bg-[#f08b8b]/[0.08]",
  },
}

type ViewTab = "gallery" | "mine"
type OrientationFilter = "All" | "Mobile" | "Desktop"

export default function CommunityClient() {
  const { isLoaded, isSignedIn } = useAuth()
  const [tab, setTab] = useState<ViewTab>("gallery")
  const [orientation, setOrientation] = useState<OrientationFilter>("All")
  const [category, setCategory] = useState<string>("All")
  const [sort, setSort] = useState<CommunitySort>("newest")
  const [searchInput, setSearchInput] = useState("")
  const [query, setQuery] = useState("")

  const [items, setItems] = useState<CommunitySubmissionDTO[]>([])
  const [mineItems, setMineItems] = useState<CommunitySubmissionDTO[]>([])
  const [total, setTotal] = useState(0)
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [selected, setSelected] = useState<CommunitySubmissionDTO | null>(null)
  const [copiedHex, setCopiedHex] = useState<string | null>(null)
  const [reportingId, setReportingId] = useState<string | null>(null)
  const [reportReason, setReportReason] = useState<CommunityReportReason>("copyright")
  const [reportDetails, setReportDetails] = useState("")
  const [busyAction, setBusyAction] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(searchInput.trim()), 260)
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
        throw new Error(body.message || "Failed to load community wallpapers")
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
      setError(err instanceof Error ? err.message : "Could not load community wallpapers")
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
        throw new Error(body.message || "Failed to load your submissions")
      }
      const data = (await res.json()) as {
        items: CommunitySubmissionDTO[]
        isAdmin?: boolean
      }
      setMineItems(Array.isArray(data.items) ? data.items : [])
      setIsAdmin(Boolean(data.isAdmin))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your submissions")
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
        setReportingId(null)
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
      const safeTitle = item.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "wallpaper"
      const ext = item.mimeType === "image/png" ? "png" : item.mimeType === "image/webp" ? "webp" : "jpg"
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
    if (!window.confirm(`Delete "${item.title}"? This removes the image permanently.`)) return
    setBusyAction(true)
    try {
      const res = await fetch(`/api/community/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Delete failed")
      }
      setItems((prev) => prev.filter((r) => r.id !== item.id))
      setMineItems((prev) => prev.filter((r) => r.id !== item.id))
      setSelected(null)
      showSakugaToast("Submission deleted")
    } catch (err) {
      showSakugaToast(err instanceof Error ? err.message : "Could not delete submission")
    } finally {
      setBusyAction(false)
    }
  }

  const handleSubmitReport = async (item: CommunitySubmissionDTO) => {
    setBusyAction(true)
    try {
      const res = await fetch(`/api/community/${encodeURIComponent(item.id)}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: reportReason,
          details: reportDetails.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || "Could not submit report")
      setReportingId(null)
      setReportDetails("")
      if (data.autoHidden) {
        setItems((prev) => prev.filter((r) => r.id !== item.id))
        setSelected(null)
        showSakugaToast("Reported and queued for review")
      } else {
        showSakugaToast("Report sent to moderator")
      }
    } catch (err) {
      showSakugaToast(err instanceof Error ? err.message : "Could not submit report")
    } finally {
      setBusyAction(false)
    }
  }

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex)
      setCopiedHex(hex)
      showSakugaToast(`Copied ${hex}`)
      window.setTimeout(() => setCopiedHex((prev) => (prev === hex ? null : prev)), 1500)
    } catch {
      showSakugaToast("Could not copy color")
    }
  }

  const visibleItems = tab === "gallery" ? items : mineItems

  const categoryOptions = useMemo(() => ["All", ...COMMUNITY_CATEGORIES], [])

  return (
    <main className="min-h-screen bg-[#0A0A0A] text-white flex flex-col">
      <Header showBackButton={true} backUrl="/" />

      <div className="flex-1 pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-[90%] md:max-w-[88%] xl:max-w-[85%] w-full mx-auto">
        {!isLoaded ? (
          <div className="py-24 flex items-center justify-center">
            <div className="w-5 h-5 border-2 border-white/15 border-t-white rounded-full animate-spin" />
          </div>
        ) : !isSignedIn ? (
          <section className="max-w-lg mx-auto my-12 rounded-[24px] bg-[#141415] border border-white/[0.08] p-8 sm:p-10 text-center">
            <div className="w-11 h-11 rounded-2xl bg-[#1f1f22] border border-white/[0.08] flex items-center justify-center mx-auto mb-5">
              <Lock className="w-5 h-5 stroke-[1.5] text-[#EDEDED]" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#EDEDED]">
              Members-only gallery
            </h1>
            <p className="text-sm text-[#85858b] mt-2.5 leading-relaxed">
              Sign in with your WallWidgy account to browse community wallpapers, upload your own
              shots, like favorites, and keep the feed curated.
            </p>
            <div className="mt-7 flex items-center justify-center gap-3">
              <SignInButton mode="modal">
                <button className="px-5 py-2.5 rounded-full bg-white text-black hover:bg-white/90 text-sm font-medium transition-colors">
                  Sign in to enter
                </button>
              </SignInButton>
              <Link
                href="/"
                className="px-5 py-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-sm font-medium text-[#EDEDED] transition-colors"
              >
                Back to gallery
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Top Editorial Heading & Actions */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-white/[0.06]">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-mono text-[#85858b] mb-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#6fd3a1]" />
                  <span>WallWidgy Community</span>
                  {tab === "gallery" && !loading && (
                    <span className="tabular-nums text-white/35">· {total} approved</span>
                  )}
                </div>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#EDEDED]">
                  Member uploads
                </h1>
                <p className="text-sm text-[#85858b] mt-1">
                  Reviewed wallpapers submitted by curators across web and Android.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {isAdmin && (
                  <Link
                    href="/admin/community"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#141415] hover:bg-[#1d1d1f] border border-white/[0.1] text-xs font-medium text-[#EDEDED] transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 stroke-[1.6]" />
                    <span>Moderation</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setTab(tab === "gallery" ? "mine" : "gallery")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-medium transition-colors ${
                    tab === "mine"
                      ? "bg-white/[0.12] border-white/20 text-white"
                      : "bg-[#141415] hover:bg-[#1d1d1f] border-white/[0.08] text-[#A1A1A6] hover:text-white"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 stroke-[1.6]" />
                  <span>{tab === "mine" ? "View gallery" : "My submissions"}</span>
                </button>
                <Link
                  href="/community/submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-black hover:bg-white/90 text-xs font-medium transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 stroke-[1.75]" />
                  <span>Submit wallpaper</span>
                </Link>
              </div>
            </div>

            {/* Filter Bar (Gallery tab only) */}
            {tab === "gallery" && (
              <div className="py-5 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  {/* Search */}
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-white/35 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search title, series, tag, creator..."
                      className="w-full h-10 bg-[#141415] border border-white/[0.08] rounded-full pl-10 pr-14 text-sm text-[#EDEDED] placeholder-[#68686f] focus:outline-none focus:border-white/25 transition-colors"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => setSearchInput("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-medium text-[#85858b] hover:text-white"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Orientation segmented pill & Sort */}
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="inline-flex items-center p-1 rounded-full bg-[#141415] border border-white/[0.08]">
                      {(["All", "Mobile", "Desktop"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setOrientation(opt)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                            orientation === opt
                              ? "bg-white text-black"
                              : "text-[#85858b] hover:text-white"
                          }`}
                        >
                          {opt === "Mobile" && <Smartphone className="w-3 h-3" />}
                          {opt === "Desktop" && <Monitor className="w-3 h-3" />}
                          <span>{opt}</span>
                        </button>
                      ))}
                    </div>

                    <select
                      aria-label="Sort community wallpapers"
                      value={sort}
                      onChange={(e) => setSort(e.target.value as CommunitySort)}
                      className="h-9 px-3.5 rounded-full bg-[#141415] border border-white/[0.08] text-xs font-medium text-[#EDEDED] focus:outline-none focus:border-white/25 cursor-pointer"
                    >
                      <option value="newest">Newest</option>
                      <option value="popular">Most liked</option>
                      <option value="downloads">Most downloaded</option>
                    </select>
                  </div>
                </div>

                {/* Category pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {categoryOptions.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors border ${
                        category === cat
                          ? "bg-white text-black border-white"
                          : "bg-[#141415] text-[#A1A1A6] border-white/[0.06] hover:text-white hover:border-white/[0.14]"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Content Grid */}
            {error ? (
              <div className="my-12 rounded-[20px] bg-[#141415] border border-white/[0.08] p-8 text-center">
                <p className="text-sm text-[#EDEDED]">{error}</p>
                <button
                  type="button"
                  onClick={() => (tab === "gallery" ? loadGallery() : loadMine())}
                  className="mt-4 px-4 py-2 rounded-full bg-white text-black text-xs font-medium hover:bg-white/90"
                >
                  Retry
                </button>
              </div>
            ) : loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 mt-4">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div
                    key={i}
                    className={`rounded-2xl bg-[#141415] border border-white/[0.05] animate-pulse ${
                      i % 3 === 0 ? "aspect-[9/16]" : "aspect-[3/4]"
                    }`}
                  />
                ))}
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="my-12 rounded-[20px] bg-[#141415] border border-white/[0.08] p-10 text-center">
                <p className="text-base font-medium text-[#EDEDED]">
                  {tab === "mine"
                    ? "You have not submitted any wallpapers yet"
                    : "No community wallpapers match these filters"}
                </p>
                <p className="text-xs text-[#85858b] mt-1.5">
                  {tab === "mine"
                    ? "Upload a clean high-resolution wallpaper to appear in the gallery after review."
                    : "Try switching categories or be the first to contribute one."}
                </p>
                <Link
                  href="/community/submit"
                  className="inline-flex items-center gap-1.5 mt-5 px-4 py-2 rounded-full bg-white text-black text-xs font-medium hover:bg-white/90"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Submit wallpaper</span>
                </Link>
              </div>
            ) : (
              <div className="columns-2 sm:columns-3 lg:columns-4 xl:columns-5 gap-3 sm:gap-4 mt-4 space-y-3 sm:space-y-4">
                {visibleItems.map((item) => {
                  const statusMeta = STATUS_BADGE[item.status]
                  return (
                    <article
                      key={item.id}
                      onClick={() => {
                        setSelected(item)
                        setReportingId(null)
                      }}
                      className="group relative break-inside-avoid rounded-2xl overflow-hidden bg-[#141415] border border-white/[0.06] hover:border-white/[0.18] cursor-pointer transition-colors"
                    >
                      <img
                        src={item.thumbUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-auto block object-cover"
                      />

                      {/* Status pill on My Submissions */}
                      {tab === "mine" && statusMeta && (
                        <span
                          className={`absolute top-2.5 left-2.5 text-[10px] font-medium px-2 py-0.5 rounded-full border backdrop-blur-md ${statusMeta.cls}`}
                        >
                          {statusMeta.label}
                        </span>
                      )}

                      {/* Resolution micro-tag */}
                      <span className="absolute top-2.5 right-2.5 text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-full bg-black/55 border border-white/10 text-white/85 backdrop-blur-md">
                        {item.resolution}
                      </span>

                      {/* Subtle bottom gradient caption */}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 pt-10 flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">{item.title}</p>
                          <p className="text-[11px] text-white/65 truncate">
                            {item.author.name}
                          </p>
                        </div>

                        {item.status === "approved" && (
                          <button
                            type="button"
                            onClick={(e) => handleToggleLike(item, e)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-mono tabular-nums border backdrop-blur-md shrink-0 transition-colors ${
                              item.likedByMe
                                ? "bg-white text-black border-white"
                                : "bg-black/50 text-white/90 border-white/15 hover:bg-black/70"
                            }`}
                            aria-label={item.likedByMe ? "Unlike" : "Like"}
                          >
                            <Heart
                              className={`w-3 h-3 ${item.likedByMe ? "fill-black" : ""}`}
                            />
                            <span>{item.likeCount}</span>
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          onClick={() => {
            setSelected(null)
            setReportingId(null)
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl max-h-[92vh] rounded-[24px] bg-[#111112] border border-white/[0.1] overflow-hidden flex flex-col lg:flex-row shadow-2xl shadow-black/80"
          >
            <button
              type="button"
              onClick={() => {
                setSelected(null)
                setReportingId(null)
              }}
              aria-label="Close preview"
              className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/60 border border-white/15 text-white/80 hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Preview */}
            <div className="flex-1 min-h-[260px] max-h-[55vh] lg:max-h-[92vh] bg-[#0A0A0A] flex items-center justify-center p-4">
              <img
                src={selected.fullUrl}
                alt={selected.title}
                className="max-w-full max-h-[50vh] lg:max-h-[84vh] rounded-xl object-contain"
              />
            </div>

            {/* Metadata Sidebar */}
            <div className="w-full lg:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] p-5 sm:p-6 overflow-y-auto flex flex-col gap-5">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] text-[#EDEDED]">
                    {selected.category}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[#85858b]">
                    {selected.orientation} · {selected.width}×{selected.height}
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-[#EDEDED] leading-snug">
                  {selected.title}
                </h2>
                {selected.description && (
                  <p className="text-xs text-[#A1A1A6] mt-2 leading-relaxed">
                    {selected.description}
                  </p>
                )}
              </div>

              {/* Creator */}
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#18181a] border border-white/[0.06]">
                {selected.author.avatarUrl ? (
                  <img
                    src={selected.author.avatarUrl}
                    alt={selected.author.name}
                    className="w-9 h-9 rounded-full object-cover bg-[#232325]"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[#232325] text-[#A1A1A6] flex items-center justify-center text-xs font-medium">
                    {selected.author.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#EDEDED] truncate">
                    {selected.author.name}
                  </p>
                  <p className="text-[11px] text-[#85858b] truncate tabular-nums">
                    {selected.author.handle ? `@${selected.author.handle} · ` : ""}
                    {formatRelativeDate(selected.createdAt)}
                  </p>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#85858b]">
                  {formatBytes(selected.fileSize)}
                </span>
              </div>

              {/* Rejection notice */}
              {selected.status === "rejected" && selected.rejectReason && (
                <div className="p-3 rounded-xl bg-[#f08b8b]/[0.08] border border-[#f08b8b]/20 text-xs text-[#f08b8b]">
                  Rejected: {selected.rejectReason}
                </div>
              )}

              {/* Color Swatches */}
              {selected.primaryColors.length > 0 && (
                <div>
                  <p className="text-[11px] font-medium text-[#85858b] mb-2">
                    Palette {selected.colorPalette ? `· ${selected.colorPalette}` : ""}
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    {selected.primaryColors.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => handleCopyHex(hex)}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-[#18181a] border border-white/[0.08] hover:border-white/20 text-[11px] font-mono text-[#EDEDED] transition-colors"
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/15"
                          style={{ backgroundColor: hex }}
                        />
                        <span>{hex}</span>
                        {copiedHex === hex ? (
                          <Check className="w-3 h-3 text-[#6fd3a1]" />
                        ) : (
                          <Copy className="w-2.5 h-2.5 text-[#85858b]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Details & Tags */}
              {(selected.series ||
                selected.characterNames.length > 0 ||
                selected.artStyle ||
                selected.mood ||
                selected.tags.length > 0) && (
                <div className="space-y-2.5 text-xs">
                  {selected.series && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#85858b]">Series</span>
                      <span className="text-[#EDEDED] text-right">{selected.series}</span>
                    </div>
                  )}
                  {selected.artStyle && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#85858b]">Style</span>
                      <span className="text-[#EDEDED] text-right">{selected.artStyle}</span>
                    </div>
                  )}
                  {selected.mood && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#85858b]">Mood</span>
                      <span className="text-[#EDEDED] text-right">{selected.mood}</span>
                    </div>
                  )}
                  {selected.characterNames.length > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#85858b] shrink-0">Characters</span>
                      <span className="text-[#EDEDED] text-right">
                        {selected.characterNames.join(", ")}
                      </span>
                    </div>
                  )}
                  {selected.tags.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      {selected.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.07] text-[#A1A1A6]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {selected.sourceUrl && (
                <a
                  href={selected.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#A1A1A6] hover:text-white transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Original source</span>
                </a>
              )}

              {/* Actions */}
              <div className="mt-auto space-y-2.5 pt-2 border-t border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownload(selected)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-full bg-white text-black hover:bg-white/90 text-xs font-medium transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download full</span>
                  </button>
                  {selected.status === "approved" && (
                    <button
                      type="button"
                      onClick={() => handleToggleLike(selected)}
                      className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-full border text-xs font-medium tabular-nums transition-colors ${
                        selected.likedByMe
                          ? "bg-white/[0.14] border-white/25 text-white"
                          : "bg-[#18181a] border-white/[0.08] text-[#A1A1A6] hover:text-white"
                      }`}
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${selected.likedByMe ? "fill-white text-white" : ""}`}
                      />
                      <span>{selected.likeCount}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  {selected.status === "approved" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setReportingId((prev) => (prev === selected.id ? null : selected.id))
                      }
                      className="inline-flex items-center gap-1.5 text-[#85858b] hover:text-[#EDEDED] transition-colors"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Report</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  {(selected.isOwner || isAdmin) && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleDelete(selected)}
                      className="inline-flex items-center gap-1.5 text-[#f08b8b]/90 hover:text-[#f08b8b] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                {reportingId === selected.id && (
                  <div className="p-3 rounded-xl bg-[#18181a] border border-white/[0.08] space-y-2.5">
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value as CommunityReportReason)}
                      className="w-full h-9 px-3 rounded-lg bg-[#111112] border border-white/[0.1] text-xs text-[#EDEDED] focus:outline-none"
                    >
                      {COMMUNITY_REPORT_REASONS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      maxLength={240}
                      placeholder="Optional details..."
                      className="w-full h-9 px-3 rounded-lg bg-[#111112] border border-white/[0.1] text-xs text-[#EDEDED] placeholder-[#68686f] focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReportingId(null)}
                        className="px-3 py-1.5 rounded-full text-xs text-[#85858b] hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleSubmitReport(selected)}
                        className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-medium hover:bg-white/90 disabled:opacity-50"
                      >
                        Submit report
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
      <BackToTop />
    </main>
  )
}
