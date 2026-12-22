"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { Upload, ShieldCheck, ArrowUpRight, Layers } from "lucide-react"
import type { CommunitySubmissionDTO } from "@/lib/community-client"
import { formatRelativeDate } from "@/lib/community-client"

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  pending: { label: "In review", cls: "text-[#D9B675]" },
  approved: { label: "Published", cls: "text-[#78C496]" },
  rejected: { label: "Returned", cls: "text-[#DF8484]" },
}

export default function ProfileSubmissionsSection({ isSignedIn }: { isSignedIn: boolean }) {
  const [items, setItems] = useState<CommunitySubmissionDTO[]>([])
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isSignedIn) {
      setItems([])
      setIsAdmin(false)
      return
    }
    let cancelled = false
    setLoading(true)
    fetch("/api/community/mine", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null
        return res.json() as Promise<{ items?: CommunitySubmissionDTO[]; isAdmin?: boolean }>
      })
      .then((data) => {
        if (cancelled || !data) return
        setItems(Array.isArray(data.items) ? data.items : [])
        setIsAdmin(Boolean(data.isAdmin))
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isSignedIn])

  if (!isSignedIn) return null

  return (
    <section className="mt-6 rounded-2xl bg-[#121212] border border-white/[0.08] p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#1A1A1A] border border-white/[0.06] flex items-center justify-center">
            <Layers className="w-4 h-4 stroke-[1.5] text-[#8E8E8E]" />
          </div>
          <div>
            <h2 className="text-sm font-medium text-[#EDEDED]">Community submissions</h2>
            <p className="text-xs text-[#8E8E8E]">
              Review status for wallpapers you uploaded
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link
              href="/admin/community"
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-xs font-medium text-[#EDEDED] transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 stroke-[1.5] text-[#8E8E8E]" />
              <span>Moderation</span>
            </Link>
          )}
          <Link
            href="/community/submit"
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors"
          >
            <Upload className="w-3.5 h-3.5 stroke-[1.5]" />
            <span>Submit</span>
          </Link>
        </div>
      </div>

      <div className="pt-4">
        {loading ? (
          <div className="py-3 text-xs font-mono text-[#8E8E8E]">Loading submissions</div>
        ) : items.length === 0 ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2">
            <p className="text-xs text-[#8E8E8E]">No community submissions yet.</p>
            <Link
              href="/community"
              className="inline-flex items-center gap-1 text-xs text-[#EDEDED] hover:opacity-80 shrink-0"
            >
              <span>Browse community</span>
              <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.5]" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {items.slice(0, 6).map((item) => {
              const meta = STATUS_LABEL[item.status]
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3 p-3 rounded-xl bg-[#181818] border border-white/[0.06]"
                >
                  <div className="w-12 h-16 rounded-lg overflow-hidden bg-[#222224] shrink-0">
                    <img
                      src={item.thumbUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[#EDEDED] truncate">{item.title}</p>
                    <p className="text-[11px] text-[#8E8E8E] mt-0.5 tabular-nums truncate">
                      {item.category} · {item.orientation} · {formatRelativeDate(item.createdAt)}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      <span className={`text-[11px] font-medium ${meta?.cls || "text-[#8E8E8E]"}`}>
                        {meta?.label || item.status}
                      </span>
                      {item.status === "rejected" && item.rejectReason && (
                        <span className="text-[11px] text-[#DF8484] truncate max-w-[200px]">
                          · {item.rejectReason}
                        </span>
                      )}
                      {item.status === "approved" && (
                        <span className="text-[11px] font-mono tabular-nums text-[#5E5E64]">
                          · {item.likeCount} likes · {item.downloadCount} dl
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
