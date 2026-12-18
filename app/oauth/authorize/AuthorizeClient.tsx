"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  SignedIn,
  SignedOut,
  SignInButton,
  SignUpButton,
  SignOutButton,
  useUser,
} from "@clerk/nextjs"
import {
  Smartphone,
  Heart,
  User as UserIcon,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  LogOut,
} from "lucide-react"

const ALLOWED_REDIRECT = "wallwidgy://auth/callback"
const ALLOWED_CLIENT = "wallwidgy-android"

const SCOPE_LABELS: Record<string, { title: string; detail: string; icon: "user" | "heart" | "layers" }> = {
  profile: {
    title: "Account profile",
    detail: "Read your WallWidgy name, handle, avatar, and backdrop",
    icon: "user",
  },
  favorites: {
    title: "Cloud favorites sync",
    detail: "Read and sync your favorite wallpapers across devices",
    icon: "heart",
  },
  setups: {
    title: "Phone setups sync",
    detail: "Access and sync your saved homescreen & lockscreen setups",
    icon: "layers",
  },
}

export default function AuthorizeClient() {
  const searchParams = useSearchParams()
  const { user, isLoaded } = useUser()

  const clientId = searchParams.get("client_id") || ""
  const redirectUri = searchParams.get("redirect_uri") || ""
  const responseType = searchParams.get("response_type") || "code"
  const state = searchParams.get("state") || ""
  const codeChallenge = searchParams.get("code_challenge") || ""
  const codeChallengeMethod = searchParams.get("code_challenge_method") || ""
  const rawScope = searchParams.get("scope") || "profile favorites setups"
  const deviceName = (searchParams.get("device_name") || "Android Device").slice(0, 64)
  const currentAuthorizeUrl = useMemo(() => {
    const query = searchParams.toString()
    return query ? `/oauth/authorize?${query}` : "/oauth/authorize"
  }, [searchParams])

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [callbackRedirectUrl, setCallbackRedirectUrl] = useState<string | null>(null)

  const validationError = useMemo(() => {
    if (clientId !== ALLOWED_CLIENT) {
      return "Unrecognized application client."
    }
    if (redirectUri !== ALLOWED_REDIRECT) {
      return "Invalid callback URI for WallWidgy Android."
    }
    if (responseType !== "code") {
      return "Unsupported OAuth response type."
    }
    if (!state || state.length < 12) {
      return "Missing or invalid authorization state."
    }
    if (codeChallengeMethod !== "S256" || !/^[A-Za-z0-9\-_]{43,128}$/.test(codeChallenge)) {
      return "Missing or invalid PKCE S256 challenge."
    }
    return null
  }, [clientId, redirectUri, responseType, state, codeChallenge, codeChallengeMethod])

  const scopes = useMemo(() => {
    const requested = rawScope
      .split(/\s+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => Boolean(SCOPE_LABELS[s]))
    return requested.length > 0 ? Array.from(new Set(requested)) : ["profile", "favorites", "setups"]
  }, [rawScope])

  const primaryEmail = useMemo(() => {
    return (
      user?.primaryEmailAddress?.emailAddress ||
      user?.emailAddresses?.[0]?.emailAddress ||
      null
    )
  }, [user])

  const handleDecision = async (decision: "allow" | "deny") => {
    if (isSubmitting || validationError) return
    setIsSubmitting(true)
    setSubmitError(null)
    try {
      const response = await fetch("/api/app-auth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: responseType,
          state,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          scope: scopes.join(" "),
          device_name: deviceName,
          decision,
        }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.redirectUrl) {
        setSubmitError(data?.error_description || "Could not complete authorization")
        setIsSubmitting(false)
        return
      }
      setCallbackRedirectUrl(data.redirectUrl)
      window.location.assign(data.redirectUrl)
    } catch {
      setSubmitError("Network error while authorizing")
      setIsSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#0A0A0A] text-[#EDEDED] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[440px] bg-[#141415] border border-white/[0.08] rounded-[20px] p-6">
        {/* Header bar */}
        <div className="flex items-center justify-between pb-5 border-b border-white/[0.06]">
          <Link
            href="/"
            className="flex items-center gap-2 hover:opacity-80 transition-opacity duration-150"
          >
            <img src="/logo.svg" alt="WallWidgy" className="h-5 block" />
          </Link>
          <span className="text-xs font-mono text-[#85858b]">
            PKCE · S256
          </span>
        </div>

        <div className="pt-6">
          {validationError ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#e5484d]/10 border border-[#e5484d]/20 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 stroke-[1.5] text-[#e5484d] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h1 className="text-sm font-medium text-[#EDEDED]">Invalid authorization request</h1>
                  <p className="text-xs text-[#A1A1A6] leading-relaxed">{validationError}</p>
                </div>
              </div>
              <Link
                href="/"
                className="w-full h-10 inline-flex items-center justify-center px-4 rounded-[10px] bg-[#EDEDED] text-[#141415] text-sm font-medium hover:bg-white active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                Return to WallWidgy
              </Link>
            </div>
          ) : callbackRedirectUrl ? (
            <div className="space-y-5 text-center py-2">
              <div className="w-12 h-12 rounded-xl bg-[#19191b] border border-white/[0.08] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-5 h-5 stroke-[1.5] text-[#4cc38a]" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-base font-medium text-[#EDEDED]">Returning to WallWidgy Android</h1>
                <p className="text-xs text-[#A1A1A6] leading-relaxed">
                  If the app did not open automatically, continue below to finish signing in.
                </p>
              </div>
              <a
                href={callbackRedirectUrl}
                className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-[10px] bg-[#EDEDED] text-[#141415] text-sm font-medium hover:bg-white active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <span>Open WallWidgy Android</span>
                <ExternalLink className="w-4 h-4 stroke-[1.5]" />
              </a>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-1">
                <h1 className="text-lg font-medium tracking-[-0.01em] text-[#EDEDED]">
                  Authorize WallWidgy Android
                </h1>
                <p className="text-xs text-[#A1A1A6] leading-relaxed">
                  Connect your Android device with your WallWidgy account to sync favorites and setups
                </p>
              </div>

              {/* Requesting Device */}
              <div className="flex items-center gap-3 p-3.5 rounded-xl bg-[#19191b] border border-white/[0.06]">
                <div className="w-8 h-8 rounded-lg bg-[#232325] border border-white/[0.06] flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 stroke-[1.5] text-[#A1A1A6]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-[#85858b]">Requesting device</p>
                  <p className="text-sm font-medium text-[#EDEDED] truncate">{deviceName}</p>
                </div>
              </div>

              {/* Permissions List */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#A1A1A6]">
                  Permissions
                </p>
                <div className="rounded-xl bg-[#19191b] border border-white/[0.06] divide-y divide-white/[0.06]">
                  {scopes.map((scopeKey) => {
                    const meta = SCOPE_LABELS[scopeKey]
                    if (!meta) return null
                    return (
                      <div key={scopeKey} className="p-3.5 flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[#232325] border border-white/[0.06] flex items-center justify-center shrink-0">
                          {meta.icon === "user" && <UserIcon className="w-4 h-4 stroke-[1.5] text-[#A1A1A6]" />}
                          {meta.icon === "heart" && <Heart className="w-4 h-4 stroke-[1.5] text-[#A1A1A6]" />}
                          {meta.icon === "layers" && <Layers className="w-4 h-4 stroke-[1.5] text-[#A1A1A6]" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#EDEDED] leading-tight">{meta.title}</p>
                          <p className="text-xs text-[#85858b] mt-0.5 leading-snug">{meta.detail}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <SignedOut>
                <div className="space-y-2 pt-1">
                  <SignInButton
                    mode="modal"
                    forceRedirectUrl={currentAuthorizeUrl}
                    fallbackRedirectUrl={currentAuthorizeUrl}
                  >
                    <button
                      type="button"
                      className="w-full h-10 px-4 rounded-[10px] bg-[#EDEDED] text-[#141415] text-sm font-medium hover:bg-white active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    >
                      Sign in to WallWidgy
                    </button>
                  </SignInButton>
                  <SignUpButton
                    mode="modal"
                    forceRedirectUrl={currentAuthorizeUrl}
                    fallbackRedirectUrl={currentAuthorizeUrl}
                  >
                    <button
                      type="button"
                      className="w-full h-10 px-4 rounded-[10px] bg-[#232325] border border-white/[0.08] text-[#EDEDED] text-sm font-medium hover:bg-[#2a2a2d] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    >
                      Create account
                    </button>
                  </SignUpButton>
                </div>
              </SignedOut>

              <SignedIn>
                {isLoaded && user && (
                  <div className="space-y-4 pt-1">
                    {/* Signed-in Account Row */}
                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#19191b] border border-white/[0.08]">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={user.imageUrl}
                          alt={user.fullName || user.username || "User"}
                          className="w-10 h-10 rounded-full object-cover border border-white/[0.1] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#EDEDED] truncate">
                            {user.fullName || user.firstName || user.username || "WallWidgy curator"}
                          </p>
                          <p className="text-xs text-[#85858b] truncate">
                            {user.username ? `@${user.username}` : primaryEmail || "Signed in"}
                          </p>
                        </div>
                      </div>
                      <SignOutButton>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#232325] border border-white/[0.06] hover:bg-[#2a2a2d] text-xs text-[#A1A1A6] hover:text-[#EDEDED] transition-colors duration-150 shrink-0"
                          title="Switch account"
                        >
                          <LogOut className="w-3.5 h-3.5 stroke-[1.5]" />
                          <span>Switch</span>
                        </button>
                      </SignOutButton>
                    </div>

                    {submitError && (
                      <div className="p-3 rounded-[10px] bg-[#e5484d]/10 border border-[#e5484d]/20 text-xs text-[#e5484d]">
                        {submitError}
                      </div>
                    )}

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleDecision("deny")}
                        className="flex-1 h-10 px-4 rounded-[10px] bg-[#232325] border border-white/[0.08] text-[#EDEDED] text-sm font-medium hover:bg-[#2a2a2d] active:scale-[0.98] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleDecision("allow")}
                        className="flex-[1.5] h-10 px-4 rounded-[10px] bg-[#EDEDED] text-[#141415] text-sm font-medium hover:bg-white active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-50"
                      >
                        {isSubmitting ? "Authorizing" : "Authorize app"}
                      </button>
                    </div>
                  </div>
                )}
              </SignedIn>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}

