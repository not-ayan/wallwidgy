"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Bell, Heart, Info, ArrowLeft, User, Smartphone, Users } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { shouldDisableBlurEffects } from "@/lib/utils"
import NotificationCenter from "./NotificationCenter"
import {
  SignInButton,
  SignedIn,
  SignedOut,
  UserButton,
} from "@clerk/nextjs"

const NEWS_DOT_SEEN_KEY = "wallwidgy_news_dot_seen_v1"
const ANDROID_RELEASE_SEEN_KEY = "wallwidgy_android_seen_release"
const ANDROID_RELEASE_CACHE_KEY = "wallwidgy_android_latest_tag_cache"

interface HeaderProps {
  showBackButton?: boolean
  backUrl?: string
}

export default function Header({ showBackButton = false, backUrl = "/" }: HeaderProps) {
  const pathname = usePathname()
  const [hasSeenNewsDot, setHasSeenNewsDot] = useState(true)
  const [latestAndroidTag, setLatestAndroidTag] = useState<string | null>(null)
  const [hasSeenAndroidDot, setHasSeenAndroidDot] = useState(true)
  const showNewsDot = pathname !== "/news" && !hasSeenNewsDot
  const showAndroidDot = pathname !== "/android" && Boolean(latestAndroidTag) && !hasSeenAndroidDot
  const [disableBlur, setDisableBlur] = useState(false)
  const [isVisible, setIsVisible] = useState(true)
  const lastScrollYRef = useRef(0)

  useEffect(() => {
    setDisableBlur(shouldDisableBlurEffects())
  }, [])

  useEffect(() => {
    if (pathname === "/news" || pathname === "/news/") {
      markNewsDotSeen()
      return
    }

    const syncSeen = () => {
      try {
        setHasSeenNewsDot(window.localStorage.getItem(NEWS_DOT_SEEN_KEY) === "1")
      } catch {
        // Avoid repeatedly advertising the same note when storage is blocked.
        setHasSeenNewsDot(true)
      }
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === NEWS_DOT_SEEN_KEY) syncSeen()
    }
    syncSeen()
    window.addEventListener("storage", onStorage)
    window.addEventListener("pageshow", syncSeen)
    return () => {
      window.removeEventListener("storage", onStorage)
      window.removeEventListener("pageshow", syncSeen)
    }
  }, [pathname])

  function markNewsDotSeen() {
    setHasSeenNewsDot(true)
    try {
      window.localStorage.setItem(NEWS_DOT_SEEN_KEY, "1")
    } catch {
      // The current view still reflects the visit.
    }
  }

  useEffect(() => {
    let cancelled = false

    const applyLatestTag = (tag: string) => {
      if (cancelled || !tag) return
      setLatestAndroidTag(tag)
      try {
        if (pathname === "/android") {
          window.localStorage.setItem(ANDROID_RELEASE_SEEN_KEY, tag)
          setHasSeenAndroidDot(true)
          return
        }
        const seen = window.localStorage.getItem(ANDROID_RELEASE_SEEN_KEY)
        setHasSeenAndroidDot(seen === tag)
      } catch {
        setHasSeenAndroidDot(true)
      }
    }

    try {
      const cached = window.sessionStorage.getItem(ANDROID_RELEASE_CACHE_KEY)
      if (cached) {
        applyLatestTag(cached)
        return
      }
    } catch {
      // Ignore sessionStorage errors
    }

    fetch("https://api.github.com/repos/not-ayan/Wallwidgy_Android/releases/latest")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const tag = typeof data?.tag_name === "string" ? data.tag_name.trim() : ""
        if (!tag) return
        try {
          window.sessionStorage.setItem(ANDROID_RELEASE_CACHE_KEY, tag)
        } catch {
          // Ignore sessionStorage errors
        }
        applyLatestTag(tag)
      })
      .catch(() => {
        // Silently ignore network errors
      })

    return () => {
      cancelled = true
    }
  }, [pathname])

  const markAndroidDotSeen = () => {
    setHasSeenAndroidDot(true)
    if (!latestAndroidTag) return
    try {
      window.localStorage.setItem(ANDROID_RELEASE_SEEN_KEY, latestAndroidTag)
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
  }

  useEffect(() => {
    let rafId = 0

    const updateVisibility = () => {
      rafId = 0
      const currentScrollY = window.scrollY
      const nextVisible = currentScrollY <= 10 || currentScrollY <= lastScrollYRef.current
      lastScrollYRef.current = currentScrollY
      setIsVisible((prev) => (prev === nextVisible ? prev : nextVisible))
    }

    const handleScroll = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(updateVisibility)
    }

    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", handleScroll)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <div
      className={`fixed top-0 left-0 right-0 z-50 border-b border-white/[0.06] ${
        disableBlur ? "bg-[#0A0A0A]/95" : "bg-[#0A0A0A]/80 backdrop-blur-md"
      } transition-all duration-300 ease-in-out ${
        isVisible ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0"
      }`}
    >
      <header className="px-4 sm:px-6 lg:px-8 py-3.5">
        <nav className="flex justify-between items-center max-w-full min-[370px]:max-w-[90%] md:max-w-[88%] xl:max-w-[85%] mx-auto">
          {/* Left: Back button & Brand Logo */}
          <div className="flex items-center gap-3">
            {showBackButton && (
              <Link
                href={backUrl}
                className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/[0.06] transition-colors"
                aria-label="Back"
                title="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
            )}
            <Link
              href="/"
              className="flex items-center hover:opacity-80 transition-opacity select-none py-1"
              aria-label="WallWidgy Home"
            >
              <img
                src="/logo.svg?v=2"
                alt="WallWidgy"
                width={600}
                height={417}
                className="block h-5 w-auto sm:h-6"
              />
            </Link>
          </div>

          <NotificationCenter>
            {(toggleNotifications, unreadCount, isOpen) => {
              const bell = (
                <button
                  type="button"
                  aria-label={unreadCount ? `Notifications (${unreadCount} unread)` : "Notifications"}
                  aria-expanded={isOpen}
                  title="Notifications"
                  onClick={toggleNotifications}
                  className="relative rounded-full p-1.5 text-white/60 transition-colors hover:bg-white/10 hover:text-white aria-expanded:text-white"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span aria-hidden="true" className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#97ED8C] ring-2 ring-[#0A0A0A]" />
                  )}
                </button>
              )

              return (
                <div className="flex items-center gap-1 min-[370px]:gap-2.5 sm:gap-3">
                  <div className="flex items-center gap-0.5 rounded-full border border-white/[0.06] bg-white/[0.03] p-1">
                    <Link
                      href="/community"
                      prefetch={false}
                      className="p-1.5 text-white/50 hover:text-white hover:bg-white/[0.06] rounded-full transition-colors"
                      aria-label="Community"
                      title="Community"
                    >
                      <Users className="w-4 h-4" />
                    </Link>
                    <Link
                      href="/favorites"
                      prefetch={false}
                      className="p-1.5 text-white/50 hover:text-white hover:bg-white/[0.06] rounded-full transition-colors"
                      aria-label="Favorites"
                      title="Favorites"
                    >
                      <Heart className="w-4 h-4" />
                    </Link>
                    <Link
                      href="/android"
                      onClick={markAndroidDotSeen}
                      className="p-1.5 text-white/50 hover:text-white hover:bg-white/[0.06] rounded-full transition-colors relative"
                      aria-label={showAndroidDot && latestAndroidTag ? `Android App — New release ${latestAndroidTag}` : "Android App"}
                      title={showAndroidDot && latestAndroidTag ? `Android App — ${latestAndroidTag} available` : "Android App"}
                    >
                      <Smartphone className="w-4 h-4" />
                      {showAndroidDot && (
                        <span
                          className="absolute top-1 right-1 w-1.5 h-1.5 bg-[#B2FE78] rounded-full ring-2 ring-[#0A0A0A]"
                          aria-hidden="true"
                        />
                      )}
                    </Link>
                    <Link
                      href={showNewsDot ? "/news#ad-note" : "/news"}
                      onClick={markNewsDotSeen}
                      className="p-1.5 text-white/50 hover:text-white hover:bg-white/[0.06] rounded-full transition-colors relative"
                      aria-label="Journal — Note on domain costs and ads"
                      title="Journal — About the single grid ad"
                    >
                      <Info className="w-4 h-4" />
                      {showNewsDot && (
                        <span
                          className="absolute top-1 right-1 w-1.5 h-1.5 bg-amber-400 rounded-full ring-2 ring-[#0A0A0A]"
                          aria-hidden="true"
                        />
                      )}
                    </Link>
                    <SignedOut>
                      <div className="hidden sm:flex">{bell}</div>
                    </SignedOut>
                  </div>
                  <SignedOut>
                    <div className="flex items-center gap-1 rounded-full border border-white/[0.06] bg-white/[0.03] p-1 sm:contents">
                      <div className="flex sm:hidden">{bell}</div>
                      <SignInButton mode="modal">
                        <button
                          type="button"
                          aria-label="Sign In"
                          onClick={() => { if (isOpen) toggleNotifications() }}
                          className="rounded-full bg-white p-1.5 text-xs font-medium text-black transition-colors hover:bg-white/90 sm:px-4 sm:py-2"
                        >
                          <User className="h-4 w-4 sm:hidden" />
                          <span className="hidden sm:inline">Sign In</span>
                        </button>
                      </SignInButton>
                    </div>
                  </SignedOut>
                  <SignedIn>
                    <UserButton
                      appearance={{
                        elements: {
                          avatarBox:
                            "w-7 h-7 rounded-full ring-1 ring-white/10 hover:ring-white/30 transition-all",
                          userButtonPopoverActionButton__manageAccount: "hidden",
                          userButtonPopoverRootBox: "max-w-[calc(100vw-1.5rem)]",
                          userButtonPopoverCard:
                            "w-[280px] max-w-[calc(100vw-1.5rem)] bg-[#121212] border border-white/[0.08] shadow-2xl shadow-black/80",
                          userButtonPopoverFooter: "border-white/[0.06]",
                        },
                      }}
                    >
                      <UserButton.MenuItems>
                        <UserButton.Link
                          label="Profile"
                          href="/profile"
                          labelIcon={<User className="w-4 h-4 text-white" />}
                        />
                        <UserButton.Action
                          label={unreadCount ? `Notifications (${unreadCount})` : "Notifications"}
                          labelIcon={<Bell className="w-4 h-4 text-white" />}
                          onClick={toggleNotifications}
                        />
                      </UserButton.MenuItems>
                    </UserButton>
                  </SignedIn>
                </div>
              )
            }}
          </NotificationCenter>
        </nav>
      </header>
    </div>
  )
}
