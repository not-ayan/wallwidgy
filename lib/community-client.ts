export const COMMUNITY_CATEGORIES = [
  "Abstract",
  "Amoled",
  "Anime",
  "Architecture",
  "Art",
  "Cyberpunk",
  "Dark",
  "Gaming",
  "Minimal",
  "Nature",
  "Portrait",
  "Scenery",
  "Sci-Fi",
  "Vehicles",
  "Other",
] as const

export const COMMUNITY_MOODS = [
  "Calm",
  "Dark",
  "Moody",
  "Vibrant",
  "Warm",
  "Minimal",
  "Dreamy",
  "Dramatic",
] as const

export const COMMUNITY_ART_STYLES = [
  "Illustration",
  "Photography",
  "3D Render",
  "Digital Art",
  "Minimal Vector",
  "Painting",
  "Pixel Art",
] as const

export const COMMUNITY_REJECT_REASONS = [
  "Low resolution",
  "Watermark or signature",
  "Duplicate upload",
  "NSFW or off-topic",
  "Missing creator credit",
] as const

export const COMMUNITY_REPORT_REASONS = [
  { id: "copyright", label: "Copyright / wrong credit" },
  { id: "nsfw", label: "NSFW content" },
  { id: "spam", label: "Spam or duplicate" },
  { id: "other", label: "Other issue" },
] as const

export type CommunityOrientation = "Mobile" | "Desktop"
export type CommunityStatus = "pending" | "approved" | "rejected" | "removed"
export type CommunitySort = "newest" | "popular" | "downloads"
export type CommunityReportReason = "nsfw" | "copyright" | "spam" | "other"

export interface CommunityAuthorDTO {
  id: string
  name: string
  handle: string | null
  avatarUrl: string | null
}

export interface CommunitySubmissionDTO {
  id: string
  author: CommunityAuthorDTO
  title: string
  category: string
  orientation: CommunityOrientation
  resolution: string
  series: string | null
  characterNames: string[]
  tags: string[]
  artStyle: string | null
  mood: string | null
  description: string | null
  sourceUrl: string | null
  primaryColors: string[]
  colorPalette: string | null
  width: number
  height: number
  mimeType: string
  fileSize: number
  fullUrl: string
  thumbUrl: string
  status: CommunityStatus
  rejectReason: string | null
  likeCount: number
  downloadCount: number
  reportCount: number
  likedByMe: boolean
  isOwner: boolean
  reviewedAt: number | null
  createdAt: number
  updatedAt: number
}

export interface CommunityAdminCountsDTO {
  pending: number
  reported: number
  approved: number
  rejected: number
}

export interface ExtractedImageInfo {
  width: number
  height: number
  orientation: CommunityOrientation
  resolutionLabel: string
  primaryColors: string[]
  colorPalette: string
  thumbnailBlob: Blob
  thumbnailMimeType: string
  suggestedTitle: string
}

export function cleanTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, "")
  const spaced = withoutExt.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim()
  if (!spaced) return ""
  return spaced
    .slice(0, 60)
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

export function deriveResolutionLabel(width: number, height: number): string {
  const maxDim = Math.max(width, height)
  const minDim = Math.min(width, height)
  if (maxDim >= 3800 || minDim >= 2100) return "4K UHD"
  if (maxDim >= 2500 || minDim >= 1400) return "2K QHD"
  if (maxDim >= 1900 || minDim >= 1000) return "Full HD"
  return `${width}×${height}`
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB"
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0")
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return Math.sqrt(dr * dr + dg * dg + db * db)
}

function inferPaletteName(colors: [number, number, number][]): string {
  if (colors.length === 0) return "Neutral"
  const avgLum =
    colors.reduce((sum, [r, g, b]) => sum + 0.2126 * r + 0.7152 * g + 0.0722 * b, 0) /
    colors.length
  const [r, g, b] = colors[0]
  const spread = Math.max(r, g, b) - Math.min(r, g, b)
  if (spread < 24) {
    if (avgLum < 70) return "Obsidian Monochrome"
    if (avgLum > 190) return "Soft Neutral"
    return "Graphite"
  }
  if (r > g && r > b) return avgLum < 90 ? "Deep Crimson" : "Warm Terracotta"
  if (b > r && b > g) return avgLum < 90 ? "Midnight Blue" : "Cool Azure"
  if (g > r && g > b) return avgLum < 90 ? "Forest Shadow" : "Botanical Green"
  if (r > b && g > b) return "Warm Amber"
  return "Dusk Violet"
}

function extractDominantColorsFromCanvas(ctx: CanvasRenderingContext2D, w: number, h: number): {
  hexColors: string[]
  paletteName: string
} {
  const data = ctx.getImageData(0, 0, w, h).data
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>()
  const step = Math.max(1, Math.floor(data.length / (4 * 4500)))

  for (let i = 0; i < data.length; i += 4 * step) {
    const a = data[i + 3]
    if (a < 200) continue
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`
    const prev = buckets.get(key)
    if (prev) {
      prev.count += 1
      prev.r += r
      prev.g += g
      prev.b += b
    } else {
      buckets.set(key, { count: 1, r, g, b })
    }
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count)
  const picked: [number, number, number][] = []

  for (const bucket of sorted) {
    const rgb: [number, number, number] = [
      bucket.r / bucket.count,
      bucket.g / bucket.count,
      bucket.b / bucket.count,
    ]
    if (picked.every((existing) => colorDistance(existing, rgb) >= 42)) {
      picked.push(rgb)
      if (picked.length >= 5) break
    }
  }

  if (picked.length === 0 && sorted.length > 0) {
    const first = sorted[0]
    picked.push([first.r / first.count, first.g / first.count, first.b / first.count])
  }

  return {
    hexColors: picked.map(([r, g, b]) => rgbToHex(r, g, b)),
    paletteName: inferPaletteName(picked),
  }
}

export async function processImageFileClient(file: File): Promise<ExtractedImageInfo> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error("Could not read this image file."))
      el.src = objectUrl
    })

    const width = img.naturalWidth || img.width
    const height = img.naturalHeight || img.height
    const orientation: CommunityOrientation = width > height ? "Desktop" : "Mobile"

    const maxThumbEdge = 720
    const scale = Math.min(1, maxThumbEdge / Math.max(width, height))
    const thumbW = Math.max(1, Math.round(width * scale))
    const thumbH = Math.max(1, Math.round(height * scale))

    const canvas = document.createElement("canvas")
    canvas.width = thumbW
    canvas.height = thumbH
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) throw new Error("Canvas is unavailable in this browser.")
    ctx.drawImage(img, 0, 0, thumbW, thumbH)

    // Sample dominant colors from a smaller downscaled canvas for speed
    const sampleSize = 64
    const sampleCanvas = document.createElement("canvas")
    sampleCanvas.width = sampleSize
    sampleCanvas.height = Math.max(1, Math.round((sampleSize * height) / Math.max(1, width)))
    const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true })
    let primaryColors: string[] = []
    let colorPalette = "Neutral"
    if (sampleCtx) {
      sampleCtx.drawImage(canvas, 0, 0, sampleCanvas.width, sampleCanvas.height)
      const palette = extractDominantColorsFromCanvas(sampleCtx, sampleCanvas.width, sampleCanvas.height)
      primaryColors = palette.hexColors
      colorPalette = palette.paletteName
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b)
          else {
            canvas.toBlob(
              (jpeg) => (jpeg ? resolve(jpeg) : reject(new Error("Failed to generate thumbnail."))),
              "image/jpeg",
              0.84
            )
          }
        },
        "image/webp",
        0.82
      )
    })

    return {
      width,
      height,
      orientation,
      resolutionLabel: deriveResolutionLabel(width, height),
      primaryColors,
      colorPalette,
      thumbnailBlob: blob,
      thumbnailMimeType: blob.type || "image/webp",
      suggestedTitle: cleanTitleFromFilename(file.name),
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export function formatRelativeDate(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSec < 60) return "just now"
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  if (diffSec < 86400 * 30) return `${Math.floor(diffSec / 86400)}d ago`
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(
    new Date(timestamp)
  )
}
