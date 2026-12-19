"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import Masonry from "react-masonry-css"
import { resolveResponsiveLayoutMode, type GridLayoutMode } from "@/lib/ui-state-helpers"

export const DEFAULT_MASONRY_BREAKPOINTS: Record<string, number> = {
  default: 4,
  "1400": 3,
  "1100": 2,
  "700": 1,
}

export function useResponsiveGridLayout(initialMode: GridLayoutMode = "masonry") {
  const [layoutMode, setLayoutMode] = useState<GridLayoutMode>(initialMode)
  const layoutModeRef = useRef<GridLayoutMode>(initialMode)
  layoutModeRef.current = layoutMode
  const hasManualLayoutRef = useRef(false)
  const lastViewportWidthRef = useRef<number | null>(null)
  const [isMobileDevice, setIsMobileDevice] = useState(false)

  const handleLayoutChange = useCallback((mode: GridLayoutMode) => {
    hasManualLayoutRef.current = true
    setLayoutMode(mode)
  }, [])

  useEffect(() => {
    let rafId = 0
    const checkDeviceType = () => {
      rafId = 0
      const width = window.innerWidth
      const result = resolveResponsiveLayoutMode({
        prevWidth: lastViewportWidthRef.current,
        nextWidth: width,
        currentLayout: layoutModeRef.current,
        hasManualOverride: hasManualLayoutRef.current,
      })
      if (!result.shouldUpdate) return

      lastViewportWidthRef.current = width
      setIsMobileDevice((prev) => (prev === result.isMobile ? prev : result.isMobile))
      setLayoutMode((prev) => (prev === result.layoutMode ? prev : result.layoutMode))
    }

    const scheduleResize = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(checkDeviceType)
    }

    checkDeviceType()
    window.addEventListener("resize", scheduleResize, { passive: true })
    return () => {
      window.removeEventListener("resize", scheduleResize)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [])

  return {
    layoutMode,
    setLayoutMode,
    hasManualLayoutRef,
    isMobileDevice,
    handleLayoutChange,
  }
}

export function LayoutModePill({
  layoutMode,
  onChange,
  compact = false,
}: {
  layoutMode: GridLayoutMode
  onChange: (mode: GridLayoutMode) => void
  compact?: boolean
}) {
  return (
    <div
      className={`inline-flex items-center gap-0.5 bg-white/[0.04] rounded-full border border-white/[0.08] ${
        compact ? "p-0.5" : "p-1"
      }`}
    >
      <button
        type="button"
        onClick={() => onChange("masonry")}
        className={`rounded-full font-medium transition-all ${
          compact ? "px-2.5 py-1 text-[10px]" : "px-3 py-1 text-xs"
        } ${
          layoutMode === "masonry"
            ? "bg-[#EDEDED] text-black shadow-xs"
            : "text-[#8E8E8E] hover:text-[#EDEDED]"
        }`}
        title="Masonry layout"
      >
        Masonry
      </button>
      <button
        type="button"
        onClick={() => onChange("grid")}
        className={`rounded-full font-medium transition-all ${
          compact ? "px-2.5 py-1 text-[10px]" : "px-3 py-1 text-xs"
        } ${
          layoutMode === "grid"
            ? "bg-[#EDEDED] text-black shadow-xs"
            : "text-[#8E8E8E] hover:text-[#EDEDED]"
        }`}
        title="Grid layout"
      >
        Grid
      </button>
    </div>
  )
}

export function MasonryOrGrid({
  layoutMode,
  breakpointCols = DEFAULT_MASONRY_BREAKPOINTS,
  gridClassName = "grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4",
  masonryClassName = "my-masonry-grid",
  children,
}: {
  layoutMode: GridLayoutMode
  breakpointCols?: Record<string, number>
  gridClassName?: string
  masonryClassName?: string
  children: React.ReactNode
}) {
  if (layoutMode === "masonry") {
    return (
      <Masonry
        breakpointCols={breakpointCols}
        className={masonryClassName}
        columnClassName="my-masonry-grid_column"
      >
        {children}
      </Masonry>
    )
  }

  return <div className={gridClassName}>{children}</div>
}
