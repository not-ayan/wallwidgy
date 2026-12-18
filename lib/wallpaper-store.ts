"use client"

export interface Wallpaper {
  sha: string
  name: string
  width: number
  height: number
  preview_url: string
  download_url: string
  resolution: string
  tag: "Desktop" | "Mobile"
  platform: "Desktop" | "Mobile"
  uploadDate: Date
  format?: string
  category?: string
  colors?: string[]
}

export interface AvailableColor {
  name: string
  hex: string
}

const COLOR_MAP: Record<string, string> = {
  darkslategray: '#2F4F4F',
  black: '#000000',
  red: '#FF0000',
  green: '#00FF00',
  blue: '#0000FF',
  white: '#FFFFFF',
  yellow: '#FFFF00',
  cyan: '#00FFFF',
  magenta: '#FF00FF',
  gray: '#808080',
  grey: '#808080',
  silver: '#C0C0C0',
  maroon: '#800000',
  olive: '#808000',
  purple: '#800080',
  teal: '#008080',
  navy: '#000080',
  orange: '#FFA500',
  brown: '#A52A2A',
  gold: '#FFD700',
  pink: '#FFC0CB',
  violet: '#EE82EE',
  indigo: '#4B0082',
}

export interface SearchableWallpaperItem {
  wallpaper: {
    sha: string
    name: string
    download_url: string
    preview_url: string
    resolution: string
    platform: "Desktop" | "Mobile"
    width: number
    height: number
  }
  hasData: boolean
  searchBlob: string
}

// Module-level in-memory singletons to prevent redundant network requests and CPU cycles
let rawDataCache: any[] | null = null
let rawDataPromise: Promise<any[]> | null = null
let compactDataCache: any[] | null = null
let compactDataPromise: Promise<any[]> | null = null
let parsedWallpapersCache: Wallpaper[] | null = null
let derivedColorsCache: AvailableColor[] | null = null
let parsedPromise: Promise<{ wallpapers: Wallpaper[]; availableColors: AvailableColor[] }> | null = null
let searchableCache: SearchableWallpaperItem[] | null = null

const SESSION_CACHE_KEY = 'wallwidgy_raw_index_v1'
const SESSION_CACHE_TIMESTAMP_KEY = 'wallwidgy_raw_index_timestamp_v1'
const COMPACT_SESSION_CACHE_KEY = 'wallwidgy_grid_index_v1'
const COMPACT_SESSION_CACHE_TIMESTAMP_KEY = 'wallwidgy_grid_index_timestamp_v1'
const SESSION_CACHE_TTL = 3600 * 1000 // 1 hour

function encodeStoragePath(pathValue: string): string {
  return pathValue
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

export function resetWallpaperStoreCache() {
  rawDataCache = null
  rawDataPromise = null
  compactDataCache = null
  compactDataPromise = null
  parsedWallpapersCache = null
  derivedColorsCache = null
  parsedPromise = null
  searchableCache = null
}

/**
 * Fetches and caches the raw JSON index from our compressed API route with fallbacks.
 * Deduplicates in-flight requests and caches across the session.
 * Never caches empty responses so failed loads can always be retried.
 */
export async function getCompactWallpaperIndex(): Promise<any[]> {
  if (rawDataCache && rawDataCache.length > 0) {
    return rawDataCache
  }
  if (compactDataCache && compactDataCache.length > 0) {
    return compactDataCache
  }
  if (compactDataPromise) {
    return compactDataPromise
  }

  if (typeof window !== 'undefined') {
    try {
      const cached = sessionStorage.getItem(COMPACT_SESSION_CACHE_KEY)
      const timestamp = sessionStorage.getItem(COMPACT_SESSION_CACHE_TIMESTAMP_KEY)
      if (cached && timestamp && Date.now() - parseInt(timestamp, 10) < SESSION_CACHE_TTL) {
        const parsed = JSON.parse(cached)
        if (Array.isArray(parsed) && parsed.length > 0) {
          compactDataCache = parsed
          return parsed
        }
      }
    } catch {
      // Ignore sessionStorage read failures
    }
  }

  compactDataPromise = (async () => {
    try {
      let data: any[] = []

      try {
        const res = await fetch('/api/wallpapers/grid')
        if (res.ok) {
          const json = await res.json()
          if (Array.isArray(json) && json.length > 0) {
            data = json
          }
        }
      } catch (err) {
        console.warn('Could not load compact wallpaper index route:', err)
      }

      if (data.length === 0) {
        const fallbackRes = await fetch('https://cdn.jsdelivr.net/gh/not-ayan/storage@main/index.json')
        if (fallbackRes.ok) {
          const json = await fallbackRes.json()
          if (Array.isArray(json) && json.length > 0) {
            data = json
          }
        }
      }

      if (!Array.isArray(data) || data.length === 0) {
        throw new Error('Failed to fetch wallpaper index: all endpoints returned empty or failed')
      }

      compactDataCache = data

      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(COMPACT_SESSION_CACHE_KEY, JSON.stringify(data))
          sessionStorage.setItem(COMPACT_SESSION_CACHE_TIMESTAMP_KEY, Date.now().toString())
        } catch {
          // Ignore quota exceeded error
        }
      }

      return data
    } catch (err) {
      console.error('Error loading compact wallpaper index:', err)
      return compactDataCache || []
    } finally {
      compactDataPromise = null
    }
  })()

  return compactDataPromise
}

export async function getRawWallpaperIndex(): Promise<any[]> {
  // 1. In-memory cache hit
  if (rawDataCache && rawDataCache.length > 0) {
    return rawDataCache
  }
  if (compactDataCache && compactDataCache.length > 0) {
    return compactDataCache
  }

  // 2. In-flight promise deduplication
  if (rawDataPromise) {
    return rawDataPromise
  }

  // 3. SessionStorage cache hit
  if (typeof window !== 'undefined') {
    try {
      const cached = sessionStorage.getItem(SESSION_CACHE_KEY)
      const timestamp = sessionStorage.getItem(SESSION_CACHE_TIMESTAMP_KEY)
      if (cached && timestamp && Date.now() - parseInt(timestamp, 10) < SESSION_CACHE_TTL) {
        const parsed = JSON.parse(cached)
        if (Array.isArray(parsed) && parsed.length > 0) {
          rawDataCache = parsed
          return parsed
        }
      }
    } catch {
      // Ignore sessionStorage read failures (quota or privacy mode)
    }
  }

  // 4. Fetch from network
  rawDataPromise = (async () => {
    try {
      let data: any[] = []

      // First attempt: internal compressed route
      try {
        const res = await fetch('/api/wallpapers/index')
        if (res.ok) {
          const json = await res.json()
          if (Array.isArray(json) && json.length > 0) {
            data = json
          }
        }
      } catch (err) {
        console.warn('Could not load internal wallpaper index route:', err)
      }

      // Fallback: direct GitHub Raw if local API is unreachable or returned empty array
      if (data.length === 0) {
        console.info('Local index empty or unreachable, falling back to direct GitHub raw...')
        const fallbackRes = await fetch('https://raw.githubusercontent.com/not-ayan/storage/main/index.json')
        if (fallbackRes.ok) {
          const json = await fallbackRes.json()
          if (Array.isArray(json) && json.length > 0) {
            data = json
          }
        }
      }

      if (!Array.isArray(data) || data.length === 0) {
        throw new Error('Failed to fetch wallpaper index: all endpoints returned empty or failed')
      }

      rawDataCache = data

      // Persist to sessionStorage for instant sub-page and back-button loads
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(data))
          sessionStorage.setItem(SESSION_CACHE_TIMESTAMP_KEY, Date.now().toString())
        } catch {
          // Ignore quota exceeded error
        }
      }

      return data
    } catch (err) {
      console.error('Error loading wallpaper index:', err)
      return rawDataCache || []
    } finally {
      rawDataPromise = null
    }
  })()

  return rawDataPromise
}

/**
 * Returns structured wallpapers and colors parsed and transformed once in memory.
 * Rejects if no wallpapers could be fetched so callers enter error/retry state
 * instead of poisoning the in-memory cache with an empty array.
 */
export async function getParsedWallpapers(): Promise<{
  wallpapers: Wallpaper[]
  availableColors: AvailableColor[]
}> {
  if (parsedWallpapersCache && parsedWallpapersCache.length > 0 && derivedColorsCache) {
    return {
      wallpapers: parsedWallpapersCache,
      availableColors: derivedColorsCache,
    }
  }

  if (parsedPromise) {
    return parsedPromise
  }

  parsedPromise = (async () => {
    try {
      const rawData = await getCompactWallpaperIndex()
      if (!Array.isArray(rawData) || rawData.length === 0) {
        throw new Error('Failed to load wallpapers index. Please retry.')
      }

      const uniqueColors = new Set<string>()

      const sortable = rawData.map((item: any) => {
        const primaryColors = item.data?.primary_colors
        const secondaryColors = item.data?.secondary_colors
        const colorsList: string[] = []

        const processColorVal = (val: any) => {
          if (Array.isArray(val)) {
            for (let i = 0; i < val.length; i++) {
              const c = val[i]
              if (c && typeof c === 'string') {
                const cleaned = c.toLowerCase().trim()
                if (cleaned) {
                  colorsList.push(cleaned)
                  uniqueColors.add(cleaned)
                }
              }
            }
          } else if (typeof val === 'string') {
            const parts = val.split(/[\s,]+/)
            for (let i = 0; i < parts.length; i++) {
              const cleaned = parts[i].toLowerCase().trim()
              if (cleaned) {
                colorsList.push(cleaned)
                uniqueColors.add(cleaned)
              }
            }
          }
        }

        processColorVal(primaryColors)
        processColorVal(secondaryColors)

        const uploadDate = new Date(item.timestamp)
        const timeMs = uploadDate.getTime() || 0
        const dotIdx = typeof item.file_name === 'string' ? item.file_name.lastIndexOf('.') : -1

        const cachePath = encodeStoragePath(item.file_cache_name || `${item.file_name}.webp`)
        const mainPath = encodeStoragePath(item.file_main_name || `${item.file_name}.png`)

        const wallpaper: Wallpaper = {
          sha: item.file_name,
          name: item.file_name,
          width: item.width,
          height: item.height,
          preview_url: `https://cdn.jsdelivr.net/gh/not-ayan/storage@main/cache/${cachePath}`,
          download_url: `https://raw.githubusercontent.com/not-ayan/storage/main/main/${mainPath}`,
          resolution: item.resolution,
          tag: item.orientation,
          platform: item.orientation,
          uploadDate,
          format: dotIdx >= 0 ? item.file_name.slice(dotIdx + 1) : 'unknown',
          category: item.category,
          colors: colorsList,
        }

        return { wallpaper, timeMs }
      })

      // Sort newest first using precomputed numeric timestamp
      sortable.sort((a, b) => b.timeMs - a.timeMs)
      const wallpapers = sortable.map((entry) => entry.wallpaper)

      const derivedColors: AvailableColor[] = Array.from(uniqueColors).map((color) => ({
        name: color,
        hex: COLOR_MAP[color.toLowerCase()] || '#000000',
      }))

      parsedWallpapersCache = wallpapers
      derivedColorsCache = derivedColors

      return { wallpapers, availableColors: derivedColors }
    } finally {
      parsedPromise = null
    }
  })()

  return parsedPromise
}

/**
 * Returns a pre-indexed list for instant client-side search without per-keystroke allocations.
 */
export async function getSearchableWallpapers(): Promise<SearchableWallpaperItem[]> {
  if (searchableCache && searchableCache.length > 0) {
    return searchableCache
  }

  const rawData = await getRawWallpaperIndex()
  if (!Array.isArray(rawData) || rawData.length === 0) {
    return []
  }

  const entries: SearchableWallpaperItem[] = new Array(rawData.length)
  for (let i = 0; i < rawData.length; i++) {
    const item = rawData[i]
    const mainFileName = item.file_main_name || `${item.file_name}.png`
    const cacheFileName = item.file_cache_name || `${item.file_name}.webp`
    const d = item.data

    let searchBlob = ''
    if (d) {
      const parts: string[] = [
        item.file_name || '',
        item.file_main_name || '',
        d.art_style || '',
        d.series || '',
        d.category || '',
        d.mood || '',
        d.technique || '',
        d.color_palette || '',
        d.scene_description || '',
      ]
      for (const arr of [
        d.character_names,
        d.primary_colors,
        d.secondary_colors,
        d.tags,
        d.objects,
        d.textures,
      ]) {
        if (Array.isArray(arr)) {
          for (let j = 0; j < arr.length; j++) {
            if (typeof arr[j] === 'string') parts.push(arr[j])
          }
        }
      }
      searchBlob = parts.join('\n').toLowerCase()
    }

    entries[i] = {
      wallpaper: {
        sha: item.file_name,
        name: mainFileName,
        download_url: `https://raw.githubusercontent.com/not-ayan/storage/main/main/${encodeStoragePath(mainFileName)}`,
        preview_url: `https://cdn.jsdelivr.net/gh/not-ayan/storage@main/cache/${encodeStoragePath(cacheFileName)}`,
        resolution: item.resolution || `${item.width}x${item.height}`,
        platform: item.orientation === 'Mobile' ? 'Mobile' : 'Desktop',
        width: item.width,
        height: item.height,
      },
      hasData: Boolean(d),
      searchBlob,
    }
  }

  searchableCache = entries
  return entries
}
