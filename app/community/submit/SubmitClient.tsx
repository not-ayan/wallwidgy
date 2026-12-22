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
        <label className="text-xs font-medium text-[#8E8E8E]">{label}</label>
        <span className="text-[11px] font-mono tabular-nums text-[#5E5E64]">
          {values.length}/{max}
        </span>
      </div>
      <div className="rounded-xl bg-[#0A0A0A] border border-white/[0.08] px-3 py-2 flex flex-wrap items-center gap-1.5 focus-within:border-white/[0.2] transition-colors">
        {values.map((v) => (
          <span
            key={v}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] text-xs text-[#EDEDED]"
          >
            <span>{v}</span>
            <button
              type="button"
              onClick={() => onChange(values.filter((item) => item !== v))}
              className="text-[#8E8E8E] hover:text-[#EDEDED]"
              aria-label={`Remove ${v}`}
            >
              <X className="w-3 h-3 stroke-[1.5]" />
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
          className="flex-1 min-w-[140px] bg-transparent text-xs text-[#EDEDED] placeholder-[#5E5E64] focus:outline-none py-0.5"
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
      setError("Upload a JPG, PNG, or WebP image")
      return
    }
    if (nextFile.size > MAX_BYTES) {
      setError("Image must be 15 MB or smaller")
      return
    }

    setProcessing(true)
    try {
      const info = await processImageFileClient(nextFile)
      if (info.width < 400 || info.height < 400) {
        setError("Minimum image dimensions are 400×400 px")
        return
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      setPreviewUrl(URL.createObjectURL(nextFile))
      setFile(nextFile)
      setExtracted(info)
      setTitle((prev) => (prev.trim() ? prev : info.suggestedTitle))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process this image")
    } finally {
      setProcessing(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!file || !extracted) {
      setError("Choose a wallpaper image first")
      return
    }
    if (!title.trim()) {
      setError("Enter a title")
      return
    }
    if (!confirmedRights) {
      setError("Confirm permissions and guidelines before submitting")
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
      setError(err instanceof Error ? err.message : "Could not upload wallpaper")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#0A0A0A] text-[#EDEDED] flex flex-col">
      <Header showBackButton={true} backUrl="/community" />

      <div className="flex-1 pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-5xl w-full mx-auto">
        {!isLoaded ? (
          <div className="py-28 flex justify-center">
            <div className="w-5 h-5 border border-white/20 border-t-[#EDEDED] rounded-full animate-spin" />
          </div>
        ) : !isSignedIn ? (
          <section className="max-w-md mx-auto my-16 rounded-2xl bg-[#121212] border border-white/[0.08] p-8">
            <div className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-white/[0.08] flex items-center justify-center mb-6">
              <Lock className="w-4 h-4 stroke-[1.5] text-[#8E8E8E]" />
            </div>
            <h1 className="font-aspekta text-2xl font-normal text-[#EDEDED]">Sign in to submit</h1>
            <p className="text-sm text-[#8E8E8E] mt-2 leading-relaxed">
              Submissions are linked to your WallWidgy profile for attribution and review.
            </p>
            <div className="mt-6">
              <SignInButton mode="modal">
                <button className="h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium transition-colors">
                  Sign in
                </button>
              </SignInButton>
            </div>
          </section>
        ) : submittedOk ? (
          <section className="max-w-md mx-auto my-16 rounded-2xl bg-[#121212] border border-white/[0.08] p-8">
            <div className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-white/[0.08] flex items-center justify-center mb-6">
              <Check className="w-4 h-4 stroke-[1.5] text-[#78C496]" />
            </div>
            <h1 className="font-aspekta text-2xl font-normal text-[#EDEDED]">Sent for review</h1>
            <p className="text-sm text-[#8E8E8E] mt-2 leading-relaxed">
              Your upload is in the moderation queue. Approved wallpapers appear across both web and
              Android.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <Link
                href="/community"
                className="h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium inline-flex items-center transition-colors"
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
                className="h-9 px-4 rounded-full border border-white/[0.08] bg-white/[0.04] text-[#8E8E8E] hover:text-[#EDEDED] hover:bg-white/[0.08] text-xs font-medium transition-colors"
              >
                Submit another
              </button>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-8">
            <header className="pb-6 border-b border-white/[0.06]">
              <h1 className="font-aspekta text-3xl sm:text-4xl font-normal tracking-tight text-[#EDEDED] leading-none">
                Submit wallpaper
              </h1>
              <p className="text-sm text-[#8E8E8E] mt-2.5">
                Dimensions, orientation, and color swatches are extracted locally before upload.
              </p>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Darkroom print frame & extracted specs */}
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
                  className={`rounded-2xl border border-dashed transition-colors cursor-pointer overflow-hidden ${
                    isDragging
                      ? "border-white/40 bg-[#1A1A1A]"
                      : "border-white/[0.12] bg-[#121212] hover:border-white/[0.24]"
                  }`}
                >
                  {previewUrl ? (
                    <div className="p-4">
                      <img
                        src={previewUrl}
                        alt="Selected wallpaper preview"
                        className="w-full max-h-[420px] object-contain rounded-lg bg-[#0A0A0A]"
                      />
                      <div className="mt-3 flex items-center justify-between text-xs">
                        <span className="text-[#8E8E8E] truncate max-w-[70%]">{file?.name}</span>
                        <span className="text-[#EDEDED] font-medium">Replace</span>
                      </div>
                    </div>
                  ) : (
                    <div className="aspect-[4/5] flex flex-col items-center justify-center p-8 text-center">
                      <div className="w-10 h-10 rounded-xl bg-[#1A1A1A] border border-white/[0.08] flex items-center justify-center mb-4">
                        <ImagePlus className="w-4 h-4 stroke-[1.5] text-[#8E8E8E]" />
                      </div>
                      <p className="text-sm font-medium text-[#EDEDED]">
                        {processing ? "Reading image" : "Drop wallpaper or browse"}
                      </p>
                      <p className="text-xs text-[#5E5E64] mt-1">JPG, PNG, or WebP · up to 15 MB</p>
                    </div>
                  )}
                </div>

                {extracted && (
                  <div className="rounded-2xl bg-[#121212] border border-white/[0.08] p-4 space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="text-[#5E5E64]">Dimensions</p>
                        <p className="font-mono tabular-nums text-[#EDEDED] mt-0.5">
                          {extracted.width}×{extracted.height}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#5E5E64]">Layout</p>
                        <p className="text-[#EDEDED] mt-0.5">{extracted.orientation}</p>
                      </div>
                      <div>
                        <p className="text-[#5E5E64]">File</p>
                        <p className="font-mono tabular-nums text-[#EDEDED] mt-0.5">
                          {file ? formatBytes(file.size) : ""}
                        </p>
                      </div>
                    </div>

                    {extracted.primaryColors.length > 0 && (
                      <div className="pt-3 border-t border-white/[0.06] space-y-2">
                        <span className="text-xs text-[#8E8E8E]">{extracted.colorPalette}</span>
                        <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#181818] flex gap-[2px]">
                          {extracted.primaryColors.map((hex) => (
                            <div key={hex} className="flex-1 min-w-0 flex flex-col">
                              <span
                                className="block w-full h-7"
                                style={{ backgroundColor: hex }}
                              />
                              <span className="py-1 text-center text-[10px] font-mono tabular-nums text-[#8E8E8E] bg-[#141416] truncate">
                                {hex.toUpperCase()}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right: Clean Metadata Form */}
              <div className="lg:col-span-7 space-y-5 rounded-2xl bg-[#121212] border border-white/[0.08] p-6">
                <div>
                  <label htmlFor="title" className="block text-xs font-medium text-[#8E8E8E] mb-1.5">
                    Title
                  </label>
                  <input
                    id="title"
                    type="text"
                    maxLength={60}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Dusk Over Kyoto Shrine"
                    className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] placeholder-[#5E5E64] focus:outline-none focus:border-white/[0.2]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#8E8E8E] mb-2">
                    Category
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMUNITY_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all active:scale-95 ${
                          category === cat
                            ? "bg-[#EDEDED] text-black border-transparent shadow-xs"
                            : "bg-white/[0.04] text-[#8E8E8E] border-white/[0.08] hover:bg-white/[0.08] hover:text-[#EDEDED]"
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
                      className="block text-xs font-medium text-[#8E8E8E] mb-1.5"
                    >
                      Series
                    </label>
                    <input
                      id="series"
                      type="text"
                      maxLength={60}
                      value={series}
                      onChange={(e) => setSeries(e.target.value)}
                      placeholder="Optional"
                      className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] placeholder-[#5E5E64] focus:outline-none focus:border-white/[0.2]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sourceUrl"
                      className="block text-xs font-medium text-[#8E8E8E] mb-1.5"
                    >
                      Original source URL
                    </label>
                    <input
                      id="sourceUrl"
                      type="url"
                      value={sourceUrl}
                      onChange={(e) => setSourceUrl(e.target.value)}
                      placeholder="https://"
                      className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] placeholder-[#5E5E64] focus:outline-none focus:border-white/[0.2]"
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
                  placeholder="sunset, minimal, rain"
                  values={tags}
                  max={12}
                  onChange={setTags}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="artStyle"
                      className="block text-xs font-medium text-[#8E8E8E] mb-1.5"
                    >
                      Art style
                    </label>
                    <select
                      id="artStyle"
                      value={artStyle}
                      onChange={(e) => setArtStyle(e.target.value)}
                      className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none focus:border-white/[0.2]"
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
                      className="block text-xs font-medium text-[#8E8E8E] mb-1.5"
                    >
                      Mood
                    </label>
                    <select
                      id="mood"
                      value={mood}
                      onChange={(e) => setMood(e.target.value)}
                      className="w-full h-9 rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 text-xs text-[#EDEDED] focus:outline-none focus:border-white/[0.2]"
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
                    <label htmlFor="description" className="text-xs font-medium text-[#8E8E8E]">
                      Notes
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-[#5E5E64]">
                      {description.length}/240
                    </span>
                  </div>
                  <textarea
                    id="description"
                    rows={3}
                    maxLength={240}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional credit or context"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/[0.08] px-3 py-2 text-xs text-[#EDEDED] placeholder-[#5E5E64] focus:outline-none focus:border-white/[0.2] resize-none"
                  />
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={confirmedRights}
                    onChange={(e) => setConfirmedRights(e.target.checked)}
                    className="mt-0.5 rounded border-white/20 bg-[#0A0A0A] accent-[#EDEDED]"
                  />
                  <span className="text-xs text-[#8E8E8E] leading-relaxed">
                    I created this wallpaper or credited its source, and it contains no watermarks
                    or NSFW content.
                  </span>
                </label>

                {error && (
                  <p className="text-xs text-[#DF8484] bg-[#DF8484]/[0.08] border border-[#DF8484]/25 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => router.push("/community")}
                    className="h-9 px-4 rounded-full text-xs font-medium text-[#8E8E8E] hover:text-[#EDEDED]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || processing || !file}
                    className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[#EDEDED] text-[#0A0A0A] hover:bg-white text-xs font-medium disabled:opacity-40 transition-colors active:scale-95"
                  >
                    <Upload className="w-4 h-4 stroke-[1.5]" />
                    <span>{submitting ? "Uploading" : "Submit for review"}</span>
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
