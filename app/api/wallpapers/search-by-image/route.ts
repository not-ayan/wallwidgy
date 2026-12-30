import { NextRequest, NextResponse } from 'next/server'
import { fetchIndexJson } from '@/lib/wallpapers'
import { rankWallpapersSmart, scoreWallpaperSearchItem } from '@/lib/smart-search'

export const dynamic = 'force-dynamic'

const SEARCH_SERVICE_URL = (process.env.SEARCH_SERVICE_URL || 'https://search.wallwidgy.app').replace(/\/+$/, '')
const MAX_IMAGE_BYTES = 2 * 1024 * 1024 // 2 MB
const LLAMA_VISION_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct'

const CAPTION_PROMPT =
  'List ONLY comma-separated search keywords for this wallpaper (10 to 16 short terms, max 30 words total, no sentences, no numbering, no intro). Include: dominant background color, accent color names, art style or medium (anime, digital painting, 3D render, photo, minimalist vector, pixel art), lighting, mood, main subject, setting, and composition.'

const FILLER_STOPWORDS = new Set([
  'this', 'that', 'these', 'those', 'image', 'depicts', 'shows', 'showing',
  'showcasing', 'featuring', 'features', 'feature', 'picture', 'photo', 'photograph',
  'wallpaper', 'screen', 'screenshot', 'mobile', 'phone', 'home', 'displaying',
  'predominantly', 'primarily', 'mostly', 'slightly', 'very', 'with', 'from',
  'into', 'onto', 'over', 'under', 'near', 'next', 'around', 'there', 'here',
  'which', 'while', 'where', 'have', 'has', 'background', 'foreground', 'design',
  'style', 'color', 'colors', 'tones', 'tone', 'overall', 'visual', 'scene',
  'appears', 'looks', 'like', 'some', 'many', 'more', 'other', 'such', 'also',
  'and', 'the', 'for', 'are', 'but', 'not', 'its', 'their', 'can', 'will',
  'against', 'creating', 'giving', 'making', 'adding', 'accent', 'accents',
  'medium', 'composition', 'lighting', 'mood', 'setting', 'subject', 'main',
])

interface RemoteSearchHit {
  id: string
  score: number
}

async function getAiBinding(): Promise<{ run: (model: string, input: any) => Promise<any> } | null> {
  try {
    const { getCloudflareContext } = await import('@opennextjs/cloudflare')
    const context = await getCloudflareContext({ async: true })
    const env = context.env as Record<string, any> | undefined
    return env?.AI && typeof env.AI.run === 'function' ? env.AI : null
  } catch {
    return null
  }
}

function cleanCaption(raw: unknown): string {
  const unwrap = (v: any): unknown =>
    v && typeof v === 'object' && 'result' in v && v.result != null ? v.result : v
  const obj = unwrap(raw)
  const text =
    typeof obj === 'string'
      ? obj
      : obj && typeof obj === 'object'
        ? String(
          (obj as any).response ??
          (obj as any).answer ??
          (obj as any).caption ??
          (obj as any).description ??
          (obj as any).text ??
          (obj as any).choices?.[0]?.message?.content ??
          (obj as any).choices?.[0]?.text ??
          ''
        )
        : ''
  return text
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\b(keywords?|tags?|here are|sure|description)\s*:/gi, '')
    .replace(/\n+/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/^[,.\s-]+|[,.\s-]+$/g, '')
    .trim()
    .slice(0, 260)
}

function toSearchKeywords(caption: string): string {
  const cleaned = caption
    .toLowerCase()
    .replace(/[^a-z0-9,\s-]/g, ' ')
    .replace(/[-_]+/g, ' ')
  const rawTokens = cleaned.split(/[\s,]+/).filter((t) => t.length >= 3 && !FILLER_STOPWORDS.has(t))
  const seen = new Set<string>()
  const unique: string[] = []
  for (const tok of rawTokens) {
    if (seen.has(tok)) continue
    seen.add(tok)
    unique.push(tok)
    if (unique.length >= 18) break
  }
  return unique.join(' ').trim()
}

async function captionImage(
  ai: { run: (model: string, input: any) => Promise<any> },
  bytes: Uint8Array,
  _mimeType: string
): Promise<{ caption: string; model: string }> {
  const res = await ai.run(LLAMA_VISION_MODEL, {
    prompt: CAPTION_PROMPT,
    image: Array.from(bytes),
    max_tokens: 96,
    temperature: 0.2,
  })
  const caption = cleanCaption(res)
  if (caption.length < 4) {
    throw new Error('Llama 3.2 Vision returned an empty caption')
  }
  return { caption, model: LLAMA_VISION_MODEL }
}

async function fetchSemanticHits(query: string, limit: number): Promise<RemoteSearchHit[] | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6500)
  try {
    const res = await fetch(
      `${SEARCH_SERVICE_URL}/search?q=${encodeURIComponent(query)}&limit=${limit}&min_score=0.35`,
      { signal: controller.signal, cache: 'no-store' }
    )
    if (!res.ok) return null
    const json = await res.json().catch(() => null)
    if (!json || !Array.isArray(json.results)) return null
    return json.results
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export async function POST(request: NextRequest) {
  try {
    const url = new URL(request.url)
    const limitParam = url.searchParams.get('limit')
    const limit = Math.min(60, Math.max(1, parseInt(limitParam || '48', 10) || 48))

    const contentType = request.headers.get('content-type') || ''
    let imageBytes: Uint8Array | null = null
    let mimeType = 'image/jpeg'

    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData()
      const file = form.get('image')
      if (file && typeof (file as any).arrayBuffer === 'function') {
        const blob = file as Blob
        if (blob.type && blob.type.startsWith('image/')) mimeType = blob.type
        const buf = await blob.arrayBuffer()
        imageBytes = new Uint8Array(buf)
      }
    } else if (contentType.startsWith('image/')) {
      mimeType = contentType.split(';')[0].trim()
      const buf = await request.arrayBuffer()
      imageBytes = new Uint8Array(buf)
    }

    if (!imageBytes || imageBytes.byteLength < 256) {
      return NextResponse.json({ error: 'Missing or invalid image' }, { status: 400 })
    }
    if (imageBytes.byteLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Image too large (max 2 MB)' }, { status: 413 })
    }

    const ai = await getAiBinding()
    if (!ai) {
      return NextResponse.json(
        { error: 'Workers AI binding unavailable', results: [], mode: 'unavailable' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const { caption, model } = await captionImage(ai, imageBytes, mimeType)
    const searchQuery = toSearchKeywords(caption) || caption
    const semanticHits = await fetchSemanticHits(searchQuery, Math.min(120, Math.max(limit * 2, 60)))

    const indexData = await fetchIndexJson().catch(() => null)
    if (semanticHits && semanticHits.length > 0) {
      let finalResults: RemoteSearchHit[] = semanticHits.slice(0, limit)

      // Lightly boost items whose explicit VLM tags/colors match the extracted keywords
      if (Array.isArray(indexData) && indexData.length > 0) {
        const byId = new Map<string, any>()
        for (const item of indexData) {
          if (item?.file_name) byId.set(String(item.file_name), item)
        }
        const lowerQ = searchQuery.toLowerCase()
        const terms = lowerQ.split(/\s+/).filter((t) => t.length > 2)
        finalResults = semanticHits
          .filter((h) => h?.id && byId.has(h.id))
          .map((h) => {
            const localScore = scoreWallpaperSearchItem(byId.get(h.id), lowerQ, terms)
            return {
              id: h.id,
              score: Number((h.score + Math.min(0.32, localScore * 0.08)).toFixed(4)),
            }
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, limit)
      }

      return NextResponse.json(
        { query: searchQuery, rawCaption: caption, model, mode: 'vision-bge', results: finalResults },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    // Fallback: rank directly against index.json metadata if BGE server is unreachable
    if (Array.isArray(indexData) && indexData.length > 0) {
      const ranked = rankWallpapersSmart(indexData, searchQuery.toLowerCase(), limit)
      const results = ranked
        .filter((item: any) => item?.file_name)
        .map((item: any, idx: number) => ({
          id: String(item.file_name),
          score: Number(Math.max(0.1, 0.9 - idx * 0.015).toFixed(4)),
        }))
      return NextResponse.json(
        { query: searchQuery, rawCaption: caption, model, mode: 'vision-local', results },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    return NextResponse.json(
      { query: caption, model, mode: 'empty', results: [] },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Image search failed'
    console.error('search-by-image error:', message)
    return NextResponse.json(
      { error: message, results: [], mode: 'error' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
