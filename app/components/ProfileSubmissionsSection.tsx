"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { Upload, ShieldCheck, ArrowUpRight, Layers } from "lucide-react"
import type { CommunitySubmissionDTO } from "@/lib/community-client"
import { formatRelativeDate } from "@/lib/community-client"

const STATUS_STYLE: Record<string, string> = {
  pending: "text-[#f2c97d] border-[#f2c97d]/25 bg-[#f2c97d]/[0.08]",
  approved: "text-[#6fd3a1] border-[#6fd3a1]/25 bg-[#6fd3a1]/[0.08]",
  rejected: "text-[#f08b8b] border-[#f08b8b]/25 bg-[#f08b8b]/[0.08]",
}

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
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
    <section className="mt-6 rounded-[20px] bg-[#141415] border border-white/[0.08] p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#232325] border border-white/[0.06] flex items-center justify-center">
            <Layers className="w-4 h-4 stroke-[1.5] text-[#A1A1A6]" />
          </div>
          <div>
            <h2 className="text-sm font-medium text-[#EDEDED]">Community submissions</h2>
            <p className="text-xs text-[#85858b]">
              Track review status for wallpapers you shared with members
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link
              href="/admin/community"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-[#EDEDED] transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 stroke-[1.6]" />
              <span>Moderation</span>
            </Link>
          )}
          <Link
            href="/community/submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white text-black hover:bg-white/90 text-xs font-medium transition-colors"
          >
            <Upload className="w-3.5 h-3.5 stroke-[1.75]" />
            <span>Submit</span>
          </Link>
        </div>
      </div>

      <div className="pt-4">
        {loading ? (
          <div className="py-3 text-xs font-mono text-[#85858b]">Loading submissions</div>
        ) : items.length === 0 ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2">
            <p className="text-xs text-[#85858b]">
              You have not submitted any wallpapers to the community gallery yet.
            </p>
            <Link
              href="/community"
              className="inline-flex items-center gap-1 text-xs text-[#EDEDED] hover:text-white/80 shrink-0"
            >
              <span>Browse community</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {items.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 p-3 rounded-xl bg-[#19191b] border border-white/[0.06]"
              >
                <div className="w-12 h-16 rounded-lg overflow-hidden bg-[#232325] shrink-0">
                  <img
                    src={item.thumbUrl}
                    alt={item.title}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-[#EDEDED] truncate">{item.title}</p>
                  </div>
                  <p className="text-xs text-[#85858b] mt-0.5 tabular-nums truncate">
                    {item.category} · {item.orientation} · {formatRelativeDate(item.createdAt)}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                        STATUS_STYLE[item.status] || "text-[#A1A1A6] border-white/10 bg-white/5"
                      }`}
                    >
                      {STATUS_LABEL[item.status] || item.status}
                    </span>
                    {item.status === "rejected" && item.rejectReason && (
                      <span className="text-[11px] text-[#f08b8b]/90 truncate max-w-[200px]">
                        {item.rejectReason}
                      </span>
                    )}
                    {item.status === "approved" && (
                      <span className="text-[11px] font-mono tabular-nums text-[#85858b]">
                        {item.likeCount} likes · {item.downloadCount} dl
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
