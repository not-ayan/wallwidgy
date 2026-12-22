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
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Trash2,
  X,
} from "lucide-react"
import { useBackHandler } from "@/hooks/use-back-handler"
import { shouldDisableBlurEffects } from "@/lib/utils"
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
  const modalRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)

  const [disableBlur, setDisableBlur] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [startPos, setStartPos] = useState({ x: 0, y: 0 })
  const [hdReady, setHdReady] = useState(false)

  // Desktop defaults to visible inspector rail; mobile defaults to closed sheet
  const [isRailHidden, setIsRailHidden] = useState(false)
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false)
  const [copiedHex, setCopiedHex] = useState<string | null>(null)
  const [showReport, setShowReport] = useState(false)
  const [reportReason, setReportReason] = useState<CommunityReportReason>("copyright")
  const [reportDetails, setReportDetails] = useState("")
  const [busyAction, setBusyAction] = useState(false)

  useBackHandler({ isActive: isOpen, onBack: onClose, priority: 100 })

  useEffect(() => {
    setDisableBlur(shouldDisableBlurEffects())
  }, [])

  useEffect(() => {
    if (!item) return
    setZoom(1)
    setPosition({ x: 0, y: 0 })
    setHdReady(item.fullUrl === item.thumbUrl)
    setShowReport(false)
    setReportDetails("")
  }, [item?.id, item?.fullUrl, item?.thumbUrl])

  useEffect(() => {
    if (isOpen) {
      setMobileSheetOpen(false)
      modalRef.current?.focus()
    }
  }, [isOpen])

  const handleZoomIn = useCallback(() => {
    setZoom((prev) => Math.min(Number((prev + 0.5).toFixed(1)), 3))
    setPosition({ x: 0, y: 0 })
  }, [])

  const handleZoomOut = useCallback(() => {
    setZoom((prev) => {
      const next = Math.max(Number((prev - 0.5).toFixed(1)), 1)
      if (next === 1) setPosition({ x: 0, y: 0 })
      return next
    })
  }, [])

  const resetZoom = useCallback(() => {
    setZoom(1)
    setPosition({ x: 0, y: 0 })
  }, [])

  if (!isOpen || !item) return null

  const constrainPosition = (x: number, y: number, currentZoom: number) => {
    const stage = stageRef.current
    if (!stage) return { x: 0, y: 0 }
    const rect = stage.getBoundingClientRect()
    const maxX = (rect.width * (currentZoom - 1)) / 2
    const maxY = (rect.height * (currentZoom - 1)) / 2
    return {
      x: Math.min(Math.max(x, -maxX), maxX),
      y: Math.min(Math.max(y, -maxY), maxY),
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

  const handleConfirmDelete = async () => {
    if (!window.confirm(`Delete "${item.title}" permanently?`)) return
    setBusyAction(true)
    try {
      await onDelete(item)
    } finally {
      setBusyAction(false)
    }
  }

  const inspectorBody = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-mono tabular-nums text-[#8E8E8E]">
            {item.category} · {item.orientation} · {item.width}×{item.height}
          </p>
          <h2 className="font-aspekta text-xl font-normal tracking-tight text-[#EDEDED] mt-1.5 leading-snug">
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
          className="hidden lg:flex w-8 h-8 rounded-full bg-white/[0.06] border border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.1] items-center justify-center shrink-0 transition-colors"
        >
          <X className="w-4 h-4 stroke-[1.5]" />
        </button>
      </div>

      {item.description && (
        <p className="text-xs text-[#8E8E8E] leading-relaxed">{item.description}</p>
      )}

      {/* Creator Row */}
      <div className="flex items-center gap-3 p-3 rounded-xl bg-[#181818] border border-white/[0.06]">
        {item.author.avatarUrl ? (
          <img
            src={item.author.avatarUrl}
            alt={item.author.name}
            className="w-8 h-8 rounded-full object-cover bg-[#222224]"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-[#222224] text-[#8E8E8E] flex items-center justify-center text-xs font-medium">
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
        <span className="text-[11px] font-mono tabular-nums text-[#5E5E64]">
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
          onClick={() => onDownload(item)}
          className="flex-1 inline-flex items-center justify-center gap-2 h-10 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors active:scale-95"
        >
          <Download className="w-4 h-4 stroke-[1.5]" />
          <span>Download</span>
        </button>

        {item.status === "approved" && (
          <button
            type="button"
            onClick={() => onToggleLike(item)}
            className={`inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full border text-xs font-mono tabular-nums transition-colors ${
              item.likedByMe
                ? "bg-rose-500/15 border-rose-400/25 text-rose-400"
                : "bg-white/[0.04] border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.08]"
            }`}
          >
            <Heart
              className={`w-4 h-4 stroke-[1.5] ${
                item.likedByMe ? "fill-rose-400 text-rose-400" : ""
              }`}
            />
            <span>{item.likeCount}</span>
          </button>
        )}
      </div>

      {/* Connected Palette Swatch Strip (matches Android detail screens) */}
      {item.primaryColors.length > 0 && (
        <div className="pt-4 border-t border-white/[0.06]">
          <p className="text-xs text-[#8E8E8E] mb-2.5">
            Palette{item.colorPalette ? ` · ${item.colorPalette}` : ""}
          </p>
          <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#181818] flex gap-[2px]">
            {item.primaryColors.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => handleCopyHex(hex)}
                title={`Copy ${hex}`}
                className="flex-1 min-w-0 group flex flex-col focus:outline-none hover:brightness-110 transition-all"
              >
                <span
                  className="block w-full h-9"
                  style={{ backgroundColor: hex }}
                />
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

      {/* Structured Specs & Tags */}
      {(item.series ||
        item.characterNames.length > 0 ||
        item.artStyle ||
        item.mood ||
        item.tags.length > 0 ||
        item.status === "approved") && (
        <div className="space-y-2.5 text-xs border-t border-white/[0.06] pt-4">
          {item.status === "approved" && (
            <div className="flex justify-between gap-3">
              <span className="text-[#8E8E8E]">Downloads</span>
              <span className="font-mono tabular-nums text-[#EDEDED]">
                {item.downloadCount}
              </span>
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
              <span className="text-[#EDEDED] text-right">
                {item.characterNames.join(", ")}
              </span>
            </div>
          )}
          {item.tags.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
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
          className="inline-flex items-center gap-1.5 text-xs text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
          <span>Original source</span>
        </a>
      )}

      {/* Footer Moderation / Report Actions */}
      <div className="mt-auto pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs">
        {item.status === "approved" ? (
          <button
            type="button"
            onClick={() => setShowReport((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-[#8E8E8E] hover:text-[#EDEDED] transition-colors"
          >
            <Flag className="w-3.5 h-3.5 stroke-[1.5]" />
            <span>Report</span>
          </button>
        ) : (
          <span />
        )}

        {(item.isOwner || isAdmin) && (
          <button
            type="button"
            disabled={busyAction}
            onClick={handleConfirmDelete}
            className="inline-flex items-center gap-1.5 text-[#DF8484] hover:opacity-80 transition-opacity"
          >
            <Trash2 className="w-3.5 h-3.5 stroke-[1.5]" />
            <span>Delete</span>
          </button>
        )}
      </div>

      {showReport && (
        <div className="p-3 rounded-xl bg-[#181818] border border-white/[0.08] space-y-2">
          <select
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value as CommunityReportReason)}
            className="w-full h-8 px-2.5 rounded-lg bg-[#0A0A0A] border border-white/[0.08] text-xs text-[#EDEDED] focus:outline-none"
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
            className="w-full h-8 px-2.5 rounded-lg bg-[#0A0A0A] border border-white/[0.08] text-xs text-[#EDEDED] placeholder-[#5E5E64] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowReport(false)}
              className="h-7 px-3 rounded-full text-xs text-[#8E8E8E] hover:text-[#EDEDED]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={handleSendReport}
              className="h-7 px-3.5 rounded-full bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium hover:bg-white disabled:opacity-50"
            >
              Send report
            </button>
          </div>
        </div>
      )}
    </>
  )

  return (
    <div
      ref={modalRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-50 bg-[#0A0A0A] flex flex-col lg:flex-row outline-none"
      onKeyDown={(e) => {
        switch (e.key) {
          case "Escape":
            if (mobileSheetOpen) setMobileSheetOpen(false)
            else if (zoom > 1) resetZoom()
            else onClose()
            break
          case "ArrowLeft":
            if (hasPrevious && onPrevious) onPrevious()
            break
          case "ArrowRight":
            if (hasNext && onNext) onNext()
            break
          case "ArrowUp":
            handleZoomIn()
            break
          case "ArrowDown":
            handleZoomOut()
            break
        }
      }}
    >
      {/* Left: Darkroom Print Stage */}
      <div className="relative flex-1 min-w-0 min-h-0 flex items-center justify-center overflow-hidden bg-[#0A0A0A]">
        {/* Very subtle ambient tint from thumbnail (no neon/glow) */}
        <div
          className="absolute inset-0 bg-cover bg-center opacity-15 pointer-events-none scale-105"
          style={{
            backgroundImage: `url(${item.thumbUrl})`,
            filter: disableBlur ? "none" : "blur(48px)",
          }}
        />
        <div className="absolute inset-0 bg-[#0A0A0A]/65 pointer-events-none" />

        {/* Stage Top Controls */}
        <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between pointer-events-none">
          <button
            type="button"
            onClick={onClose}
            className="pointer-events-auto inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#0D0D0D]/90 border border-white/10 text-xs font-medium text-[#EDEDED] hover:bg-black/95 transition-colors"
          >
            <ChevronLeft className="w-4 h-4 stroke-[1.5]" />
            <span>Gallery</span>
          </button>

          <div className="flex items-center gap-2 pointer-events-auto">
            {!hdReady && (
              <span className="h-8 px-3 rounded-full bg-[#0D0D0D]/90 border border-white/10 text-[11px] font-mono text-[#8E8E8E] inline-flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>HD</span>
              </span>
            )}

            {/* Desktop focus toggle */}
            <button
              type="button"
              onClick={() => setIsRailHidden((prev) => !prev)}
              aria-label={isRailHidden ? "Show details panel" : "Hide details panel"}
              title={isRailHidden ? "Show details" : "Full-width view"}
              className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#0D0D0D]/90 border border-white/10 text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-black/95 transition-colors"
            >
              {isRailHidden ? (
                <Minimize2 className="w-4 h-4 stroke-[1.5]" />
              ) : (
                <Maximize2 className="w-4 h-4 stroke-[1.5]" />
              )}
            </button>

            {/* Mobile details toggle */}
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#0D0D0D]/90 border border-white/10 text-xs font-medium text-[#EDEDED]"
            >
              <Info className="w-4 h-4 stroke-[1.5]" />
              <span>Details</span>
            </button>
          </div>
        </div>

        {/* Previous / Next Chevrons */}
        {hasPrevious && onPrevious && (
          <button
            type="button"
            onClick={onPrevious}
            aria-label="Previous wallpaper"
            className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#0D0D0D]/85 border border-white/10 text-white/80 hover:text-white hover:border-white/25 hover:bg-white/[0.08] flex items-center justify-center transition-colors shadow-2xl"
          >
            <ChevronLeft className="w-5 h-5 stroke-[1.5]" />
          </button>
        )}
        {hasNext && onNext && (
          <button
            type="button"
            onClick={onNext}
            aria-label="Next wallpaper"
            className="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#0D0D0D]/85 border border-white/10 text-white/80 hover:text-white hover:border-white/25 hover:bg-white/[0.08] flex items-center justify-center transition-colors shadow-2xl"
          >
            <ChevronRight className="w-5 h-5 stroke-[1.5]" />
          </button>
        )}

        {/* Artwork Container */}
        <div
          ref={stageRef}
          onDoubleClick={() => {
            if (zoom > 1) resetZoom()
            else setZoom(2)
          }}
          onMouseDown={(e) => {
            if (zoom <= 1) return
            setIsDragging(true)
            setStartPos({ x: e.clientX, y: e.clientY })
          }}
          onMouseMove={(e) => {
            if (!isDragging || zoom <= 1) return
            const next = constrainPosition(
              position.x + (e.clientX - startPos.x),
              position.y + (e.clientY - startPos.y),
              zoom
            )
            setPosition(next)
            setStartPos({ x: e.clientX, y: e.clientY })
          }}
          onMouseUp={() => setIsDragging(false)}
          onMouseLeave={() => setIsDragging(false)}
          className={`relative z-10 w-full h-full flex items-center justify-center p-6 pt-16 pb-20 lg:p-12 lg:pb-20 select-none ${
            zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"
          }`}
        >
          {/* Cached WebP thumbnail (instant paint) */}
          <img
            src={item.thumbUrl}
            alt={item.title}
            draggable={false}
            style={{
              transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(${zoom})`,
            }}
            className={`max-h-full max-w-full object-contain rounded-lg transition-transform duration-150 ${
              hdReady ? "opacity-0 absolute inset-0 m-auto" : "opacity-100"
            }`}
          />
          {/* Progressive Full Resolution */}
          <img
            src={item.fullUrl}
            alt={item.title}
            draggable={false}
            onLoad={() => setHdReady(true)}
            style={{
              transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(${zoom})`,
            }}
            className={`max-h-full max-w-full object-contain rounded-lg transition-[transform,opacity] duration-200 ${
              hdReady ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          />
        </div>

        {/* Bottom Stage Zoom Bar (plus Download on Mobile / Full-width mode) */}
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 p-1.5 rounded-full bg-[#0D0D0D]/90 border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.6)]">
          <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-white/[0.04]">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= 1}
              aria-label="Zoom out"
              className="w-7 h-7 rounded-full hover:bg-white/10 text-white/60 hover:text-white disabled:opacity-30 flex items-center justify-center transition-colors"
            >
              <Minus className="w-3.5 h-3.5 stroke-[1.5]" />
            </button>
            <button
              type="button"
              onClick={resetZoom}
              title="Reset zoom"
              className="text-xs font-mono tabular-nums text-white/80 hover:text-white min-w-[40px] text-center"
            >
              {zoom.toFixed(1)}×
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= 3}
              aria-label="Zoom in"
              className="w-7 h-7 rounded-full hover:bg-white/10 text-white/60 hover:text-white disabled:opacity-30 flex items-center justify-center transition-colors"
            >
              <Plus className="w-3.5 h-3.5 stroke-[1.5]" />
            </button>
          </div>

          <div className={`${isRailHidden ? "flex" : "flex lg:hidden"} items-center gap-1.5 pl-1.5 border-l border-white/10`}>
            {item.status === "approved" && (
              <button
                type="button"
                onClick={() => onToggleLike(item)}
                className={`h-8 px-3 rounded-full text-xs font-mono tabular-nums inline-flex items-center gap-1.5 transition-colors ${
                  item.likedByMe
                    ? "bg-rose-500/15 text-rose-400"
                    : "text-white/75 hover:text-white hover:bg-white/[0.08]"
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 stroke-[1.5] ${
                    item.likedByMe ? "fill-rose-400 text-rose-400" : ""
                  }`}
                />
                <span>{item.likeCount}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onDownload(item)}
              className="h-8 px-4 rounded-full bg-[#EDEDED] text-black hover:bg-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors active:scale-95"
            >
              <Download className="w-3.5 h-3.5 stroke-[1.5]" />
              <span>Download</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right: Desktop Inspector Rail (cleanly separated, never overlaps artwork) */}
      {!isRailHidden && (
        <aside className="hidden lg:flex w-[360px] xl:w-[390px] shrink-0 bg-[#111112] border-l border-white/[0.08] p-6 overflow-y-auto flex-col gap-5">
          {inspectorBody}
        </aside>
      )}

      {/* Mobile Details Sheet */}
      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/75 flex items-end"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82dvh] rounded-t-2xl bg-[#121212] border-t border-white/[0.1] p-5 overflow-y-auto flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#8E8E8E]">Details</span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close details"
                className="w-8 h-8 rounded-full bg-white/[0.06] border border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] flex items-center justify-center"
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
