"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Flag,
  Heart,
  Info,
  Loader2,
  Minus,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react"
import { useBackHandler } from "@/hooks/use-back-handler"
import {
  COMMUNITY_REPORT_REASONS,
  formatBytes,
  formatRelativeDate,
  type CommunityReportReason,
  type CommunitySubmissionDTO,
} from "@/lib/community-client"
import { showSakugaToast } from "@/lib/toast"

interface CommunityWallpaperModalProps {
  isOpen: boolean
  item: CommunitySubmissionDTO | null
  currentIndex?: number
  totalCount?: number
  isAdmin: boolean
  hasPrevious?: boolean
  hasNext?: boolean
  onPrevious?: () => void
  onNext?: () => void
  onClose: () => void
  onToggleLike: (item: CommunitySubmissionDTO) => Promise<void> | void
  onDownload: (item: CommunitySubmissionDTO) => Promise<void> | void
  onReport: (item: CommunitySubmissionDTO, reason: CommunityReportReason, details?: string) => Promise<void>
  onDelete: (item: CommunitySubmissionDTO) => Promise<void>
}

export default function CommunityWallpaperModal({
  isOpen,
  item,
  currentIndex = -1,
  totalCount = 0,
  isAdmin,
  hasPrevious = false,
  hasNext = false,
  onPrevious,
  onNext,
  onClose,
  onToggleLike,
  onDownload,
  onReport,
  onDelete,
}: CommunityWallpaperModalProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const dragDistanceRef = useRef(0)

  const [zoom, setZoom] = useState(1)
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })

  const [hdReady, setHdReady] = useState(false)
  const [hdFailed, setHdFailed] = useState(false)
  const [hdRetryToken, setHdRetryToken] = useState(0)

  const [isRailHidden, setIsRailHidden] = useState(false)
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false)
  const [copiedHex, setCopiedHex] = useState<string | null>(null)
  const [downloadState, setDownloadState] = useState<"idle" | "saving" | "saved">("idle")

  const [showReport, setShowReport] = useState(false)
  const [reportReason, setReportReason] = useState<CommunityReportReason>("copyright")
  const [reportDetails, setReportDetails] = useState("")
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busyAction, setBusyAction] = useState(false)

  useBackHandler({ isActive: isOpen, onBack: onClose, priority: 100 })

  // Lock background page scroll while modal is open
  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [isOpen])

  // Reset per-item viewer state cleanly on switch
  useEffect(() => {
    if (!item) return
    setZoom(1)
    setPosition({ x: 0, y: 0 })
    setHdReady(item.fullUrl === item.thumbUrl)
    setHdFailed(false)
    setHdRetryToken(0)
    setShowReport(false)
    setReportDetails("")
    setConfirmingDelete(false)
    setDownloadState("idle")
  }, [item?.id, item?.fullUrl, item?.thumbUrl])

  useEffect(() => {
    if (isOpen) setMobileSheetOpen(false)
  }, [isOpen])

  const constrainPosition = useCallback((x: number, y: number, currentZoom: number) => {
    const stage = stageRef.current
    if (!stage || currentZoom <= 1) return { x: 0, y: 0 }
    const rect = stage.getBoundingClientRect()
    const maxX = (rect.width * (currentZoom - 1)) / 2
    const maxY = (rect.height * (currentZoom - 1)) / 2
    return {
      x: Math.min(Math.max(x, -maxX), maxX),
      y: Math.min(Math.max(y, -maxY), maxY),
    }
  }, [])

  const applyZoom = useCallback(
    (nextZoom: number) => {
      const clamped = Math.min(Math.max(Number(nextZoom.toFixed(2)), 1), 4)
      setZoom(clamped)
      if (clamped === 1) {
        setPosition({ x: 0, y: 0 })
      } else {
        setPosition((prev) => constrainPosition(prev.x, prev.y, clamped))
      }
    },
    [constrainPosition]
  )

  const handleZoomIn = useCallback(() => applyZoom(zoom + 0.5), [applyZoom, zoom])
  const handleZoomOut = useCallback(() => applyZoom(zoom - 0.5), [applyZoom, zoom])
  const resetZoom = useCallback(() => applyZoom(1), [applyZoom])

  // Global keyboard navigation so shortcuts always work even after clicking buttons
  useEffect(() => {
    if (!isOpen || !item) return
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        if (e.key === "Escape") (e.target as HTMLElement).blur()
        return
      }
      switch (e.key) {
        case "Escape":
          e.preventDefault()
          if (mobileSheetOpen) setMobileSheetOpen(false)
          else if (confirmingDelete) setConfirmingDelete(false)
          else if (showReport) setShowReport(false)
          else if (zoom > 1) resetZoom()
          else onClose()
          break
        case "ArrowLeft":
          if (hasPrevious && onPrevious) {
            e.preventDefault()
            onPrevious()
          }
          break
        case "ArrowRight":
          if (hasNext && onNext) {
            e.preventDefault()
            onNext()
          }
          break
        case "+":
        case "=":
          e.preventDefault()
          handleZoomIn()
          break
        case "-":
          e.preventDefault()
          handleZoomOut()
          break
        case "0":
          e.preventDefault()
          resetZoom()
          break
        case "i":
        case "I":
          setIsRailHidden((prev) => !prev)
          break
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    isOpen,
    item,
    mobileSheetOpen,
    confirmingDelete,
    showReport,
    zoom,
    hasPrevious,
    hasNext,
    onPrevious,
    onNext,
    onClose,
    handleZoomIn,
    handleZoomOut,
    resetZoom,
  ])

  if (!isOpen || !item) return null

  const fullImageSrc =
    hdRetryToken > 0
      ? `${item.fullUrl}${item.fullUrl.includes("?") ? "&" : "?"}retry=${hdRetryToken}`
      : item.fullUrl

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

  const handleDownloadClick = async () => {
    if (downloadState === "saving") return
    setDownloadState("saving")
    try {
      await onDownload(item)
      setDownloadState("saved")
      window.setTimeout(() => setDownloadState("idle"), 1600)
    } catch {
      setDownloadState("idle")
    }
  }

  const handleSendReport = async () => {
    setBusyAction(true)
    try {
      await onReport(item, reportReason, reportDetails.trim() || undefined)
      setShowReport(false)
      setReportDetails("")
    } finally {
      setBusyAction(false)
    }
  }

  const handleDeleteClick = async () => {
    if (!confirmingDelete) {
      setConfirmingDelete(true)
      return
    }
    setBusyAction(true)
    try {
      await onDelete(item)
    } finally {
      setBusyAction(false)
      setConfirmingDelete(false)
    }
  }

  const inspectorBody = (
    <div className="flex flex-col gap-5 min-h-full">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-mono tabular-nums text-[#8E8E8E]">
            {item.category} · {item.orientation} · {item.width}×{item.height}
          </p>
          <h2 className="font-aspekta text-xl font-normal tracking-tight text-[#EDEDED] mt-1 leading-snug">
            {item.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileSheetOpen(false)
            onClose()
          }}
          aria-label="Close preview"
          className="hidden lg:inline-flex w-8 h-8 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.08] items-center justify-center shrink-0 transition-colors"
        >
          <X className="w-4 h-4 stroke-[1.5]" />
        </button>
      </div>

      {item.description && (
        <p className="text-xs text-[#8E8E8E] leading-relaxed">{item.description}</p>
      )}

      {/* Creator */}
      <div className="flex items-center gap-3 p-3 rounded-xl bg-[#18181A] border border-white/[0.06]">
        {item.author.avatarUrl ? (
          <img
            src={item.author.avatarUrl}
            alt={item.author.name}
            className="w-8 h-8 rounded-full object-cover bg-[#242426]"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-[#242426] text-[#8E8E8E] flex items-center justify-center text-xs font-medium shrink-0">
            {item.author.name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-[#EDEDED] truncate">{item.author.name}</p>
          <p className="text-[11px] text-[#8E8E8E] truncate tabular-nums">
            {item.author.handle ? `@${item.author.handle} · ` : ""}
            {formatRelativeDate(item.createdAt)}
          </p>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-[#66666A] shrink-0">
          {formatBytes(item.fileSize)}
        </span>
      </div>

      {item.status === "rejected" && item.rejectReason && (
        <div className="p-3 rounded-xl bg-[#DF8484]/[0.08] border border-[#DF8484]/25 text-xs text-[#DF8484]">
          Returned: {item.rejectReason}
        </div>
      )}

      {/* Primary Actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleDownloadClick}
          disabled={downloadState === "saving"}
          className="flex-1 inline-flex items-center justify-center gap-2 h-10 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors disabled:opacity-70"
        >
          {downloadState === "saving" ? (
            <Loader2 className="w-4 h-4 stroke-[1.5] animate-spin" />
          ) : downloadState === "saved" ? (
            <Check className="w-4 h-4 stroke-[1.5]" />
          ) : (
            <Download className="w-4 h-4 stroke-[1.5]" />
          )}
          <span>
            {downloadState === "saving"
              ? "Saving"
              : downloadState === "saved"
                ? "Saved"
                : "Download"}
          </span>
        </button>

        {item.status === "approved" && (
          <button
            type="button"
            onClick={() => onToggleLike(item)}
            className={`inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full border text-xs font-mono tabular-nums transition-colors ${
              item.likedByMe
                ? "bg-[#DF8484]/15 border-[#DF8484]/30 text-[#DF8484]"
                : "bg-white/[0.04] border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.08]"
            }`}
            aria-label={item.likedByMe ? "Unlike wallpaper" : "Like wallpaper"}
          >
            <Heart
              className={`w-4 h-4 stroke-[1.5] ${item.likedByMe ? "fill-[#DF8484]" : ""}`}
            />
            <span>{item.likeCount}</span>
          </button>
        )}
      </div>

      {/* Connected Color Palette Strip */}
      {item.primaryColors.length > 0 && (
        <div className="pt-4 border-t border-white/[0.06]">
          <p className="text-xs text-[#8E8E8E] mb-2">
            Palette{item.colorPalette ? ` · ${item.colorPalette}` : ""}
          </p>
          <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#18181A] flex gap-[2px]">
            {item.primaryColors.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => handleCopyHex(hex)}
                title={`Copy ${hex}`}
                className="flex-1 min-w-0 group flex flex-col focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 transition-opacity hover:opacity-90"
              >
                <span className="block w-full h-9" style={{ backgroundColor: hex }} />
                <span className="flex items-center justify-center gap-1 py-1.5 px-1 bg-[#141416] text-[10px] font-mono tabular-nums text-[#8E8E8E] group-hover:text-[#EDEDED] transition-colors truncate">
                  {copiedHex === hex ? (
                    <Check className="w-3 h-3 text-[#78C496] shrink-0" />
                  ) : (
                    <span className="truncate">{hex.toUpperCase()}</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Specs & Tags */}
      {(item.series ||
        item.characterNames.length > 0 ||
        item.artStyle ||
        item.mood ||
        item.tags.length > 0 ||
        item.status === "approved") && (
        <div className="space-y-2 text-xs border-t border-white/[0.06] pt-4">
          {item.status === "approved" && (
            <div className="flex justify-between gap-3">
              <span className="text-[#8E8E8E]">Downloads</span>
              <span className="font-mono tabular-nums text-[#EDEDED]">{item.downloadCount}</span>
            </div>
          )}
          {item.series && (
            <div className="flex justify-between gap-3">
              <span className="text-[#8E8E8E]">Series</span>
              <span className="text-[#EDEDED] text-right">{item.series}</span>
            </div>
          )}
          {item.artStyle && (
            <div className="flex justify-between gap-3">
              <span className="text-[#8E8E8E]">Style</span>
              <span className="text-[#EDEDED] text-right">{item.artStyle}</span>
            </div>
          )}
          {item.mood && (
            <div className="flex justify-between gap-3">
              <span className="text-[#8E8E8E]">Mood</span>
              <span className="text-[#EDEDED] text-right">{item.mood}</span>
            </div>
          )}
          {item.characterNames.length > 0 && (
            <div className="flex justify-between gap-3">
              <span className="text-[#8E8E8E] shrink-0">Characters</span>
              <span className="text-[#EDEDED] text-right">{item.characterNames.join(", ")}</span>
            </div>
          )}
          {item.tags.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-2">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#8E8E8E]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {item.sourceUrl && (
        <a
          href={item.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-xs text-[#8E8E8E] hover:text-[#EDEDED] transition-colors w-fit"
        >
          <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
          <span>Original source</span>
        </a>
      )}

      {/* Footer: Report, Inline Delete Confirm, Keyboard Keycaps */}
      <div className="mt-auto pt-4 border-t border-white/[0.06] space-y-3">
        <div className="flex items-center justify-between text-xs gap-2">
          {item.status === "approved" ? (
            <button
              type="button"
              onClick={() => {
                setShowReport((prev) => !prev)
                setConfirmingDelete(false)
              }}
              className="inline-flex items-center gap-1.5 text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
            >
              <Flag className="w-3.5 h-3.5 stroke-[1.5]" />
              <span>Report</span>
            </button>
          ) : (
            <span />
          )}

          {(item.isOwner || isAdmin) && (
            <div className="flex items-center gap-2">
              {confirmingDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                disabled={busyAction}
                onClick={handleDeleteClick}
                className={`inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                  confirmingDelete
                    ? "h-7 px-3 rounded-full bg-[#DF8484]/15 border border-[#DF8484]/35 text-[#DF8484] font-medium"
                    : "text-[#DF8484] hover:opacity-80"
                }`}
              >
                <Trash2 className="w-3.5 h-3.5 stroke-[1.5]" />
                <span>{confirmingDelete ? "Confirm delete" : "Delete"}</span>
              </button>
            </div>
          )}
        </div>

        {showReport && (
          <div className="p-3 rounded-xl bg-[#18181A] border border-white/[0.08] space-y-2">
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as CommunityReportReason)}
              className="w-full h-9 px-3 rounded-xl bg-[#0A0A0A] border border-white/[0.08] text-xs text-[#EDEDED] focus:outline-none focus:border-white/[0.2]"
            >
              {COMMUNITY_REPORT_REASONS.map((r) => (
                <option key={r.id} value={r.id} className="bg-[#111112]">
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
              className="w-full h-9 px-3 rounded-xl bg-[#0A0A0A] border border-white/[0.08] text-xs text-[#EDEDED] placeholder-[#66666A] focus:outline-none focus:border-white/[0.2]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReport(false)}
                className="h-8 px-3 rounded-full text-xs text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleSendReport}
                className="h-8 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium hover:bg-white disabled:opacity-50 transition-colors"
              >
                Send report
              </button>
            </div>
          </div>
        )}

        {/* Quiet keycap shortcut legend on desktop */}
        <div className="hidden lg:flex items-center gap-3 text-[11px] text-[#66666A] pt-1">
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] font-mono text-[10px]">
              ←→
            </kbd>
            <span>Browse</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] font-mono text-[10px]">
              I
            </kbd>
            <span>Panel</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] font-mono text-[10px]">
              Esc
            </kbd>
            <span>Close</span>
          </span>
        </div>
      </div>
    </div>
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-50 bg-[#0A0A0A] flex flex-col lg:flex-row"
    >
      {/* Left: Darkroom Print Stage */}
      <div
        className="relative flex-1 min-w-0 min-h-0 flex items-center justify-center overflow-hidden bg-[#0A0A0A]"
        onClick={(e) => {
          if (e.target === e.currentTarget && dragDistanceRef.current < 6) {
            onClose()
          }
        }}
      >
        {/* Top Stage Controls */}
        <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#111112]/90 border border-white/[0.1] text-xs font-medium text-[#EDEDED] hover:bg-[#1A1A1C] transition-colors"
            >
              <ChevronLeft className="w-4 h-4 stroke-[1.5]" />
              <span>Gallery</span>
            </button>

            {currentIndex >= 0 && totalCount > 0 && (
              <span className="h-9 px-3 rounded-full bg-[#111112]/90 border border-white/[0.08] text-xs font-mono tabular-nums text-[#8E8E8E] inline-flex items-center">
                {currentIndex + 1} / {totalCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            {!hdReady && !hdFailed && (
              <span className="h-9 px-3 rounded-full bg-[#111112]/90 border border-white/[0.08] text-[11px] font-mono text-[#8E8E8E] inline-flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>HD</span>
              </span>
            )}

            {hdFailed && (
              <button
                type="button"
                onClick={() => {
                  setHdFailed(false)
                  setHdRetryToken((prev) => prev + 1)
                }}
                className="h-9 px-3 rounded-full bg-[#111112]/90 border border-white/[0.12] text-[11px] font-medium text-[#EDEDED] hover:bg-[#1A1A1C] inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3 h-3 stroke-[1.5]" />
                <span>Retry HD</span>
              </button>
            )}

            {/* Desktop inspector toggle */}
            <button
              type="button"
              onClick={() => setIsRailHidden((prev) => !prev)}
              aria-label={isRailHidden ? "Show details panel" : "Hide details panel"}
              title={isRailHidden ? "Show details (I)" : "Hide details (I)"}
              className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#111112]/90 border border-white/[0.1] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-[#1A1A1C] transition-colors"
            >
              {isRailHidden ? (
                <PanelRightOpen className="w-4 h-4 stroke-[1.5]" />
              ) : (
                <PanelRightClose className="w-4 h-4 stroke-[1.5]" />
              )}
            </button>

            {/* Mobile details sheet toggle */}
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#111112]/90 border border-white/[0.1] text-xs font-medium text-[#EDEDED]"
            >
              <Info className="w-4 h-4 stroke-[1.5]" />
              <span>Details</span>
            </button>
          </div>
        </div>

        {/* Previous / Next Buttons */}
        {hasPrevious && onPrevious && (
          <button
            type="button"
            onClick={onPrevious}
            aria-label="Previous wallpaper"
            className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#111112]/85 border border-white/[0.1] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-[#1A1A1C] items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-5 h-5 stroke-[1.5]" />
          </button>
        )}
        {hasNext && onNext && (
          <button
            type="button"
            onClick={onNext}
            aria-label="Next wallpaper"
            className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#111112]/85 border border-white/[0.1] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-[#1A1A1C] items-center justify-center transition-colors"
          >
            <ChevronRight className="w-5 h-5 stroke-[1.5]" />
          </button>
        )}

        {/* Interactive Artwork Stage (wheel zoom, drag pan, double-click zoom, touch swipe) */}
        <div
          ref={stageRef}
          onWheel={(e) => {
            e.preventDefault()
            applyZoom(zoom + (e.deltaY < 0 ? 0.35 : -0.35))
          }}
          onDoubleClick={() => {
            if (zoom > 1) resetZoom()
            else applyZoom(2)
          }}
          onMouseDown={(e) => {
            dragDistanceRef.current = 0
            if (zoom <= 1) return
            setIsDragging(true)
            setDragStart({ x: e.clientX, y: e.clientY })
          }}
          onMouseMove={(e) => {
            if (!isDragging || zoom <= 1) return
            const dx = e.clientX - dragStart.x
            const dy = e.clientY - dragStart.y
            dragDistanceRef.current += Math.abs(dx) + Math.abs(dy)
            setPosition((prev) => constrainPosition(prev.x + dx, prev.y + dy, zoom))
            setDragStart({ x: e.clientX, y: e.clientY })
          }}
          onMouseUp={() => setIsDragging(false)}
          onMouseLeave={() => setIsDragging(false)}
          onTouchStart={(e) => {
            if (zoom > 1 || e.touches.length !== 1) return
            touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
          }}
          onTouchEnd={(e) => {
            if (!touchStartRef.current || zoom > 1 || e.changedTouches.length !== 1) return
            const dx = e.changedTouches[0].clientX - touchStartRef.current.x
            const dy = e.changedTouches[0].clientY - touchStartRef.current.y
            touchStartRef.current = null
            if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.4) {
              if (dx > 0 && hasPrevious && onPrevious) onPrevious()
              else if (dx < 0 && hasNext && onNext) onNext()
            }
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && dragDistanceRef.current < 6) {
              onClose()
            }
          }}
          className={`relative z-10 w-full h-full flex items-center justify-center p-4 pt-16 lg:px-12 lg:pt-12 pb-[calc(4.5rem+max(1rem,env(safe-area-inset-bottom)))] select-none ${
            zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"
          }`}
        >
          {/* Cached WebP thumbnail (instant paint, stays visible if HD fails) */}
          <img
            src={item.thumbUrl}
            alt={item.title}
            draggable={false}
            style={{
              transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(${zoom})`,
            }}
            className={`max-h-full max-w-full object-contain rounded-lg transition-transform duration-150 ${
              hdReady ? "opacity-0 absolute inset-0 m-auto pointer-events-none" : "opacity-100"
            }`}
          />

          {/* Full Resolution */}
          {!hdFailed && (
            <img
              key={fullImageSrc}
              src={fullImageSrc}
              alt={item.title}
              draggable={false}
              onLoad={() => {
                setHdReady(true)
                setHdFailed(false)
              }}
              onError={() => {
                setHdReady(false)
                setHdFailed(true)
              }}
              style={{
                transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(${zoom})`,
              }}
              className={`max-h-full max-w-full object-contain rounded-lg transition-[transform,opacity] duration-200 ${
                hdReady ? "opacity-100" : "opacity-0 absolute inset-0 m-auto pointer-events-none"
              }`}
            />
          )}
        </div>

        {/* Bottom Floating Control Bar */}
        <div
          role="group"
          aria-label="Wallpaper controls"
          className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex w-max -translate-x-1/2 items-center gap-1 rounded-[20px] border border-white/10 bg-[#151515]/95 p-1.5 shadow-[0_4px_18px_rgba(0,0,0,0.35)] sm:gap-2"
        >
          <div className="flex items-center">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= 1}
              aria-label="Zoom out"
              className="grid h-10 w-9 place-items-center rounded-xl text-white/80 transition-colors enabled:hover:bg-white/10 enabled:hover:text-white disabled:text-white/25 sm:w-10"
            >
              <Minus className="size-4 stroke-[1.8]" />
            </button>
            <button
              type="button"
              onClick={resetZoom}
              title="Reset zoom (0)"
              aria-label={`Reset zoom, currently ${Math.round(zoom * 100)}%`}
              className="h-10 w-12 rounded-xl text-center text-[13px] font-medium tabular-nums text-[#EDEDED] transition-colors hover:bg-white/10"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= 4}
              aria-label="Zoom in"
              className="grid h-10 w-9 place-items-center rounded-xl text-white/80 transition-colors enabled:hover:bg-white/10 enabled:hover:text-white disabled:text-white/25 sm:w-10"
            >
              <Plus className="size-4 stroke-[1.8]" />
            </button>
          </div>

          <div
            className={`${isRailHidden ? "flex" : "flex lg:hidden"} items-center gap-1 before:mr-1 before:h-5 before:w-px before:bg-white/15 sm:gap-2`}
          >
            {item.status === "approved" && (
              <button
                type="button"
                onClick={() => onToggleLike(item)}
                aria-label={`Like wallpaper, ${item.likeCount} likes`}
                aria-pressed={item.likedByMe}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-2 text-[13px] font-medium tabular-nums transition-colors sm:px-3 ${
                  item.likedByMe
                    ? "bg-[#DF8484]/15 text-[#DF8484]"
                    : "text-white/75 hover:text-white hover:bg-white/[0.06]"
                }`}
              >
                <Heart
                  className={`size-[17px] stroke-[1.8] ${item.likedByMe ? "fill-[#DF8484]" : ""}`}
                />
                <span>{item.likeCount}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadClick}
              disabled={downloadState === "saving"}
              className="inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-[14px] bg-[#EDEDED] px-3 text-[13px] font-medium text-[#0A0A0A] transition-colors hover:bg-white disabled:opacity-70 min-[400px]:min-w-[118px]"
            >
              {downloadState === "saving" ? (
                <Loader2 className="size-4 stroke-[1.8] animate-spin" />
              ) : downloadState === "saved" ? (
                <Check className="size-4 stroke-[1.8]" />
              ) : (
                <Download className="size-4 stroke-[1.8]" />
              )}
              <span className="sr-only min-[400px]:not-sr-only" aria-live="polite">
                {downloadState === "saving"
                  ? "Saving"
                  : downloadState === "saved"
                    ? "Saved"
                    : "Download"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Right: Desktop Inspector Rail */}
      {!isRailHidden && (
        <aside className="hidden lg:flex w-[360px] xl:w-[392px] shrink-0 bg-[#111112] border-l border-white/[0.08] p-6 overflow-y-auto flex-col">
          {inspectorBody}
        </aside>
      )}

      {/* Mobile Details Sheet */}
      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/70 flex items-end"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[84dvh] rounded-t-2xl bg-[#111112] border-t border-white/[0.1] p-5 overflow-y-auto flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#8E8E8E]">Details</span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close details"
                className="w-8 h-8 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] flex items-center justify-center"
              >
                <X className="w-4 h-4 stroke-[1.5]" />
              </button>
            </div>
            {inspectorBody}
          </div>
        </div>
      )}
    </div>
  )
}
