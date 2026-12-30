let cachedRawData: any[] | null = null
let cachedCleanData: any[] | null = null
let cachedCleanJsonString: string | null = null
let cachedGridData: any[] | null = null
let cachedGridJsonString: string | null = null
let cachedWallpaperMap: Map<string, any> | null = null
let fetchPromise: Promise<any[]> | null = null
let lastFetchedTime = 0
const CACHE_TTL = 3600 * 1000 // Cache in memory for 1 hour

export function resetServerWallpapersCache() {
  cachedRawData = null
  cachedCleanData = null
  cachedCleanJsonString = null
  cachedGridData = null
  cachedGridJsonString = null
  cachedWallpaperMap = null
  fetchPromise = null
  lastFetchedTime = 0
}

function processData(rawData: any[]) {
  cachedRawData = rawData
  
  // Build clean data & map once
  const cleanData = rawData.map((item: any) => ({
    file_name: item.file_name,
    file_cache_name: item.file_cache_name,
    file_main_name: item.file_main_name,
    width: item.width,
    height: item.height,
    resolution: item.resolution,
    orientation: item.orientation,
    timestamp: item.timestamp,
    category: item.category,
    data: item.data ? {
      title: item.data.title,
      art_style: item.data.art_style,
      series: item.data.series,
      character_names: item.data.character_names,
      character_details: item.data.character_details,
      primary_colors: item.data.primary_colors,
      secondary_colors: item.data.secondary_colors,
      color_palette: item.data.color_palette,
      mood: item.data.mood,
      technique: item.data.technique,
      environment: item.data.environment,
      lighting: item.data.lighting,
      composition: item.data.composition,
      art_quality: item.data.art_quality,
      style_influences: item.data.style_influences,
      type: item.data.type,
      tags: item.data.tags,
      category: item.data.category,
      objects: item.data.objects,
      textures: item.data.textures,
      scene_description: item.data.scene_description,
    } : undefined
  }))

  cachedCleanData = cleanData
  cachedGridData = rawData.map((item: any) => ({
    file_name: item.file_name,
    file_cache_name: item.file_cache_name,
    file_main_name: item.file_main_name,
    width: item.width,
    height: item.height,
    resolution: item.resolution,
    orientation: item.orientation,
    timestamp: item.timestamp,
    category: item.category,
    data: item.data ? {
      primary_colors: item.data.primary_colors,
      secondary_colors: item.data.secondary_colors,
    } : undefined,
  }))
  // Compute serialized JSON lazily only when /api/wallpapers/index needs the string
  cachedCleanJsonString = null
  cachedGridJsonString = null

  const map = new Map<string, any>()
  for (const item of rawData) {
    if (item.file_name) {
      map.set(item.file_name.toLowerCase(), item)
      const nameWithoutExt = item.file_name.replace(/\.[^/.]+$/, "").toLowerCase()
      if (!map.has(nameWithoutExt)) {
        map.set(nameWithoutExt, item)
      }
    }
  }
  cachedWallpaperMap = map
  lastFetchedTime = Date.now()
}

const INDEX_SOURCES = [
  'https://cdn.jsdelivr.net/gh/not-ayan/storage@main/index.json',
  'https://fastly.jsdelivr.net/gh/not-ayan/storage@main/index.json',
  'https://raw.githubusercontent.com/not-ayan/storage/main/index.json',
] as const

export async function fetchIndexJson(): Promise<any[]> {
  const now = Date.now()
  if (cachedRawData && cachedRawData.length > 0 && (now - lastFetchedTime < CACHE_TTL)) {
    return cachedRawData
  }
  if (fetchPromise) {
    return fetchPromise
  }

  fetchPromise = (async () => {
    let lastError: unknown = null
    try {
      for (const sourceUrl of INDEX_SOURCES) {
        try {
          const response = await fetch(sourceUrl, {
            headers: {
              'Accept': 'application/json',
              'User-Agent': 'WallWidgy/1.0',
            },
          })
          if (!response.ok) {
            lastError = new Error(`Failed to load index.json from GitHub, status: ${response.status}`)
            continue
          }
          const data = await response.json()
          if (Array.isArray(data) && data.length > 0) {
            processData(data)
            return data
          }
        } catch (err) {
          lastError = err
        }
      }
      if (lastError) {
        console.error("Error fetching index.json in fetchIndexJson:", lastError)
      }
      return cachedRawData || []
    } finally {
      fetchPromise = null
    }
  })()

  return fetchPromise
}

export async function fetchCleanIndexString(): Promise<string> {
  const now = Date.now()
  if (cachedCleanJsonString && (now - lastFetchedTime < CACHE_TTL)) {
    return cachedCleanJsonString
  }
  if (!cachedCleanData || (now - lastFetchedTime >= CACHE_TTL)) {
    await fetchIndexJson()
  }
  if (!cachedCleanData) return '[]'
  if (!cachedCleanJsonString) {
    cachedCleanJsonString = JSON.stringify(cachedCleanData)
  }
  return cachedCleanJsonString
}

export async function fetchGridIndexString(): Promise<string> {
  const now = Date.now()
  if (cachedGridJsonString && (now - lastFetchedTime < CACHE_TTL)) {
    return cachedGridJsonString
  }
  if (!cachedGridData || (now - lastFetchedTime >= CACHE_TTL)) {
    await fetchIndexJson()
  }
  if (!cachedGridData) return '[]'
  if (!cachedGridJsonString) {
    cachedGridJsonString = JSON.stringify(cachedGridData)
  }
  return cachedGridJsonString
}

export async function fetchCleanIndexJson(): Promise<any[]> {
  const now = Date.now()
  if (cachedCleanData && (now - lastFetchedTime < CACHE_TTL)) {
    return cachedCleanData
  }
  await fetchIndexJson()
  return cachedCleanData || []
}

export async function findWallpaperByName(name: string): Promise<any | null> {
  await fetchIndexJson()
  if (!cachedWallpaperMap) return null
  const decoded = decodeURIComponent(name).toLowerCase()
  return cachedWallpaperMap.get(decoded) || null
}

