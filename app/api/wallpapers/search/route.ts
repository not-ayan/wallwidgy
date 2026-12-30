import { NextRequest, NextResponse } from 'next/server'
import { fetchIndexJson } from '@/lib/wallpapers'
import { rankWallpapersSmart, scoreWallpaperSearchItem } from '@/lib/smart-search'

export const dynamic = 'force-dynamic'

const SEARCH_SERVICE_URL = (process.env.SEARCH_SERVICE_URL || 'https://search.wallwidgy.app').replace(/\/+$/, '')

interface RemoteSearchHit {
  id: string
  score: number
}

async function fetchSemanticHits(query: string, limit: number): Promise<RemoteSearchHit[] | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 1800)
  try {
    const res = await fetch(
      `${SEARCH_SERVICE_URL}/search?q=${encodeURIComponent(query)}&limit=${limit}&min_score=0.45`,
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

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') || '').toLowerCase().trim()
    const countParam = url.searchParams.get('count')
    const parsedCount = countParam !== null ? parseInt(countParam, 10) : 10
    if (Number.isNaN(parsedCount)) {
      return NextResponse.json(
        { error: 'Invalid count parameter' },
        { status: 400 }
      )
    }
    const count = Math.min(100, Math.max(1, parsedCount))

    const data = await fetchIndexJson()
    if (!data || !Array.isArray(data) || data.length === 0) {
      return NextResponse.json(
        { error: 'Wallpapers index temporarily unavailable', wallpapers: [] },
        { status: 502, headers: { 'Cache-Control': 'no-store' } }
      )
    }

    if (!q) {
      return NextResponse.json({ wallpapers: data.slice(0, count), mode: 'default' }, {
        headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' }
      })
    }

    const semanticHits = await fetchSemanticHits(q, Math.min(200, Math.max(count * 3, 60)))
    if (semanticHits && semanticHits.length > 0) {
      const byId = new Map<string, any>()
      for (const item of data) {
        if (item?.file_name) byId.set(String(item.file_name), item)
      }
      const terms = q.split(/\s+/).filter(Boolean)
      const scoreMap = new Map<string, number>()

      for (const hit of semanticHits) {
        if (hit?.id && byId.has(hit.id)) {
          const item = byId.get(hit.id)
          const localScore = scoreWallpaperSearchItem(item, q, terms)
          const blended = hit.score + Math.min(0.45, localScore * 0.14)
          scoreMap.set(hit.id, blended)
        }
      }

      // Also pull strong direct/color/exact hits that BGE might rank lower
      const localTop = rankWallpapersSmart(data, q, count)
      for (const item of localTop) {
        const id = String(item.file_name || '')
        if (!id || scoreMap.has(id)) continue
        const localScore = scoreWallpaperSearchItem(item, q, terms)
        if (localScore >= 1.1) {
          scoreMap.set(id, 0.50 + Math.min(0.45, localScore * 0.14))
        }
      }

      const ranked = Array.from(scoreMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, count)
        .map(([id]) => byId.get(id))
        .filter(Boolean)

      return NextResponse.json(
        { wallpapers: ranked, mode: 'semantic' },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
          },
        }
      )
    }

    const matches = rankWallpapersSmart(data, q, count)

    return NextResponse.json(
      { wallpapers: matches, mode: 'local' },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    )
  } catch (error) {
    console.error('Search error:', error)
    return NextResponse.json({ error: 'Search failed' }, { status: 500 })
  }
}

