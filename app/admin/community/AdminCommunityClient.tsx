"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useAuth } from "@clerk/nextjs"
import { Check, ExternalLink, Flag, ShieldAlert, Trash2, X } from "lucide-react"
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

type QueueTab = "pending" | "reported" | "approved" | "rejected"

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

  const loadQueue = useCallback(async () => {
    if (!isSignedIn) return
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
    if (isSignedIn) loadQueue()
  }, [isSignedIn, loadQueue])

  const patchDraft = (id: string, patch: Partial<DraftEdit>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || { title: "", category: "Other", series: "", tagsText: "", characterText: "", artStyle: "", mood: "", description: "", rejectReason: "" }), ...patch },
    }))
  }

  const performAction = async (
    item: CommunitySubmissionDTO,
    action: "approve" | "reject" | "remove" | "dismiss_reports"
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
          : action === "reject"
            ? "Submission rejected"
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
    { id: "rejected", label: "Rejected", count: counts.rejected },
  ]

  return (
    <main className="min-h-screen bg-[#0A0A0A] text-white flex flex-col">
      <Header showBackButton={true} backUrl="/community" />

      <div className="flex-1 pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-6xl w-full mx-auto">
        {!isLoaded ? (
          <div className="py-24 flex justify-center">
            <div className="w-5 h-5 border-2 border-white/15 border-t-white rounded-full animate-spin" />
          </div>
        ) : !isSignedIn || forbidden ? (
          <section className="max-w-md mx-auto my-14 rounded-[24px] bg-[#141415] border border-white/[0.08] p-8 text-center">
            <div className="w-11 h-11 rounded-2xl bg-[#1f1f22] border border-white/[0.08] flex items-center justify-center mx-auto mb-4">
              <ShieldAlert className="w-5 h-5 stroke-[1.5] text-[#EDEDED]" />
            </div>
            <h1 className="text-xl font-semibold text-[#EDEDED]">Admin access required</h1>
            <p className="text-sm text-[#85858b] mt-2">
              This moderation queue is restricted to WallWidgy administrators.
            </p>
            <Link
              href="/community"
              className="inline-flex mt-6 px-5 py-2.5 rounded-full bg-white text-black text-xs font-medium"
            >
              Return to community
            </Link>
          </section>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.06]">
              <div>
                <p className="text-xs font-mono text-[#85858b] mb-1.5">Owner moderation</p>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#EDEDED]">
                  Community queue
                </h1>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium border shrink-0 transition-colors ${
                      tab === t.id
                        ? "bg-white text-black border-white"
                        : "bg-[#141415] text-[#A1A1A6] border-white/[0.08] hover:text-white"
                    }`}
                  >
                    <span>{t.label}</span>
                    <span
                      className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-full ${
                        tab === t.id ? "bg-black/15 text-black" : "bg-white/[0.08] text-[#EDEDED]"
                      }`}
                    >
                      {t.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {error ? (
              <div className="my-10 rounded-[20px] bg-[#141415] border border-white/[0.08] p-8 text-center">
                <p className="text-sm text-[#EDEDED]">{error}</p>
                <button
                  type="button"
                  onClick={loadQueue}
                  className="mt-4 px-4 py-2 rounded-full bg-white text-black text-xs font-medium"
                >
                  Retry
                </button>
              </div>
            ) : loading ? (
              <div className="py-20 flex justify-center">
                <div className="w-5 h-5 border-2 border-white/15 border-t-white rounded-full animate-spin" />
              </div>
            ) : items.length === 0 ? (
              <div className="my-12 rounded-[20px] bg-[#141415] border border-white/[0.08] p-10 text-center">
                <p className="text-sm font-medium text-[#EDEDED]">Queue is clear</p>
                <p className="text-xs text-[#85858b] mt-1">No {tab} submissions right now.</p>
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                {items.map((item) => {
                  const draft = drafts[item.id] || toDraft(item)
                  const isBusy = busyId === item.id
                  return (
                    <article
                      key={item.id}
                      className="rounded-[20px] bg-[#141415] border border-white/[0.08] p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5"
                    >
                      {/* Preview */}
                      <div className="lg:col-span-4 space-y-2.5">
                        <a
                          href={item.fullUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block rounded-xl overflow-hidden bg-[#0A0A0A] border border-white/[0.06]"
                        >
                          <img
                            src={item.thumbUrl}
                            alt={item.title}
                            className="w-full max-h-[340px] object-contain"
                          />
                        </a>
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#85858b] px-1">
                          <span>
                            {item.orientation} · {item.width}×{item.height}
                          </span>
                          <span>{formatBytes(item.fileSize)}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs px-1">
                          <span className="text-[#EDEDED] truncate">
                            {item.author.name}
                            {item.author.handle ? ` (@${item.author.handle})` : ""}
                          </span>
                          <span className="text-[#68686f] shrink-0">
                            {formatRelativeDate(item.createdAt)}
                          </span>
                        </div>
                        {item.reportCount > 0 && (
                          <div className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-[#f2c97d]/10 border border-[#f2c97d]/25 text-[#f2c97d]">
                            <Flag className="w-3 h-3" />
                            <span className="tabular-nums">{item.reportCount} open reports</span>
                          </div>
                        )}
                        {item.sourceUrl && (
                          <a
                            href={item.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-[#A1A1A6] hover:text-white px-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span className="truncate max-w-[220px]">Source link</span>
                          </a>
                        )}
                      </div>

                      {/* Editable Metadata + Actions */}
                      <div className="lg:col-span-8 flex flex-col gap-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-[#85858b] mb-1">Title</label>
                            <input
                              type="text"
                              value={draft.title}
                              onChange={(e) => patchDraft(item.id, { title: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0e0e10] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none focus:border-white/25"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#85858b] mb-1">
                              Category
                            </label>
                            <select
                              value={draft.category}
                              onChange={(e) => patchDraft(item.id, { category: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0e0e10] border border-white/[0.08] px-2.5 text-xs text-[#EDEDED] focus:outline-none"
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
                            <label className="block text-[11px] text-[#85858b] mb-1">Series</label>
                            <input
                              type="text"
                              value={draft.series}
                              onChange={(e) => patchDraft(item.id, { series: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0e0e10] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#85858b] mb-1">Style</label>
                            <select
                              value={draft.artStyle}
                              onChange={(e) => patchDraft(item.id, { artStyle: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0e0e10] border border-white/[0.08] px-2.5 text-xs text-[#EDEDED] focus:outline-none"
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
                            <label className="block text-[11px] text-[#85858b] mb-1">Mood</label>
                            <select
                              value={draft.mood}
                              onChange={(e) => patchDraft(item.id, { mood: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0e0e10] border border-white/[0.08] px-2.5 text-xs text-[#EDEDED] focus:outline-none"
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
                            <label className="block text-[11px] text-[#85858b] mb-1">
                              Characters (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={draft.characterText}
                              onChange={(e) =>
                                patchDraft(item.id, { characterText: e.target.value })
                              }
                              className="w-full h-9 rounded-lg bg-[#0e0e10] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[#85858b] mb-1">
                              Tags (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={draft.tagsText}
                              onChange={(e) => patchDraft(item.id, { tagsText: e.target.value })}
                              className="w-full h-9 rounded-lg bg-[#0e0e10] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] text-[#85858b] mb-1">
                            Reject / removal reason
                          </label>
                          <input
                            type="text"
                            value={draft.rejectReason}
                            onChange={(e) => patchDraft(item.id, { rejectReason: e.target.value })}
                            placeholder="Optional note shown to submitter"
                            className="w-full h-9 rounded-lg bg-[#0e0e10] border border-white/[0.08] px-3 text-xs text-[#EDEDED] placeholder-[#68686f] focus:outline-none"
                          />
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {COMMUNITY_REJECT_REASONS.map((reason) => (
                              <button
                                key={reason}
                                type="button"
                                onClick={() => patchDraft(item.id, { rejectReason: reason })}
                                className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] text-[#A1A1A6]"
                              >
                                {reason}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="mt-auto pt-3 border-t border-white/[0.06] flex items-center justify-end gap-2 flex-wrap">
                          {item.reportCount > 0 && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => performAction(item, "dismiss_reports")}
                              className="px-3.5 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-[#EDEDED] disabled:opacity-40"
                            >
                              Dismiss reports
                            </button>
                          )}
                          {item.status !== "rejected" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => performAction(item, "reject")}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f08b8b]/10 hover:bg-[#f08b8b]/20 border border-[#f08b8b]/25 text-xs font-medium text-[#f08b8b] disabled:opacity-40"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          )}
                          {item.status === "approved" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => performAction(item, "remove")}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#f08b8b]/10 hover:bg-[#f08b8b]/20 border border-[#f08b8b]/25 text-xs font-medium text-[#f08b8b] disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => performAction(item, "approve")}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-black hover:bg-white/90 text-xs font-medium disabled:opacity-40"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {item.status === "approved" ? "Save changes" : "Approve"}
                            </span>
                          </button>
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
    </main>
  )
}
