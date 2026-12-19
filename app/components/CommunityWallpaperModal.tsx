"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Flag,
  Heart,
  Info,
  Loader2,
  Maximize2,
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
  const containerRef = useRef<HTMLDivElement>(null)
  const dragDistanceRef = useRef(0)
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null)

  const [disableBlur, setDisableBlur] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [startPos, setStartPos] = useState({ x: 0, y: 0 })
  const [hdReady, setHdReady] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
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
      modalRef.current?.focus()
    }
  }, [isOpen])

  const handleZoomIn = useCallback(() => {
    setZoom((prev) => Math.min(prev + 0.5, 3))
    setPosition({ x: 0, y: 0 })
  }, [])

  const handleZoomOut = useCallback(() => {
    setZoom((prev) => Math.max(prev - 0.5, 1))
    setPosition({ x: 0, y: 0 })
  }, [])

  if (!isOpen || !item) return null

  const constrainPosition = (x: number, y: number, currentZoom: number) => {
    const container = containerRef.current
    if (!container) return { x: 0, y: 0 }
    const rect = container.getBoundingClientRect()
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

  return (
    <div
      ref={modalRef}
      tabIndex={-1}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/95 ${
        disableBlur ? "" : "backdrop-blur-sm"
      } outline-none`}
      onPointerDown={(e) => {
        pointerDownPosRef.current = { x: e.clientX, y: e.clientY }
        dragDistanceRef.current = 0
      }}
      onPointerUp={(e) => {
        if (pointerDownPosRef.current) {
          const dx = Math.abs(e.clientX - pointerDownPosRef.current.x)
          const dy = Math.abs(e.clientY - pointerDownPosRef.current.y)
          dragDistanceRef.current = Math.sqrt(dx * dx + dy * dy)
        }
      }}
      onClick={(e) => {
        if (dragDistanceRef.current > 6) return
        if (e.target === e.currentTarget) onClose()
      }}
      onKeyDown={(e) => {
        switch (e.key) {
          case "Escape":
            if (showDetails) setShowDetails(false)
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
      {/* Blurred backdrop matching WallpaperModal */}
      <div
        className="fixed inset-0 bg-cover bg-center bg-no-repeat opacity-30 pointer-events-none"
        style={{
          backgroundImage: `url(${item.thumbUrl})`,
          filter: disableBlur ? "none" : "blur(20px)",
        }}
      />
      <div
        className={`fixed inset-0 bg-black/70 ${disableBlur ? "" : "backdrop-blur-2xl"}`}
        onClick={(e) => {
          if (dragDistanceRef.current > 6) return
          if (e.target === e.currentTarget) onClose()
        }}
      />

      {/* Top-right Controls */}
      <div className="fixed top-4 right-4 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setShowDetails((prev) => !prev)}
          aria-label="Details"
          className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
            showDetails
              ? "bg-[#EDEDED] text-[#0A0A0A] border-[#EDEDED]"
              : "bg-[#121212]/90 border-white/[0.1] text-[#EDEDED] hover:bg-[#1A1A1A]"
          }`}
        >
          <Info className="w-4 h-4 stroke-[1.5]" />
          <span className="hidden sm:inline">Details</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-9 h-9 rounded-lg bg-[#121212]/90 border border-white/[0.1] text-[#8E8E8E] hover:text-[#EDEDED] flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4 stroke-[1.5]" />
        </button>
      </div>

      {/* Previous / Next Chevrons */}
      {hasPrevious && onPrevious && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onPrevious()
          }}
          aria-label="Previous wallpaper"
          className="fixed left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#121212]/80 border border-white/[0.1] text-[#EDEDED] hover:bg-[#1A1A1A] flex items-center justify-center transition-colors"
        >
          <ChevronLeft className="w-5 h-5 stroke-[1.5]" />
        </button>
      )}
      {hasNext && onNext && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onNext()
          }}
          aria-label="Next wallpaper"
          className="fixed right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#121212]/80 border border-white/[0.1] text-[#EDEDED] hover:bg-[#1A1A1A] flex items-center justify-center transition-colors"
        >
          <ChevronRight className="w-5 h-5 stroke-[1.5]" />
        </button>
      )}

      {/* Main Progressive Canvas + Side Drawer */}
      <div
        className="relative z-10 flex items-center justify-center w-full h-full p-4 sm:p-10 pointer-events-none"
        onClick={(e) => {
          if (e.target === e.currentTarget && dragDistanceRef.current <= 6) onClose()
        }}
      >
        <div
          ref={containerRef}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={() => {
            setZoom((prev) => (prev > 1 ? 1 : 2))
            setPosition({ x: 0, y: 0 })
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
          className={`relative pointer-events-auto max-w-[90vw] max-h-[82vh] flex items-center justify-center overflow-hidden rounded-xl ${
            zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"
          }`}
        >
          {/* Cached WebP thumbnail layer (instant display) */}
          <img
            src={item.thumbUrl}
            alt={item.title}
            draggable={false}
            style={{
              transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(${zoom})`,
            }}
            className={`max-h-[80vh] max-w-[88vw] object-contain rounded-xl select-none transition-transform duration-150 ${
              hdReady ? "opacity-0 absolute inset-0 m-auto" : "opacity-100"
            }`}
          />

          {/* Progressive Full-Resolution Image */}
          <img
            src={item.fullUrl}
            alt={item.title}
            draggable={false}
            onLoad={() => setHdReady(true)}
            style={{
              transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(${zoom})`,
            }}
            className={`max-h-[80vh] max-w-[88vw] object-contain rounded-xl select-none transition-[transform,opacity] duration-200 ${
              hdReady ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          />

          {!hdReady && (
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/70 border border-white/[0.1] text-[11px] font-mono text-[#EDEDED] inline-flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Loading full</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Floating Control Bar matching WallpaperModal */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#121212]/95 border border-white/[0.1] max-w-[94vw] overflow-x-auto"
      >
        <div className="hidden sm:flex items-center gap-2 pr-2 border-r border-white/[0.08]">
          <span className="text-xs font-medium text-[#EDEDED] max-w-[160px] truncate">
            {item.title}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-[#8E8E8E]">
            {item.width}×{item.height}
          </span>
        </div>

        <button
          type="button"
          onClick={handleZoomOut}
          disabled={zoom <= 1}
          aria-label="Zoom out"
          className="w-8 h-8 rounded-lg hover:bg-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] disabled:opacity-35 flex items-center justify-center"
        >
          <Minus className="w-4 h-4 stroke-[1.5]" />
        </button>
        <span className="text-[11px] font-mono tabular-nums text-[#8E8E8E] min-w-[34px] text-center">
          {zoom.toFixed(1)}×
        </span>
        <button
          type="button"
          onClick={handleZoomIn}
          disabled={zoom >= 3}
          aria-label="Zoom in"
          className="w-8 h-8 rounded-lg hover:bg-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] disabled:opacity-35 flex items-center justify-center"
        >
          <Plus className="w-4 h-4 stroke-[1.5]" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom((prev) => (prev > 1 ? 1 : 2))
            setPosition({ x: 0, y: 0 })
          }}
          aria-label="Toggle fit"
          className="w-8 h-8 rounded-lg hover:bg-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] flex items-center justify-center"
        >
          <Maximize2 className="w-4 h-4 stroke-[1.5]" />
        </button>

        {item.status === "approved" && (
          <button
            type="button"
            onClick={() => onToggleLike(item)}
            className={`h-8 px-3 rounded-lg border text-xs font-mono tabular-nums inline-flex items-center gap-1.5 transition-colors ${
              item.likedByMe
                ? "bg-[#222224] border-white/[0.2] text-[#EDEDED]"
                : "bg-[#181818] border-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED]"
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 stroke-[1.5] ${
                item.likedByMe ? "fill-[#EDEDED] text-[#EDEDED]" : ""
              }`}
            />
            <span>{item.likeCount}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onDownload(item)}
          className="h-8 px-3.5 rounded-lg bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
        >
          <Download className="w-3.5 h-3.5 stroke-[1.5]" />
          <span>Download</span>
        </button>
      </div>

      {/* Expandable Details & Community Actions Drawer */}
      {showDetails && (
        <aside
          onClick={(e) => e.stopPropagation()}
          className="fixed top-16 right-4 bottom-20 z-30 w-[330px] max-w-[calc(100vw-2rem)] rounded-2xl bg-[#121212]/95 border border-white/[0.1] p-5 overflow-y-auto flex flex-col gap-4"
        >
          <div>
            <p className="text-xs font-mono tabular-nums text-[#8E8E8E]">
              {item.category} · {item.orientation} · {item.width}×{item.height}
            </p>
            <h2 className="text-base font-medium text-[#EDEDED] mt-1">{item.title}</h2>
            {item.description && (
              <p className="text-xs text-[#8E8E8E] mt-1.5 leading-relaxed">{item.description}</p>
            )}
          </div>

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

          {item.primaryColors.length > 0 && (
            <div>
              <p className="text-xs text-[#8E8E8E] mb-2">
                Palette{item.colorPalette ? ` · ${item.colorPalette}` : ""}
              </p>
              <div className="flex items-center gap-1.5 flex-wrap">
                {item.primaryColors.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => handleCopyHex(hex)}
                    className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md bg-[#181818] border border-white/[0.08] hover:border-white/[0.2] text-[11px] font-mono text-[#EDEDED]"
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

          {(item.series ||
            item.characterNames.length > 0 ||
            item.artStyle ||
            item.mood ||
            item.tags.length > 0) && (
            <div className="space-y-2 text-xs border-t border-white/[0.06] pt-3">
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
                  <span className="text-[#8E8E8E]">Characters</span>
                  <span className="text-[#EDEDED] text-right">{item.characterNames.join(", ")}</span>
                </div>
              )}
              {item.tags.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
                  {item.tags.map((tag) => (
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

          {item.sourceUrl && (
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-[#8E8E8E] hover:text-[#EDEDED]"
            >
              <ExternalLink className="w-3.5 h-3.5 stroke-[1.5]" />
              <span>Original source</span>
            </a>
          )}

          <div className="mt-auto pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs">
            {item.status === "approved" ? (
              <button
                type="button"
                onClick={() => setShowReport((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-[#8E8E8E] hover:text-[#EDEDED]"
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
                className="inline-flex items-center gap-1.5 text-[#DF8484] hover:opacity-80"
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
                  className="h-7 px-2.5 rounded-lg text-xs text-[#8E8E8E] hover:text-[#EDEDED]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleSendReport}
                  className="h-7 px-3 rounded-lg bg-[#EDEDED] text-[#0A0A0A] text-xs font-medium hover:bg-white disabled:opacity-50"
                >
                  Send report
                </button>
              </div>
            </div>
          )}
        </aside>
      )}
    </div>
  )
}
