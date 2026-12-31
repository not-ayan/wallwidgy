"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { useAuth } from "@clerk/nextjs"
import { Ban, BookOpen, Check, ChevronDown, ExternalLink, Eye, Flag, ShieldAlert, Trash2, X } from "lucide-react"

const CommunityWallpaperModal = dynamic(
  () => import("@/app/components/CommunityWallpaperModal"),
  { ssr: false }
)
import Header from "@/app/components/Header"
import Footer from "@/app/components/Footer"
import {
  COMMUNITY_ART_STYLES,
  COMMUNITY_CATEGORIES,
  COMMUNITY_MOODS,
  COMMUNITY_REJECT_REASONS,
  formatBytes,
  formatRelativeDate,
  type CommunityAdminCountsDTO,
  type CommunitySubmissionDTO,
} from "@/lib/community-client"
import { showSakugaToast } from "@/lib/toast"

type QueueTab = "pending" | "reported" | "approved" | "rejected" | "banned"

interface CommunityBanDTO {
  userId: string
  authorName: string | null
  authorHandle: string | null
  reason: string | null
  bannedBy: string | null
  createdAt: number
}

interface DraftEdit {
  title: string
  category: string
  series: string
  tagsText: string
  characterText: string
  artStyle: string
  mood: string
  description: string
  rejectReason: string
}

function toDraft(item: CommunitySubmissionDTO): DraftEdit {
  return {
    title: item.title,
    category: item.category,
    series: item.series || "",
    tagsText: item.tags.join(", "),
    characterText: item.characterNames.join(", "),
    artStyle: item.artStyle || "",
    mood: item.mood || "",
    description: item.description || "",
    rejectReason: item.rejectReason || "",
  }
}

export default function AdminCommunityClient() {
  const { isLoaded, isSignedIn } = useAuth()
  const [tab, setTab] = useState<QueueTab>("pending")
  const [items, setItems] = useState<CommunitySubmissionDTO[]>([])
  const [bans, setBans] = useState<CommunityBanDTO[]>([])
  const [counts, setCounts] = useState<CommunityAdminCountsDTO>({
    pending: 0,
    reported: 0,
    approved: 0,
    rejected: 0,
  })
  const [drafts, setDrafts] = useState<Record<string, DraftEdit>>({})
  const [loading, setLoading] = useState(false)
  const [forbidden, setForbidden] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [noticeDraft, setNoticeDraft] = useState("")
  const [rulesTextDraft, setRulesTextDraft] = useState("")
  const [savingConfig, setSavingConfig] = useState(false)

  const loadConfig = useCallback(async () => {
    if (!isSignedIn) return
    try {
      const res = await fetch("/api/admin/community/config", { cache: "no-store" })
      if (!res.ok) return
      const data = (await res.json()) as { notice?: string; rules?: string[] }
      setNoticeDraft(data.notice || "")
      setRulesTextDraft(Array.isArray(data.rules) ? data.rules.join("\n") : "")
    } catch {
      // Non-fatal
    }
  }, [isSignedIn])

  useEffect(() => {
    if (isSignedIn) loadConfig()
  }, [isSignedIn, loadConfig])

  const saveConfig = async () => {
    const rules = rulesTextDraft
      .split(/\r?\n/)
      .map((r) => r.trim())
      .filter(Boolean)
    if (rules.length === 0) {
      showSakugaToast("Add at least one rule")
      return
    }
    setSavingConfig(true)
    try {
      const res = await fetch("/api/admin/community/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notice: noticeDraft.trim(), rules }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Failed to save rules")
      }
      const saved = (await res.json()) as { notice?: string; rules?: string[] }
      setNoticeDraft(saved.notice || "")
      setRulesTextDraft(Array.isArray(saved.rules) ? saved.rules.join("\n") : "")
      showSakugaToast("Community rules & notice saved")
    } catch (err) {
      showSakugaToast(err instanceof Error ? err.message : "Save failed")
    } finally {
      setSavingConfig(false)
    }
  }

  const loadBans = useCallback(async () => {
    if (!isSignedIn) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/admin/community/bans", { cache: "no-store" })
      if (res.status === 403 || res.status === 401) {
        setForbidden(true)
        setBans([])
        return
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Failed to load banned users")
      }
      const data = (await res.json()) as { items?: CommunityBanDTO[] }
      setBans(Array.isArray(data.items) ? data.items : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load banned users")
    } finally {
      setLoading(false)
    }
  }, [isSignedIn])

  const banAuthor = async (item: CommunitySubmissionDTO) => {
    const draft = drafts[item.id] || toDraft(item)
    const defaultReason = draft.rejectReason.trim() || "Repeated policy violations"
    const reason = window.prompt(
      `Ban ${item.author.name || item.author.id} from uploading to the community?\n\nOptional reason:`,
      defaultReason
    )
    if (reason === null) return
    setBusyId(item.id)
    try {
      const res = await fetch("/api/admin/community/bans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: item.author.id,
          authorName: item.author.name || null,
          authorHandle: item.author.handle || null,
          reason: reason.trim() || null,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.message || "Failed to ban user")
      showSakugaToast(`Banned ${item.author.name || "user"}`)
      await loadBans()
    } catch (err) {
      showSakugaToast(err instanceof Error ? err.message : "Could not ban user")
    } finally {
      setBusyId(null)
    }
  }

  const unbanUser = async (userId: string) => {
    setBusyId(userId)
    try {
      const res = await fetch(
        `/api/admin/community/bans?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      )
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.message || "Failed to unban user")
      showSakugaToast("User unbanned")
      await loadBans()
    } catch (err) {
      showSakugaToast(err instanceof Error ? err.message : "Could not unban user")
    } finally {
      setBusyId(null)
    }
  }

  const loadQueue = useCallback(async () => {
    if (!isSignedIn || tab === "banned") return
    setLoading(true)
    setError(null)
    setForbidden(false)
    try {
      const res = await fetch(`/api/admin/community?status=${tab}&limit=60`, {
        cache: "no-store",
      })
      if (res.status === 403 || res.status === 401) {
        setForbidden(true)
        setItems([])
        return
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.message || "Failed to load queue")
      }
      const data = (await res.json()) as {
        items: CommunitySubmissionDTO[]
        counts: CommunityAdminCountsDTO
      }
      const list = Array.isArray(data.items) ? data.items : []
      setItems(list)
      if (data.counts) setCounts(data.counts)
      setDrafts((prev) => {
        const next = { ...prev }
        for (const item of list) {
          next[item.id] = toDraft(item)
        }
        return next
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load moderation queue")
    } finally {
      setLoading(false)
    }
  }, [isSignedIn, tab])

  useEffect(() => {
    if (!isSignedIn) return
    if (tab === "banned") {
      loadBans()
    } else {
      loadQueue()
    }
  }, [isSignedIn, tab, loadQueue, loadBans])

  const patchDraft = (id: string, patch: Partial<DraftEdit>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] || {
          title: "",
          category: "Other",
          series: "",
          tagsText: "",
          characterText: "",
          artStyle: "",
          mood: "",
          description: "",
          rejectReason: "",
        }),
        ...patch,
      },
    }))
  }

  const performAction = async (
    item: CommunitySubmissionDTO,
    action: "approve" | "reject" | "remove" | "dismiss_reports" | "edit"
  ) => {
    const draft = drafts[item.id] || toDraft(item)
    setBusyId(item.id)
    try {
      const res = await fetch("/api/admin/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          action,
          rejectReason: draft.rejectReason.trim() || undefined,
          metadata: {
            title: draft.title.trim() || item.title,
            category: draft.category || item.category,
            series: draft.series.trim() || null,
            tags: draft.tagsText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            characterNames: draft.characterText
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            artStyle: draft.artStyle || null,
            mood: draft.mood || null,
            description: draft.description.trim() || null,
          },
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.message || "Action failed")

      showSakugaToast(
        action === "approve"
          ? "Approved and published"
          : action === "edit"
            ? "Changes saved"
            : action === "reject"
              ? "Submission returned"
              : action === "remove"
                ? "Submission removed"
                : "Reports dismissed"
      )
      await loadQueue()
    } catch (err) {
      showSakugaToast(err instanceof Error ? err.message : "Could not update submission")
    } finally {
      setBusyId(null)
    }
  }

  const tabs: { id: QueueTab; label: string; count: number }[] = [
    { id: "pending", label: "Pending", count: counts.pending },
    { id: "reported", label: "Reported", count: counts.reported },
    { id: "approved", label: "Approved", count: counts.approved },
    { id: "rejected", label: "Returned", count: counts.rejected },
    { id: "banned", label: "Banned", count: bans.length },
  ]

  return (
    <main className="min-h-screen bg-[#0A0A0A] text-[#EDEDED] flex flex-col">
      <Header showBackButton={true} backUrl="/community" />

      <div className="flex-1 pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-6xl w-full mx-auto">
        {!isLoaded ? (
          <div className="py-28 flex justify-center">
            <div className="w-5 h-5 border border-white/20 border-t-[#EDEDED] rounded-full animate-spin" />
          </div>
        ) : !isSignedIn || forbidden ? (
          <section className="max-w-md mx-auto my-16 rounded-2xl bg-[#121212] border border-white/[0.08] p-8">
            <div className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-white/[0.08] flex items-center justify-center mb-6">
              <ShieldAlert className="w-4 h-4 stroke-[1.5] text-[#8E8E8E]" />
            </div>
            <h1 className="font-aspekta text-2xl font-normal text-[#EDEDED]">
              Admin access required
            </h1>
            <p className="text-sm text-[#8E8E8E] mt-2 leading-relaxed">
              This queue is restricted to WallWidgy administrators.
            </p>
            <Link
              href="/community"
              className="inline-flex items-center mt-6 h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium"
            >
              Back to community
            </Link>
          </section>
        ) : (
          <>
            <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.06]">
              <div>
                <h1 className="font-aspekta text-3xl sm:text-4xl font-normal tracking-tight text-[#EDEDED] leading-none">
                  Moderation
                </h1>
                <p className="text-sm text-[#8E8E8E] mt-2">
                  Review uploads, adjust metadata, and resolve reports
                </p>
              </div>

              <div className="inline-flex items-center gap-0.5 p-1 rounded-full bg-white/[0.04] border border-white/[0.08] overflow-x-auto">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-all ${
                      tab === t.id
                        ? "bg-[#EDEDED] text-black shadow-xs"
                        : "text-[#8E8E8E] hover:text-[#EDEDED]"
                    }`}
                  >
                    <span>{t.label}</span>
                    <span className={`font-mono tabular-nums text-[11px] ${tab === t.id ? "text-black/60" : "text-[#5E5E64]"}`}>
                      {t.count}
                    </span>
                  </button>
                ))}
              </div>
            </header>

            {/* Remote Rules & Notice Editor (no app release needed) */}
            <section className="mt-5 rounded-2xl bg-[#121212] border border-white/[0.08] overflow-hidden">
              <button
                type="button"
                onClick={() => setRulesOpen((v) => !v)}
                className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] transition-colors"
              >
                <span className="inline-flex items-center gap-2 text-sm font-medium text-[#EDEDED]">
                  <BookOpen className="w-4 h-4 text-[#8E8E8E]" />
                  <span>Community rules &amp; notice</span>
                  <span className="text-[11px] font-mono text-[#66666A] font-normal">
                    live on web &amp; app
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#8E8E8E] transition-transform ${rulesOpen ? "rotate-180" : ""}`}
                />
              </button>
              {rulesOpen && (
                <div className="px-5 pb-5 pt-2 border-t border-white/[0.06] space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-[#8E8E8E] block">
                      Optional notice banner (leave blank to hide)
                    </label>
                    <input
                      type="text"
                      value={noticeDraft}
                      onChange={(e) => setNoticeDraft(e.target.value)}
                      maxLength={280}
                      placeholder="e.g. Winter submissions are open through February!"
                      className="w-full h-9 px-3 rounded-lg bg-[#0A0A0A] border border-white/[0.10] text-sm text-[#EDEDED] placeholder:text-[#55555A] focus:outline-none focus:border-white/25"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-[#8E8E8E] block">
                      Rules (one per line)
                    </label>
                    <textarea
                      value={rulesTextDraft}
                      onChange={(e) => setRulesTextDraft(e.target.value)}
                      rows={6}
                      className="w-full px-3 py-2 rounded-lg bg-[#0A0A0A] border border-white/[0.10] text-sm text-[#EDEDED] placeholder:text-[#55555A] focus:outline-none focus:border-white/25 leading-relaxed"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={saveConfig}
                      disabled={savingConfig}
                      className="h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white disabled:opacity-50 text-xs font-medium transition-colors"
                    >
                      {savingConfig ? "Saving…" : "Save rules"}
                    </button>
                  </div>
                </div>
              )}
            </section>

            {tab === "banned" ? (
              loading ? (
                <div className="py-24 flex justify-center">
                  <div className="w-5 h-5 border border-white/20 border-t-[#EDEDED] rounded-full animate-spin" />
                </div>
              ) : bans.length === 0 ? (
                <div className="my-12 rounded-2xl bg-[#121212] border border-white/[0.08] p-10 text-center">
                  <p className="text-sm text-[#8E8E8E]">No banned users.</p>
                </div>
              ) : (
                <div className="mt-6 space-y-3">
                  {bans.map((b) => (
                    <div
                      key={b.userId}
                      className="rounded-2xl bg-[#121212] border border-white/[0.08] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#EDEDED] truncate">
                          {b.authorName || "Unknown user"}
                          {b.authorHandle ? (
                            <span className="ml-2 text-xs text-[#8E8E8E] font-normal">
                              @{b.authorHandle}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-[11px] font-mono text-[#66666A] mt-0.5 truncate">
                          {b.userId} · {formatRelativeDate(b.createdAt)}
                        </p>
                        {b.reason ? (
                          <p className="text-xs text-[#A1A1AA] mt-1">{b.reason}</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        disabled={busyId === b.userId}
                        onClick={() => unbanUser(b.userId)}
                        className="h-9 px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-xs font-medium text-[#EDEDED] shrink-0 disabled:opacity-40"
                      >
                        Unban
                      </button>
                    </div>
                  ))}
                </div>
              )
            ) : error ? (
              <div className="my-12 rounded-2xl bg-[#121212] border border-white/[0.08] p-8 text-center">
                <p className="text-sm text-[#EDEDED]">{error}</p>
                <button
                  type="button"
                  onClick={loadQueue}
                  className="mt-4 h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium"
                >
                  Retry
                </button>
              </div>
            ) : loading ? (
              <div className="py-24 flex justify-center">
                <div className="w-5 h-5 border border-white/20 border-t-[#EDEDED] rounded-full animate-spin" />
              </div>
            ) : items.length === 0 ? (
              <div className="my-16 text-center">
                <p className="text-sm font-medium text-[#EDEDED]">Nothing in {tab}</p>
                <p className="text-xs text-[#8E8E8E] mt-1">No submissions waiting in this view.</p>
              </div>
            ) : (
              <div className="mt-6 space-y-6">
                {items.map((item) => {
                  const draft = drafts[item.id] || toDraft(item)
                  const isBusy = busyId === item.id
                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl bg-[#121212] border border-white/[0.08] p-5 grid grid-cols-1 lg:grid-cols-12 gap-6"
                    >
                      <div className="lg:col-span-4 space-y-3">
                        <button
                          type="button"
                          onClick={() => setPreviewId(item.id)}
                          className="group relative block w-full rounded-xl overflow-hidden bg-[#0A0A0A] border border-white/[0.06] hover:border-white/25 transition-colors cursor-pointer text-left"
                        >
                          <img
                            src={item.thumbUrl}
                            alt={draft.title || item.title}
                            className="w-full max-h-[340px] object-contain"
                          />
                          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-black/75 backdrop-blur-sm border border-white/15 text-[11px] font-medium text-[#EDEDED] opacity-90 group-hover:opacity-100 transition-opacity">
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewId(item.id)}
                          className="w-full inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-[#EDEDED] transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#8E8E8E]" />
                          <span>Preview as displayed</span>
                        </button>
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#8E8E8E]">
                          <span>
                            {item.orientation} · {item.width}×{item.height}
                          </span>
                          <span>{formatBytes(item.fileSize)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#EDEDED] truncate">
                            {item.author.name}
                            {item.author.handle ? ` (@${item.author.handle})` : ""}
                          </span>
                          <span className="text-[#5E5E64] shrink-0">
                            {formatRelativeDate(item.createdAt)}
                          </span>
                        </div>
                        {item.reportCount > 0 && (
                          <div className="inline-flex items-center gap-1.5 text-xs text-[#D9B675]">
                            <Flag className="w-3.5 h-3.5 stroke-[1.5]" />
                            <span className="font-mono tabular-nums">
                              {item.reportCount} open reports
                            </span>
                          </div>
                        )}
                        {item.sourceUrl && (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-[#8E8E8E] hover:text-[#EDEDED]"
                          >
                            <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
                            <span className="truncate max-w-[220px]">Original source</span>
                          </a>
                        )}
                      </div>

                      <div className="lg:col-span-8 flex flex-col gap-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-[#8E8E8E] mb-1">Title</label>
                            <input
                              type="text"
                              value={draft.title}
                              onChange={(e) => patchDraft(item.id, { title: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none focus:border-white/[0.2]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-[#8E8E8E] mb-1">Category</label>
                            <select
                              value={draft.category}
                              onChange={(e) => patchDraft(item.id, { category: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none"
                            >
                              {COMMUNITY_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs text-[#8E8E8E] mb-1">Series</label>
                            <input
                              type="text"
                              value={draft.series}
                              onChange={(e) => patchDraft(item.id, { series: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-[#8E8E8E] mb-1">Style</label>
                            <select
                              value={draft.artStyle}
                              onChange={(e) => patchDraft(item.id, { artStyle: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none"
                            >
                              <option value="">Unspecified</option>
                              {COMMUNITY_ART_STYLES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-[#8E8E8E] mb-1">Mood</label>
                            <select
                              value={draft.mood}
                              onChange={(e) => patchDraft(item.id, { mood: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none"
                            >
                              <option value="">Unspecified</option>
                              {COMMUNITY_MOODS.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-[#8E8E8E] mb-1">
                              Characters (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={draft.characterText}
                              onChange={(e) =>
                                patchDraft(item.id, { characterText: e.target.value })
                              }
                              className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-[#8E8E8E] mb-1">
                              Tags (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={draft.tagsText}
                              onChange={(e) => patchDraft(item.id, { tagsText: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs text-[#8E8E8E] mb-1">
                            Return reason
                          </label>
                          <input
                            type="text"
                            value={draft.rejectReason}
                            onChange={(e) => patchDraft(item.id, { rejectReason: e.target.value })}
                            placeholder="Optional note shown to submitter"
                            className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] placeholder-[#5E5E64] focus:outline-none"
                          />
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {COMMUNITY_REJECT_REASONS.map((reason) => (
                              <button
                                key={reason}
                                type="button"
                                onClick={() => patchDraft(item.id, { rejectReason: reason })}
                                className="h-7 px-3 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
                              >
                                {reason}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mt-auto pt-4 border-t border-white/[0.06] flex items-center justify-between gap-2 flex-wrap">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => banAuthor(item)}
                            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#DF8484]/10 hover:bg-[#DF8484]/20 border border-[#DF8484]/25 text-xs font-medium text-[#DF8484] disabled:opacity-40"
                          >
                            <Ban className="w-3.5 h-3.5 stroke-[1.5]" />
                            <span>Ban user</span>
                          </button>

                          <div className="flex items-center justify-end gap-2 flex-wrap">
                          {item.reportCount > 0 && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => performAction(item, "dismiss_reports")}
                              className="h-9 px-4 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-[#EDEDED] disabled:opacity-40"
                            >
                              Dismiss reports
                            </button>
                          )}
                          {item.status !== "rejected" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => performAction(item, "reject")}
                              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#DF8484]/10 hover:bg-[#DF8484]/20 border border-[#DF8484]/25 text-xs font-medium text-[#DF8484] disabled:opacity-40"
                            >
                              <X className="w-3.5 h-3.5 stroke-[1.5]" />
                              <span>Reject</span>
                            </button>
                          )}
                          {item.status === "approved" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => performAction(item, "remove")}
                              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#DF8484]/10 hover:bg-[#DF8484]/20 border border-[#DF8484]/25 text-xs font-medium text-[#DF8484] disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5 stroke-[1.5]" />
                              <span>Remove</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              performAction(item, item.status === "approved" ? "edit" : "approve")
                            }
                            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium disabled:opacity-40"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[1.5]" />
                            <span>
                              {item.status === "approved" ? "Save changes" : "Approve"}
                            </span>
                          </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>

      <Footer />

      {(() => {
        const previewIdx = previewId ? items.findIndex((x) => x.id === previewId) : -1
        const rawPreview = previewIdx >= 0 ? items[previewIdx] : null
        const previewDraft = rawPreview ? drafts[rawPreview.id] || toDraft(rawPreview) : null
        const previewItem: CommunitySubmissionDTO | null =
          rawPreview && previewDraft
            ? {
                ...rawPreview,
                title: previewDraft.title.trim() || rawPreview.title,
                category: previewDraft.category || rawPreview.category,
                series: previewDraft.series.trim() || null,
                tags: previewDraft.tagsText
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
                characterNames: previewDraft.characterText
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
                artStyle: previewDraft.artStyle.trim() || null,
                mood: previewDraft.mood.trim() || null,
                description: previewDraft.description.trim() || null,
              }
            : null

        return (
          <CommunityWallpaperModal
            isOpen={Boolean(previewItem)}
            item={previewItem}
            currentIndex={previewIdx}
            totalCount={items.length}
            isAdmin={true}
            hasPrevious={previewIdx > 0}
            hasNext={previewIdx >= 0 && previewIdx < items.length - 1}
            onPrevious={() => {
              if (previewIdx > 0) setPreviewId(items[previewIdx - 1].id)
            }}
            onNext={() => {
              if (previewIdx >= 0 && previewIdx < items.length - 1) {
                setPreviewId(items[previewIdx + 1].id)
              }
            }}
            onClose={() => setPreviewId(null)}
            onToggleLike={() => {
              showSakugaToast("Preview mode — likes are disabled in moderation")
            }}
            onDownload={(it) => {
              window.open(it.fullUrl, "_blank", "noopener,noreferrer")
            }}
            onReport={async () => {
              showSakugaToast("Preview mode — reports are disabled in moderation")
            }}
            onDelete={async (it) => {
              setPreviewId(null)
              await performAction(it, "remove")
            }}
          />
        )
      })()}
    </main>
  )
}
