"use client"

import React, { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { SignInButton, useAuth } from "@clerk/nextjs"
import { Check, ImagePlus, Lock, Upload, X } from "lucide-react"
import Header from "@/app/components/Header"
import Footer from "@/app/components/Footer"
import {
  COMMUNITY_ART_STYLES,
  COMMUNITY_CATEGORIES,
  COMMUNITY_MOODS,
  formatBytes,
  processImageFileClient,
  type ExtractedImageInfo,
} from "@/lib/community-client"
import { showSakugaToast } from "@/lib/toast"

const MAX_BYTES = 15 * 1024 * 1024

function ChipInput({
  label,
  placeholder,
  values,
  max,
  onChange,
}: {
  label: string
  placeholder: string
  values: string[]
  max: number
  onChange: (next: string[]) => void
}) {
  const [draft, setDraft] = useState("")

  const commit = (raw: string) => {
    const tokens = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
    if (tokens.length === 0) return
    const next = [...values]
    for (const token of tokens) {
      if (next.length >= max) break
      if (!next.some((v) => v.toLowerCase() === token.toLowerCase())) {
        next.push(token.slice(0, 32))
      }
    }
    onChange(next)
    setDraft("")
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-xs font-medium text-[#A1A1A6]">{label}</label>
        <span className="text-[11px] font-mono tabular-nums text-[#68686f]">
          {values.length}/{max}
        </span>
      </div>
      <div className="rounded-xl bg-[#141415] border border-white/[0.08] px-3 py-2 flex flex-wrap items-center gap-1.5 focus-within:border-white/25 transition-colors">
        {values.map((v) => (
          <span
            key={v}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/[0.08] text-xs text-[#EDEDED]"
          >
            <span>{v}</span>
            <button
              type="button"
              onClick={() => onChange(values.filter((item) => item !== v))}
              className="text-white/50 hover:text-white"
              aria-label={`Remove ${v}`}
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draft}
          disabled={values.length >= max}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault()
              commit(draft)
            } else if (e.key === "Backspace" && !draft && values.length > 0) {
              onChange(values.slice(0, -1))
            }
          }}
          onBlur={() => commit(draft)}
          placeholder={values.length >= max ? "Limit reached" : placeholder}
          className="flex-1 min-w-[140px] bg-transparent text-xs text-[#EDEDED] placeholder-[#68686f] focus:outline-none py-0.5"
        />
      </div>
    </div>
  )
}

export default function SubmitClient() {
  const router = useRouter()
  const { isLoaded, isSignedIn } = useAuth()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [extracted, setExtracted] = useState<ExtractedImageInfo | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [processing, setProcessing] = useState(false)

  const [title, setTitle] = useState("")
  const [category, setCategory] = useState<string>("Abstract")
  const [series, setSeries] = useState("")
  const [characters, setCharacters] = useState<string[]>([])
  const [tags, setTags] = useState<string[]>([])
  const [artStyle, setArtStyle] = useState<string>("")
  const [mood, setMood] = useState<string>("")
  const [description, setDescription] = useState("")
  const [sourceUrl, setSourceUrl] = useState("")
  const [confirmedRights, setConfirmedRights] = useState(false)

  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submittedOk, setSubmittedOk] = useState(false)

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handleSelectFile = async (nextFile: File | null) => {
    if (!nextFile) return
    setError(null)
    if (!["image/jpeg", "image/png", "image/webp"].includes(nextFile.type.toLowerCase())) {
      setError("Please upload a JPG, PNG, or WebP image.")
      return
    }
    if (nextFile.size > MAX_BYTES) {
      setError("Image must be 15 MB or smaller.")
      return
    }

    setProcessing(true)
    try {
      const info = await processImageFileClient(nextFile)
      if (info.width < 400 || info.height < 400) {
        setError("Image is too small. Please upload at least 400×400 pixels.")
        return
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl(URL.createObjectURL(nextFile))
      setFile(nextFile)
      setExtracted(info)
      setTitle((prev) => (prev.trim() ? prev : info.suggestedTitle))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process this image.")
    } finally {
      setProcessing(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!file || !extracted) {
      setError("Choose a wallpaper image first.")
      return
    }
    if (!title.trim()) {
      setError("Enter a title for this wallpaper.")
      return
    }
    if (!confirmedRights) {
      setError("Confirm that you have permission to share this artwork.")
      return
    }

    setSubmitting(true)
    try {
      const form = new FormData()
      form.append("image", file)
      const thumbExt = extracted.thumbnailMimeType === "image/jpeg" ? "jpg" : "webp"
      form.append(
        "thumbnail",
        new File([extracted.thumbnailBlob], `thumb.${thumbExt}`, {
          type: extracted.thumbnailMimeType,
        })
      )
      form.append("title", title.trim())
      form.append("category", category)
      form.append("orientation", extracted.orientation)
      form.append("width", String(extracted.width))
      form.append("height", String(extracted.height))
      form.append("primaryColors", JSON.stringify(extracted.primaryColors))
      form.append("colorPalette", extracted.colorPalette)
      if (series.trim()) form.append("series", series.trim())
      if (characters.length > 0) form.append("characterNames", JSON.stringify(characters))
      if (tags.length > 0) form.append("tags", JSON.stringify(tags))
      if (artStyle) form.append("artStyle", artStyle)
      if (mood) form.append("mood", mood)
      if (description.trim()) form.append("description", description.trim())
      if (sourceUrl.trim()) form.append("sourceUrl", sourceUrl.trim())

      const res = await fetch("/api/community", {
        method: "POST",
        body: form,
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.message || "Upload failed")
      }
      setSubmittedOk(true)
      showSakugaToast("Submitted for review")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload wallpaper.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#0A0A0A] text-white flex flex-col">
      <Header showBackButton={true} backUrl="/community" />

      <div className="flex-1 pt-24 pb-20 px-4 sm:px-6 lg:px-8 max-w-5xl w-full mx-auto">
        {!isLoaded ? (
          <div className="py-24 flex justify-center">
            <div className="w-5 h-5 border-2 border-white/15 border-t-white rounded-full animate-spin" />
          </div>
        ) : !isSignedIn ? (
          <section className="max-w-lg mx-auto my-12 rounded-[24px] bg-[#141415] border border-white/[0.08] p-8 text-center">
            <div className="w-11 h-11 rounded-2xl bg-[#1f1f22] border border-white/[0.08] flex items-center justify-center mx-auto mb-4">
              <Lock className="w-5 h-5 stroke-[1.5] text-[#EDEDED]" />
            </div>
            <h1 className="text-xl font-semibold text-[#EDEDED]">Sign in to submit</h1>
            <p className="text-sm text-[#85858b] mt-2">
              Community submissions are linked to your WallWidgy profile for attribution and review.
            </p>
            <div className="mt-6">
              <SignInButton mode="modal">
                <button className="px-5 py-2.5 rounded-full bg-white text-black hover:bg-white/90 text-sm font-medium">
                  Sign in
                </button>
              </SignInButton>
            </div>
          </section>
        ) : submittedOk ? (
          <section className="max-w-lg mx-auto my-12 rounded-[24px] bg-[#141415] border border-white/[0.08] p-8 text-center">
            <div className="w-11 h-11 rounded-full bg-[#6fd3a1]/15 border border-[#6fd3a1]/30 flex items-center justify-center mx-auto mb-4">
              <Check className="w-5 h-5 text-[#6fd3a1]" />
            </div>
            <h1 className="text-xl font-semibold text-[#EDEDED]">Sent for review</h1>
            <p className="text-sm text-[#85858b] mt-2 leading-relaxed">
              Your wallpaper is in the moderation queue. Once approved, it appears in the community
              gallery on both web and Android.
            </p>
            <div className="mt-7 flex items-center justify-center gap-3 flex-wrap">
              <Link
                href="/community"
                className="px-5 py-2.5 rounded-full bg-white text-black hover:bg-white/90 text-xs font-medium"
              >
                Back to community
              </Link>
              <button
                type="button"
                onClick={() => {
                  setFile(null)
                  setPreviewUrl(null)
                  setExtracted(null)
                  setTitle("")
                  setSeries("")
                  setCharacters([])
                  setTags([])
                  setArtStyle("")
                  setMood("")
                  setDescription("")
                  setSourceUrl("")
                  setConfirmedRights(false)
                  setSubmittedOk(false)
                }}
                className="px-5 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-[#EDEDED]"
              >
                Submit another
              </button>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="pb-5 border-b border-white/[0.06]">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#EDEDED]">
                Submit wallpaper
              </h1>
              <p className="text-sm text-[#85858b] mt-1">
                Dimensions, orientation, and color swatches are extracted automatically on your device.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Dropzone & Live Preview */}
              <div className="lg:col-span-5 space-y-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                />

                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setIsDragging(true)
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setIsDragging(false)
                    handleSelectFile(e.dataTransfer.files?.[0] || null)
                  }}
                  className={`relative rounded-[20px] border border-dashed transition-colors cursor-pointer overflow-hidden ${
                    isDragging
                      ? "border-white/50 bg-white/[0.06]"
                      : previewUrl
                        ? "border-white/[0.12] bg-[#141415]"
                        : "border-white/[0.14] bg-[#141415] hover:border-white/30"
                  }`}
                >
                  {previewUrl ? (
                    <div className="p-3">
                      <img
                        src={previewUrl}
                        alt="Wallpaper preview"
                        className="w-full max-h-[420px] object-contain rounded-xl bg-[#0A0A0A]"
                      />
                      <div className="mt-3 flex items-center justify-between px-1">
                        <span className="text-xs text-[#A1A1A6] truncate max-w-[70%]">
                          {file?.name}
                        </span>
                        <span className="text-xs font-medium text-[#EDEDED] underline underline-offset-4">
                          Replace
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="aspect-[4/5] flex flex-col items-center justify-center p-8 text-center">
                      <div className="w-11 h-11 rounded-2xl bg-[#1f1f22] border border-white/[0.08] flex items-center justify-center mb-4">
                        <ImagePlus className="w-5 h-5 stroke-[1.5] text-[#A1A1A6]" />
                      </div>
                      <p className="text-sm font-medium text-[#EDEDED]">
                        {processing ? "Reading image..." : "Drop wallpaper or browse"}
                      </p>
                      <p className="text-xs text-[#85858b] mt-1">
                        JPG, PNG, or WebP · up to 15 MB
                      </p>
                    </div>
                  )}
                </div>

                {/* Extracted Metadata Card */}
                {extracted && (
                  <div className="rounded-[18px] bg-[#141415] border border-white/[0.08] p-4 space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="text-[#68686f]">Size</p>
                        <p className="font-mono tabular-nums text-[#EDEDED] mt-0.5">
                          {extracted.width}×{extracted.height}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#68686f]">Layout</p>
                        <p className="text-[#EDEDED] mt-0.5">{extracted.orientation}</p>
                      </div>
                      <div>
                        <p className="text-[#68686f]">File</p>
                        <p className="font-mono tabular-nums text-[#EDEDED] mt-0.5">
                          {file ? formatBytes(file.size) : ""}
                        </p>
                      </div>
                    </div>

                    {extracted.primaryColors.length > 0 && (
                      <div className="pt-2 border-t border-white/[0.06]">
                        <p className="text-[11px] text-[#68686f] mb-2">
                          Detected palette · {extracted.colorPalette}
                        </p>
                        <div className="flex items-center gap-2 flex-wrap">
                          {extracted.primaryColors.map((hex) => (
                            <span
                              key={hex}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#1a1a1d] border border-white/[0.08] text-[10px] font-mono text-[#A1A1A6]"
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-white/15"
                                style={{ backgroundColor: hex }}
                              />
                              {hex}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right: Form Fields */}
              <div className="lg:col-span-7 space-y-5 rounded-[20px] bg-[#141415] border border-white/[0.08] p-5 sm:p-6">
                <div>
                  <label htmlFor="title" className="block text-xs font-medium text-[#A1A1A6] mb-1.5">
                    Title *
                  </label>
                  <input
                    id="title"
                    type="text"
                    maxLength={60}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Dusk Over Kyoto Shrine"
                    className="w-full h-10 rounded-xl bg-[#0e0e10] border border-white/[0.08] px-3.5 text-sm text-[#EDEDED] placeholder-[#68686f] focus:outline-none focus:border-white/25"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A1A1A6] mb-2">
                    Category *
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMUNITY_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                          category === cat
                            ? "bg-white text-black border-white"
                            : "bg-[#0e0e10] text-[#A1A1A6] border-white/[0.08] hover:text-white"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="series"
                      className="block text-xs font-medium text-[#A1A1A6] mb-1.5"
                    >
                      Series / franchise
                    </label>
                    <input
                      id="series"
                      type="text"
                      maxLength={60}
                      value={series}
                      onChange={(e) => setSeries(e.target.value)}
                      placeholder="Optional"
                      className="w-full h-10 rounded-xl bg-[#0e0e10] border border-white/[0.08] px-3.5 text-xs text-[#EDEDED] placeholder-[#68686f] focus:outline-none focus:border-white/25"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sourceUrl"
                      className="block text-xs font-medium text-[#A1A1A6] mb-1.5"
                    >
                      Original source URL
                    </label>
                    <input
                      id="sourceUrl"
                      type="url"
                      value={sourceUrl}
                      onChange={(e) => setSourceUrl(e.target.value)}
                      placeholder="https://... (optional credit)"
                      className="w-full h-10 rounded-xl bg-[#0e0e10] border border-white/[0.08] px-3.5 text-xs text-[#EDEDED] placeholder-[#68686f] focus:outline-none focus:border-white/25"
                    />
                  </div>
                </div>

                <ChipInput
                  label="Characters"
                  placeholder="Type a name and press Enter"
                  values={characters}
                  max={10}
                  onChange={setCharacters}
                />

                <ChipInput
                  label="Tags"
                  placeholder="sunset, minimal, rain..."
                  values={tags}
                  max={12}
                  onChange={setTags}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="artStyle"
                      className="block text-xs font-medium text-[#A1A1A6] mb-1.5"
                    >
                      Art style
                    </label>
                    <select
                      id="artStyle"
                      value={artStyle}
                      onChange={(e) => setArtStyle(e.target.value)}
                      className="w-full h-10 rounded-xl bg-[#0e0e10] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none focus:border-white/25"
                    >
                      <option value="">Unspecified</option>
                      {COMMUNITY_ART_STYLES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="mood"
                      className="block text-xs font-medium text-[#A1A1A6] mb-1.5"
                    >
                      Mood
                    </label>
                    <select
                      id="mood"
                      value={mood}
                      onChange={(e) => setMood(e.target.value)}
                      className="w-full h-10 rounded-xl bg-[#0e0e10] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none focus:border-white/25"
                    >
                      <option value="">Unspecified</option>
                      {COMMUNITY_MOODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between mb-1.5">
                    <label htmlFor="description" className="text-xs font-medium text-[#A1A1A6]">
                      Notes
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-[#68686f]">
                      {description.length}/240
                    </span>
                  </div>
                  <textarea
                    id="description"
                    rows={3}
                    maxLength={240}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Short note or artist credit (optional)"
                    className="w-full rounded-xl bg-[#0e0e10] border border-white/[0.08] px-3.5 py-2.5 text-xs text-[#EDEDED] placeholder-[#68686f] focus:outline-none focus:border-white/25 resize-none"
                  />
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={confirmedRights}
                    onChange={(e) => setConfirmedRights(e.target.checked)}
                    className="mt-0.5 rounded border-white/20 bg-[#0e0e10] accent-white"
                  />
                  <span className="text-xs text-[#85858b] leading-relaxed">
                    I created this wallpaper or credited its source, and it contains no watermarks
                    or NSFW content.
                  </span>
                </label>

                {error && (
                  <p className="text-xs text-[#f08b8b] bg-[#f08b8b]/[0.08] border border-[#f08b8b]/20 rounded-xl px-3.5 py-2.5">
                    {error}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => router.push("/community")}
                    className="px-4 py-2.5 rounded-full text-xs font-medium text-[#A1A1A6] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || processing || !file}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black hover:bg-white/90 text-xs font-medium disabled:opacity-40 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{submitting ? "Uploading..." : "Submit for review"}</span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>

      <Footer />
    </main>
  )
}
