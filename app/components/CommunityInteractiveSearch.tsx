"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ChevronRight,
  Download,
  Grid2X2,
  Heart,
  LayoutList,
  Monitor,
  Search,
  SlidersHorizontal,
  Smartphone,
  X,
} from "lucide-react"
import { useBackHandler } from "@/hooks/use-back-handler"
import {
  COMMUNITY_CATEGORIES,
  type CommunitySubmissionDTO,
} from "@/lib/community-client"

interface CommunityInteractiveSearchProps {
  isOpen: boolean
  initialItems: CommunitySubmissionDTO[]
  onClose: () => void
  onSelect: (item: CommunitySubmissionDTO, list: CommunitySubmissionDTO[]) => void
  onToggleLike: (item: CommunitySubmissionDTO, e?: React.MouseEvent) => Promise<void> | void
  onDownload: (item: CommunitySubmissionDTO) => Promise<void> | void
}

function matchesLocally(
  item: CommunitySubmissionDTO,
  query: string,
  orientation: "All" | "Mobile" | "Desktop",
  category: string
): boolean {
  if (orientation !== "All" && item.orientation !== orientation) return false
  if (category !== "All" && item.category.toLowerCase() !== category.toLowerCase()) return false
  const trimmed = query.trim().toLowerCase()
  if (!trimmed) return true
  const terms = trimmed.split(/\s+/).filter(Boolean)
  const haystack = [
    item.title,
    item.category,
    item.orientation,
    item.series || "",
    item.artStyle || "",
    item.mood || "",
    item.description || "",
    item.author.name,
    item.author.handle || "",
    ...item.tags,
    ...item.characterNames,
    ...item.primaryColors,
  ]
    .join(" ")
    .toLowerCase()
  return terms.every((t) => haystack.includes(t))
}

export default function CommunityInteractiveSearch({
  isOpen,
  initialItems,
  onClose,
  onSelect,
  onToggleLike,
  onDownload,
}: CommunityInteractiveSearchProps) {
  const [query, setQuery] = useState("")
  const [orientation, setOrientation] = useState<"All" | "Mobile" | "Desktop">("All")
  const [category, setCategory] = useState<string>("All")
  const [viewMode, setViewMode] = useState<"list" | "grid">("list")
  const [showFilters, setShowFilters] = useState(true)
  const [serverItems, setServerItems] = useState<CommunitySubmissionDTO[] | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(-1)

  const inputRef = useRef<HTMLInputElement>(null)
  const listContainerRef = useRef<HTMLDivElement>(null)

  useBackHandler({
    isActive: isOpen,
    onBack: onClose,
    priority: 1,
  })

  useEffect(() => {
    if (!isOpen) return
    const timer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 50)
    return () => window.clearTimeout(timer)
  }, [isOpen])

  // Debounced server query so searches cover entries beyond the currently loaded page
  useEffect(() => {
    if (!isOpen) return
    const controller = new AbortController()
    const delay = query.trim() ? 180 : 0

    const timer = window.setTimeout(async () => {
      setIsLoading(true)
      try {
        const params = new URLSearchParams()
        if (category !== "All") params.set("category", category)
        if (orientation !== "All") params.set("orientation", orientation)
        if (query.trim()) params.set("q", query.trim())
        params.set("sort", "newest")
        params.set("limit", "60")

        const res = await fetch(`/api/community?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        })
        if (!res.ok) return
        const data = (await res.json()) as { items?: CommunitySubmissionDTO[] }
        setServerItems(Array.isArray(data.items) ? data.items : [])
        setSelectedIndex(-1)
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          setServerItems(null)
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }, delay)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [isOpen, query, orientation, category])

  // Sync like toggles reflected in parent initialItems into serverItems too
  useEffect(() => {
    if (!serverItems || initialItems.length === 0) return
    const byId = new Map(initialItems.map((it) => [it.id, it]))
    let changed = false
    const patched = serverItems.map((row) => {
      const latest = byId.get(row.id)
      if (
        latest &&
        (latest.likedByMe !== row.likedByMe ||
          latest.likeCount !== row.likeCount ||
          latest.downloadCount !== row.downloadCount)
      ) {
        changed = true
        return {
          ...row,
          likedByMe: latest.likedByMe,
          likeCount: latest.likeCount,
          downloadCount: latest.downloadCount,
        }
      }
      return row
    })
    if (changed) setServerItems(patched)
  }, [initialItems, serverItems])

  const localFallback = useMemo(
    () => initialItems.filter((item) => matchesLocally(item, query, orientation, category)),
    [initialItems, query, orientation, category]
  )

  const results = serverItems ?? localFallback

  const counts = useMemo(() => {
    const source = initialItems.length > 0 ? initialItems : results
    let desktop = 0
    for (const it of source) {
      if (it.orientation === "Desktop") desktop++
    }
    return {
      all: source.length,
      desktop,
      mobile: source.length - desktop,
    }
  }, [initialItems, results])

  const handleClear = useCallback(() => {
    setQuery("")
    setCategory("All")
    inputRef.current?.focus()
  }, [])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault()
      if (query || category !== "All") {
        setQuery("")
        setCategory("All")
      } else {
        onClose()
      }
      return
    }

    if (results.length === 0) return

    if (e.key === "ArrowDown") {
      e.preventDefault()
      setSelectedIndex((prev) => {
        const next = prev + 1 >= results.length ? 0 : prev + 1
        const el = listContainerRef.current?.querySelector(`[data-index="${next}"]`)
        el?.scrollIntoView({ block: "nearest", behavior: "smooth" })
        return next
      })
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setSelectedIndex((prev) => {
        const next = prev - 1 < 0 ? results.length - 1 : prev - 1
        const el = listContainerRef.current?.querySelector(`[data-index="${next}"]`)
        el?.scrollIntoView({ block: "nearest", behavior: "smooth" })
        return next
      })
    } else if (e.key === "Enter") {
      e.preventDefault()
      const picked = selectedIndex >= 0 ? results[selectedIndex] : results[0]
      if (picked) onSelect(picked, results)
    }
  }

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-[8vh] sm:pt-[10vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search community wallpapers"
    >
      <div
        className="w-full max-w-2xl md:max-w-3xl lg:max-w-[860px] bg-[#0F0F0F]/95 backdrop-blur-2xl rounded-3xl border border-white/[0.08] shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col text-[#EDEDED] antialiased animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Interactive Search Bar Capsule */}
        <div className="h-16 px-4 sm:px-5 flex items-center gap-3 border-b border-white/[0.08] relative">
          <Search className="w-5 h-5 text-[#8E8E8E] shrink-0" />

          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search community..."
            className="flex-1 bg-transparent text-[#EDEDED] text-[15px] sm:text-base placeholder-[#6E6E6E] outline-none font-normal font-sans tracking-tight"
            autoComplete="off"
            spellCheck={false}
          />

          <div className="flex items-center gap-1.5 shrink-0 text-[#8E8E8E]">
            {(query || category !== "All") && (
              <button
                type="button"
                onClick={handleClear}
                className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-[#EDEDED] transition-colors"
                title="Clear search"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              className={`p-1.5 rounded-lg transition-colors ${
                showFilters
                  ? "bg-white/[0.08] text-[#EDEDED]"
                  : "hover:bg-white/[0.08] hover:text-[#EDEDED]"
              }`}
              title="Toggle filters"
              aria-label="Toggle filters"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setViewMode(viewMode === "list" ? "grid" : "list")}
              className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-[#EDEDED] transition-colors hidden sm:flex"
              title={viewMode === "list" ? "Switch to grid view" : "Switch to list view"}
              aria-label="Toggle view mode"
            >
              {viewMode === "list" ? (
                <Grid2X2 className="w-4 h-4" />
              ) : (
                <LayoutList className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-[#EDEDED] transition-colors ml-1"
              title="Close search"
              aria-label="Close search"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Pills Row */}
        {showFilters && (
          <div className="px-4 sm:px-5 py-3 flex items-center gap-2 overflow-x-auto border-b border-white/[0.05] scrollbar-none select-none bg-black/20">
            <button
              type="button"
              onClick={() => {
                setOrientation("All")
                setCategory("All")
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 shrink-0 ${
                orientation === "All" && category === "All"
                  ? "bg-[#EDEDED] text-black shadow-xs"
                  : "bg-white/[0.04] hover:bg-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] border border-white/[0.06]"
              }`}
            >
              <span>All</span>
              {counts.all > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    orientation === "All" && category === "All"
                      ? "bg-black/15 text-black"
                      : "bg-white/[0.08] text-white/50"
                  }`}
                >
                  {counts.all}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setOrientation(orientation === "Desktop" ? "All" : "Desktop")}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 shrink-0 ${
                orientation === "Desktop"
                  ? "bg-[#EDEDED] text-black shadow-xs"
                  : "bg-white/[0.04] hover:bg-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] border border-white/[0.06]"
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Desktop</span>
              {counts.desktop > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    orientation === "Desktop"
                      ? "bg-black/15 text-black"
                      : "bg-white/[0.08] text-white/50"
                  }`}
                >
                  {counts.desktop}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setOrientation(orientation === "Mobile" ? "All" : "Mobile")}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 shrink-0 ${
                orientation === "Mobile"
                  ? "bg-[#EDEDED] text-black shadow-xs"
                  : "bg-white/[0.04] hover:bg-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] border border-white/[0.06]"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile</span>
              {counts.mobile > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    orientation === "Mobile"
                      ? "bg-black/15 text-black"
                      : "bg-white/[0.08] text-white/50"
                  }`}
                >
                  {counts.mobile}
                </span>
              )}
            </button>

            {COMMUNITY_CATEGORIES.map((cat) => {
              const isSelected = category === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(isSelected ? "All" : cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 ${
                    isSelected
                      ? "bg-[#EDEDED] text-black shadow-xs"
                      : "bg-white/[0.04] hover:bg-white/[0.08] text-[#8E8E8E] hover:text-[#EDEDED] border border-white/[0.06]"
                  }`}
                >
                  {cat}
                </button>
              )
            })}
          </div>
        )}

        {/* Results Viewport */}
        <div
          ref={listContainerRef}
          className="max-h-[50vh] sm:max-h-[58vh] overflow-y-auto custom-scrollbar p-3 space-y-1 focus:outline-none"
          tabIndex={-1}
        >
          {isLoading && results.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#8E8E8E]">
              <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" />
              <span className="text-xs">Searching community...</span>
            </div>
          ) : results.length > 0 ? (
            <>
              <div className="px-3 pt-1.5 pb-2 flex items-center justify-between text-[11px] font-mono tracking-wider uppercase text-[#737373]">
                <span>Community</span>
                <span>{results.length} found</span>
              </div>

              {viewMode === "list" ? (
                <div className="space-y-1">
                  {results.map((item, index) => {
                    const isHighlighted = selectedIndex === index
                    return (
                      <div
                        key={item.id}
                        data-index={index}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelect(item, results)}
                        onMouseEnter={() => setSelectedIndex(index)}
                        className={`group flex items-center justify-between p-2 sm:p-2.5 rounded-2xl transition-all duration-150 cursor-pointer border ${
                          isHighlighted
                            ? "bg-white/[0.08] border-white/[0.12]"
                            : "hover:bg-white/[0.05] border-transparent hover:border-white/[0.06]"
                        }`}
                      >
                        <div className="flex items-center min-w-0 flex-1">
                          <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-white/5 border border-white/10 shrink-0">
                            <img
                              src={item.thumbUrl}
                              alt={item.title}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                            />
                          </div>

                          <div className="ml-3 min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-[#EDEDED] truncate">
                                {item.title}
                              </span>
                              <span
                                className={`text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 border ${
                                  item.orientation === "Desktop"
                                    ? "bg-sky-500/10 text-sky-300 border-sky-500/20"
                                    : "bg-emerald-500/10 text-emerald-300 border-emerald-500/20"
                                }`}
                              >
                                {item.orientation}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-[#8E8E8E] mt-0.5 truncate">
                              <span>
                                {item.width}×{item.height} · {item.category} · {item.author.name}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0 ml-2">
                          {item.status === "approved" && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                void onToggleLike(item, e)
                              }}
                              className={`p-2 rounded-xl transition-colors ${
                                item.likedByMe
                                  ? "text-rose-400 bg-rose-500/10"
                                  : "text-[#8E8E8E] hover:text-white hover:bg-white/10"
                              }`}
                              title={item.likedByMe ? "Unlike" : "Like"}
                              aria-label={item.likedByMe ? "Unlike" : "Like"}
                            >
                              <Heart className={`w-3.5 h-3.5 ${item.likedByMe ? "fill-current" : ""}`} />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              void onDownload(item)
                            }}
                            className="p-2 rounded-xl text-[#8E8E8E] hover:text-white hover:bg-white/10 transition-colors"
                            title="Download wallpaper"
                            aria-label="Download wallpaper"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onSelect(item, results)
                            }}
                            className="w-8 h-8 rounded-xl bg-white/[0.08] group-hover:bg-white/[0.18] text-[#EDEDED] flex items-center justify-center transition-colors shadow-xs ml-1"
                            title="Open preview"
                            aria-label="Open preview"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-1">
                  {results.map((item, index) => {
                    const isHighlighted = selectedIndex === index
                    return (
                      <div
                        key={item.id}
                        data-index={index}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelect(item, results)}
                        onMouseEnter={() => setSelectedIndex(index)}
                        className={`group relative rounded-2xl overflow-hidden aspect-[9/14] bg-white/5 border transition-all duration-200 cursor-pointer ${
                          isHighlighted
                            ? "border-white/40 ring-1 ring-white/20"
                            : "border-white/[0.08] hover:border-white/25"
                        }`}
                      >
                        <img
                          src={item.thumbUrl}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
                        <div className="absolute top-2 left-2 right-2 flex justify-between items-center z-10">
                          <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-white/80">
                            {item.orientation}
                          </span>
                        </div>
                        <div className="absolute bottom-2.5 left-2.5 right-2.5 z-10">
                          <p className="text-xs font-medium text-white truncate">{item.title}</p>
                          <p className="text-[10px] text-white/65 truncate">{item.author.name}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-center px-4">
              <p className="text-sm font-medium text-[#EDEDED]">No matches found</p>
              <p className="text-xs text-[#8E8E8E]">
                Try another keyword, category, or orientation.
              </p>
              {(query || category !== "All" || orientation !== "All") && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("")
                    setCategory("All")
                    setOrientation("All")
                  }}
                  className="mt-2 h-8 px-3.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-[#EDEDED] transition-colors"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
