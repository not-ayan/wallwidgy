"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import Masonry from "react-masonry-css"
import { SignInButton, useAuth } from "@clerk/nextjs"
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Flag,
  Heart,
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

const MASONRY_BREAKPOINTS = {
  default: 4,
  1400: 3,
  1100: 2,
  640: 2,
}

const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  pending: { label: "In review", tone: "text-[#D9B675]" },
  approved: { label: "Published", tone: "text-[#78C496]" },
  rejected: { label: "Returned", tone: "text-[#DF8484]" },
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
    if (!window.confirm(`Delete "${item.title}" permanently?`)) return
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
        showSakugaToast("Report sent")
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
            ) : (
              <Masonry
                breakpointCols={MASONRY_BREAKPOINTS}
                className="flex -ml-4 w-auto mt-2"
                columnClassName="pl-4 bg-clip-padding space-y-4"
              >
                {visibleItems.map((item) => {
                  const statusMeta = STATUS_LABEL[item.status]
                  return (
                    <article
                      key={item.id}
                      onClick={() => {
                        setSelected(item)
                        setReportingId(null)
                      }}
                      className="group relative rounded-xl overflow-hidden bg-[#121212] border border-white/[0.06] hover:border-white/[0.16] cursor-pointer transition-colors"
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

      {/* Inspector Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 sm:p-6"
          onClick={() => {
            setSelected(null)
            setReportingId(null)
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-5xl max-h-[90vh] rounded-2xl bg-[#121212] border border-white/[0.08] overflow-hidden flex flex-col lg:flex-row"
          >
            <button
              type="button"
              onClick={() => {
                setSelected(null)
                setReportingId(null)
              }}
              aria-label="Close preview"
              className="absolute top-4 right-4 z-10 w-8 h-8 rounded-lg bg-[#1A1A1A] border border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4 stroke-[1.5]" />
            </button>

            <div className="flex-1 min-h-[260px] max-h-[54vh] lg:max-h-[90vh] bg-[#0A0A0A] flex items-center justify-center p-6">
              <img
                src={selected.fullUrl}
                alt={selected.title}
                className="max-w-full max-h-[46vh] lg:max-h-[80vh] rounded-lg object-contain"
              />
            </div>

            <div className="w-full lg:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] p-6 overflow-y-auto flex flex-col gap-5">
              <div>
                <p className="text-xs font-mono tabular-nums text-[#8E8E8E]">
                  {selected.category} · {selected.orientation} · {selected.width}×{selected.height}
                </p>
                <h2 className="text-lg font-medium text-[#EDEDED] mt-1.5 leading-snug">
                  {selected.title}
                </h2>
                {selected.description && (
                  <p className="text-xs text-[#8E8E8E] mt-2 leading-relaxed">
                    {selected.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#181818] border border-white/[0.06]">
                {selected.author.avatarUrl ? (
                  <img
                    src={selected.author.avatarUrl}
                    alt={selected.author.name}
                    className="w-8 h-8 rounded-full object-cover bg-[#222224]"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#222224] text-[#8E8E8E] flex items-center justify-center text-xs font-medium">
                    {selected.author.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-[#EDEDED] truncate">
                    {selected.author.name}
                  </p>
                  <p className="text-[11px] text-[#8E8E8E] truncate tabular-nums">
                    {selected.author.handle ? `@${selected.author.handle} · ` : ""}
                    {formatRelativeDate(selected.createdAt)}
                  </p>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#5E5E64]">
                  {formatBytes(selected.fileSize)}
                </span>
              </div>

              {selected.status === "rejected" && selected.rejectReason && (
                <div className="p-3 rounded-xl bg-[#DF8484]/[0.08] border border-[#DF8484]/25 text-xs text-[#DF8484]">
                  Returned: {selected.rejectReason}
                </div>
              )}

              {selected.primaryColors.length > 0 && (
                <div>
                  <p className="text-xs text-[#8E8E8E] mb-2">
                    Palette{selected.colorPalette ? ` · ${selected.colorPalette}` : ""}
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    {selected.primaryColors.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => handleCopyHex(hex)}
                        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-[#181818] border border-white/[0.08] hover:border-white/[0.2] text-[11px] font-mono text-[#EDEDED] transition-colors"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-sm border border-white/15"
                          style={{ backgroundColor: hex }}
                        />
                        <span>{hex}</span>
                        {copiedHex === hex ? (
                          <Check className="w-3 h-3 text-[#78C496]" />
                        ) : (
                          <Copy className="w-3 h-3 text-[#5E5E64]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(selected.series ||
                selected.characterNames.length > 0 ||
                selected.artStyle ||
                selected.mood ||
                selected.tags.length > 0) && (
                <div className="space-y-2 text-xs border-t border-white/[0.06] pt-4">
                  {selected.series && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#8E8E8E]">Series</span>
                      <span className="text-[#EDEDED] text-right">{selected.series}</span>
                    </div>
                  )}
                  {selected.artStyle && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#8E8E8E]">Style</span>
                      <span className="text-[#EDEDED] text-right">{selected.artStyle}</span>
                    </div>
                  )}
                  {selected.mood && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#8E8E8E]">Mood</span>
                      <span className="text-[#EDEDED] text-right">{selected.mood}</span>
                    </div>
                  )}
                  {selected.characterNames.length > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#8E8E8E] shrink-0">Characters</span>
                      <span className="text-[#EDEDED] text-right">
                        {selected.characterNames.join(", ")}
                      </span>
                    </div>
                  )}
                  {selected.tags.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-2">
                      {selected.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-[#181818] border border-white/[0.06] text-[#8E8E8E]"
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
                  className="inline-flex items-center gap-1.5 text-xs text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                  <span>Original source</span>
                </a>
              )}

              <div className="mt-auto space-y-3 pt-4 border-t border-white/[0.06]">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownload(selected)}
                    className="flex-1 inline-flex items-center justify-center gap-2 h-9 rounded-lg bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors"
                  >
                    <Download className="w-4 h-4 stroke-[1.5]" />
                    <span>Download full</span>
                  </button>
                  {selected.status === "approved" && (
                    <button
                      type="button"
                      onClick={() => handleToggleLike(selected)}
                      className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border text-xs font-mono tabular-nums transition-colors ${
                        selected.likedByMe
                          ? "bg-[#222224] border-white/[0.2] text-[#EDEDED]"
                          : "bg-[#181818] border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED]"
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 stroke-[1.5] ${
                          selected.likedByMe ? "fill-[#EDEDED] text-[#EDEDED]" : ""
                        }`}
                      />
                      <span>{selected.likeCount}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs">
                  {selected.status === "approved" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setReportingId((prev) => (prev === selected.id ? null : selected.id))
                      }
                      className="inline-flex items-center gap-1.5 text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
                    >
                      <Flag className="w-3.5 h-3.5 stroke-[1.5]" />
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
                      className="inline-flex items-center gap-1.5 text-[#DF8484] hover:opacity-80 transition-opacity"
                    >
                      <Trash2 className="w-3.5 h-3.5 stroke-[1.5]" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                {reportingId === selected.id && (
                  <div className="p-3 rounded-xl bg-[#181818] border border-white/[0.08] space-y-2.5">
                    <select
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value as CommunityReportReason)}
                      className="w-full h-8 px-2.5 rounded-lg bg-[#121212] border border-white/[0.08] text-xs text-[#EDEDED] focus:outline-none"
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
                      placeholder="Optional note"
                      className="w-full h-8 px-2.5 rounded-lg bg-[#121212] border border-white/[0.08] text-xs text-[#EDEDED] placeholder-[#5E5E64] focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReportingId(null)}
                        className="h-8 px-3 rounded-lg text-xs text-[#8E8E8E] hover:text-[#EDEDED]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleSubmitReport(selected)}
                        className="h-8 px-3 rounded-lg bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium hover:bg-white disabled:opacity-50"
                      >
                        Send report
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
