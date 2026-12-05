"use client"

import { useEffect, useRef, useState } from "react"

const DEFAULT_NATIVE_AD_KEY = "e22dc164417dd4a67c472980514fdc0f"

interface CachedWidgetEntry {
  element: HTMLDivElement
  scriptLoaded: boolean
  hasContent: boolean
  failed: boolean
}

// Keep one persistent Adsterra native DOM node per unitKey across responsive
// Masonry <-> Grid layout switches or re-renders in the same SPA session.
const widgetCache = new Map<string, CachedWidgetEntry>()

function getOrCreateWidgetEntry(unitKey: string): CachedWidgetEntry {
  const existing = widgetCache.get(unitKey)
  if (existing) return existing

  const element = document.createElement("div")
  element.id = `container-${unitKey}`
  element.className = "wallwidgy-native-ad w-full min-h-[1px]"

  const entry: CachedWidgetEntry = {
    element,
    scriptLoaded: false,
    hasContent: false,
    failed: false,
  }
  widgetCache.set(unitKey, entry)
  return entry
}

interface NativeAdBannerProps {
  unitKey?: string
  mode?: "masonry" | "grid"
  onHide?: () => void
}

export default function NativeAdBanner({
  unitKey = DEFAULT_NATIVE_AD_KEY,
  mode = "masonry",
  onHide,
}: NativeAdBannerProps) {
  const [hasError, setHasError] = useState(false)
  const [hasContent, setHasContent] = useState(false)
  const slotRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const onHideRef = useRef(onHide)

  useEffect(() => {
    onHideRef.current = onHide
  }, [onHide])

  useEffect(() => {
    const slot = slotRef.current
    const host = hostRef.current
    if (!slot || !host) return

    const entry = getOrCreateWidgetEntry(unitKey)

    if (entry.failed) {
      setHasError(true)
      onHideRef.current?.()
      return
    }

    // Attach the persistent Adsterra container element into this slot
    if (entry.element.parentNode !== slot) {
      slot.innerHTML = ""
      slot.appendChild(entry.element)
    }

    const syncHasContent = () => {
      const container = entry.element
      const injected = Boolean(
        container.querySelector("img, iframe, a") || container.scrollHeight > 20
      )
      if (container.childElementCount > 0 && injected) {
        entry.hasContent = true
        setHasContent(true)
      }
    }

    if (entry.hasContent) {
      setHasContent(true)
    } else {
      syncHasContent()
    }

    const observer = new MutationObserver(syncHasContent)
    observer.observe(entry.element, { childList: true, subtree: true })

    let timer: number | undefined
    let emptyTimeout: number | undefined

    const scheduleEmptyCollapse = () => {
      emptyTimeout = window.setTimeout(() => {
        if (!entry.hasContent) {
          entry.failed = true
          setHasError(true)
          onHideRef.current?.()
        }
      }, 6000)
    }

    if (!entry.scriptLoaded) {
      // Defer 1 tick so React Strict Mode cancels the first simulated mount cleanly
      timer = window.setTimeout(() => {
        if (entry.scriptLoaded) return
        entry.scriptLoaded = true

        const script = document.createElement("script")
        script.async = true
        script.setAttribute("fetchpriority", "high")
        script.setAttribute("data-cfasync", "false")
        script.src = `https://bellnewyork.org/21/${unitKey}`
        script.onload = () => {
          window.setTimeout(syncHasContent, 250)
          window.setTimeout(syncHasContent, 1000)
          window.setTimeout(syncHasContent, 2500)
          scheduleEmptyCollapse()
        }
        script.onerror = () => {
          entry.failed = true
          setHasError(true)
          onHideRef.current?.()
        }
        document.body.appendChild(script)
      }, 0)
    } else if (!entry.hasContent) {
      scheduleEmptyCollapse()
    }

    return () => {
      if (timer) window.clearTimeout(timer)
      if (emptyTimeout) window.clearTimeout(emptyTimeout)
      observer.disconnect()
      // Detach cleanly without destroying Adsterra's injected DOM
      if (entry.element.parentNode === slot) {
        slot.removeChild(entry.element)
      }
    }
  }, [unitKey])

  if (hasError) {
    return null
  }

  return (
    <div
      aria-label="Sponsored pin"
      data-ad-mode={mode}
      className={mode === "masonry" ? "mb-4 sm:mb-6" : undefined}
    >
      <div
        ref={hostRef}
        className={`group relative overflow-hidden rounded-2xl bg-[#141414] border border-white/[0.08] hover:border-white/20 transition-all duration-300 hover:scale-[1.02] hover:shadow-2xl hover:shadow-black/30 font-sans ${
          hasContent
            ? ""
            : mode === "grid"
              ? "aspect-[3/2]"
              : "aspect-[3/4]"
        }`}
      >
        {/* Pinterest-style Sponsored pill matching wallpaper card badge */}
        <div className="absolute top-3 left-3 z-20 pointer-events-none">
          <span className="inline-flex items-center bg-black/60 backdrop-blur-md text-white/90 border border-white/10 px-2.5 py-1 rounded-full text-xs font-medium shadow-sm">
            Sponsored
          </span>
        </div>

        <div ref={slotRef} className="w-full" />
      </div>
    </div>
  )
}
