import { NextRequest, NextResponse } from 'next/server'
import { fetchIndexJson } from '@/lib/wallpapers'

export const dynamic = 'force-dynamic'

const SEARCH_SERVICE_URL = (process.env.SEARCH_SERVICE_URL || 'https://search.wallwidgy.app').replace(/\/+$/, '')

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url)
    const id = (url.searchParams.get('id') || '').trim()
    const limitParam = url.searchParams.get('limit')
    const limit = Math.min(48, Math.max(1, parseInt(limitParam || '16', 10) || 16))
    if (!id) {
      return NextResponse.json({ error: 'Missing id parameter' }, { status: 400 })
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12000)
    let hits: { id: string; score: number }[] = []
    try {
      const res = await fetch(
        `${SEARCH_SERVICE_URL}/similar?id=${encodeURIComponent(id)}&limit=${limit}`,
        { signal: controller.signal, cache: 'no-store' }
      )
      if (!res.ok) {
        return NextResponse.json(
          { wallpapers: [], mode: 'unavailable' },
          { status: 502, headers: { 'Cache-Control': 'no-store' } }
        )
      }
      const json = await res.json().catch(() => null)
      if (Array.isArray(json?.results)) {
        hits = json.results
      }
    } finally {
      clearTimeout(timeout)
    }

    const data = await fetchIndexJson()
    const byId = new Map<string, any>()
    for (const item of data || []) {
      if (item?.file_name) byId.set(String(item.file_name), item)
    }

    const wallpapers = hits
      .map((h) => {
        const item = byId.get(h.id)
        return item ? { ...item, similarity: h.score } : null
      })
      .filter(Boolean)

    return NextResponse.json(
      { id, wallpapers, mode: 'siglip' },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    )
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json(
        { error: 'Similar lookup timed out', wallpapers: [], mode: 'timeout' },
        { status: 504, headers: { 'Cache-Control': 'no-store' } }
      )
    }
    console.error('Similar error:', error)
    return NextResponse.json({ error: 'Similar lookup failed', wallpapers: [] }, { status: 500 })
  }
}
