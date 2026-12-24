"use client"

import { useEffect, useRef, useState } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import useEmblaCarousel from "embla-carousel-react"
import { ChevronLeft, ChevronRight, X } from "lucide-react"
import { useBackHandler } from "@/hooks/use-back-handler"

const screens = [
  { id: "home", title: "Curated\nwallpapers", color: "#c5eac0" },
  { id: "autorotate", title: "Automatic\nrotation", color: "#c0d8fa" },
  { id: "community", title: "Community\ngallery", color: "#ffcfb5" },
  { id: "favorites", title: "Your saved\nfavorites", color: "#e1d1fb" },
  { id: "details", title: "Wallpaper\npalettes", color: "#f9e5a7" },
  { id: "search", title: "Search by\nimage or text", color: "#bde5d9" },
  { id: "icons", title: "Adaptive\napp icons", color: "#d0d4f9" },
  { id: "tags", title: "Browse\nby tag", color: "#f4d1d4" },
  { id: "profile", title: "Synced\nsetups", color: "#c0d8fa" },
  { id: "updater", title: "In-app\nupdates", color: "#c5eac0" },
]

const motion = { "(prefers-reduced-motion: reduce)": { duration: 0 } }
const arrow = "absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-[#252525] text-white shadow-lg ring-1 ring-white/10 hover:bg-[#393939]"

function FullscreenGallery({ start, restoreFocus }: { start: number, restoreFocus: () => void }) {
  const [ref, api] = useEmblaCarousel({ startIndex: start, loop: true, breakpoints: motion })
  const [selected, setSelected] = useState(start)

  useEffect(() => {
    if (!api) return
    const update = () => setSelected(api.selectedScrollSnap())
    api.on("select", update)
    return () => { api.off("select", update) }
  }, [api])

  return (
    <Dialog.Content
      className="fixed inset-0 z-[1001] flex flex-col items-center justify-center bg-black/95 font-aspekta text-white"
      aria-describedby={undefined}
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        restoreFocus()
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") api?.scrollPrev()
        if (event.key === "ArrowRight") api?.scrollNext()
      }}
    >
      <Dialog.Close aria-label="Close screenshot" className="absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-full bg-[#252525] hover:bg-[#333]">
        <X size={20} />
      </Dialog.Close>
      <div ref={ref} className="w-full overflow-hidden">
        <div className="flex touch-pan-y">
          {screens.map(({ id, title }, index) => (
            <div key={id} className="flex min-w-0 flex-[0_0_100%] justify-center">
              <img
                src={`/android/v2-${id}.jpg`} alt={title} draggable={false}
                loading={index === selected ? "eager" : "lazy"}
                className="h-[calc(100dvh-8rem)] max-w-[94vw] rounded-2xl object-contain"
              />
            </div>
          ))}
        </div>
      </div>
      <div className="absolute bottom-2 flex h-12 w-full items-center justify-center gap-2">
        <button aria-label="Previous screenshot" className="p-3" onClick={() => api?.scrollPrev()}><ChevronLeft /></button>
        <Dialog.Title aria-live="polite" className="text-center text-sm">
          {screens[selected].title} <span className="ml-2 tabular-nums text-white/60">{selected + 1} / {screens.length}</span>
        </Dialog.Title>
        <button aria-label="Next screenshot" className="p-3" onClick={() => api?.scrollNext()}><ChevronRight /></button>
      </div>
    </Dialog.Content>
  )
}

export default function ScreenshotGallery() {
  const [ref, api] = useEmblaCarousel({ align: "start", slidesToScroll: "auto", breakpoints: motion })
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(true)
  const [active, setActive] = useState<number | null>(null)
  const opener = useRef<HTMLButtonElement>(null)
  useBackHandler({ isActive: active !== null, onBack: () => setActive(null), priority: 100 })

  useEffect(() => {
    if (!api) return
    const update = () => {
      setCanPrev(api.canScrollPrev())
      setCanNext(api.canScrollNext())
    }
    update()
    api.on("select", update).on("reInit", update)
    return () => { api.off("select", update).off("reInit", update) }
  }, [api])

  return (
    <section id="preview" aria-label="App screenshots" className="relative scroll-mt-24">
      <Dialog.Root open={active !== null} onOpenChange={(open) => { if (!open) setActive(null) }}>
        <div ref={ref} className="overflow-clip rounded-2xl">
          <div className="-ml-3 flex touch-pan-y sm:-ml-4">
            {screens.map(({ id, title, color }, index) => (
              <div key={id} className="min-w-0 flex-[0_0_44%] pl-3 sm:basis-1/3 sm:pl-4 md:basis-1/4 lg:basis-1/5">
                <button
                  aria-label={`Enlarge ${title} screenshot`}
                  aria-haspopup="dialog"
                  onClick={(event) => {
                    opener.current = event.currentTarget
                    setActive(index)
                  }}
                  className="group relative block aspect-[9/16] w-full cursor-zoom-in overflow-hidden rounded-2xl text-[#151515] focus-visible:outline focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-black [container-type:inline-size]"
                  style={{ backgroundColor: color }}
                >
                  <span className="absolute inset-x-0 top-[7%] whitespace-pre-line text-[11cqw] font-semibold leading-[1.08] tracking-[-0.04em]">{title}</span>
                  <img
                    src={`/android/v2-${id}.webp`} alt="" width={432} height={960} draggable={false}
                    loading={index < 5 ? "eager" : "lazy"}
                    className={`absolute left-[10%] top-[27%] w-[80%] rounded-[15%/7%] border-[1.6cqw] border-[#171717] shadow-xl motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:-translate-y-1 ${id === "details" ? "h-[83%] object-cover object-bottom" : ""}`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[1000] bg-black/90" />
          {active !== null && <FullscreenGallery start={active} restoreFocus={() => opener.current?.focus({ preventScroll: true })} />}
        </Dialog.Portal>
      </Dialog.Root>
      {canPrev && <button aria-label="Previous screenshots" className={`${arrow} -left-4 sm:-left-5`} onClick={() => api?.scrollPrev()}><ChevronLeft /></button>}
      {canNext && <button aria-label="More screenshots" className={`${arrow} -right-4 sm:-right-5`} onClick={() => api?.scrollNext()}><ChevronRight /></button>}
    </section>
  )
}
