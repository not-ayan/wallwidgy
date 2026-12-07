import { NextResponse } from 'next/server'
import { fetchIndexJson } from '@/lib/wallpapers'

export const dynamic = 'force-dynamic'

// Helper: Pick N random items efficiently without cloning/shuffling the full array
function pickRandom<T>(array: T[], count: number): T[] {
  const n = array.length
  if (n <= count) return array.slice()
  
  const result: T[] = []
  const chosenIndices = new Set<number>()
  
  while (result.length < count && chosenIndices.size < n) {
    const idx = Math.floor(Math.random() * n)
    if (!chosenIndices.has(idx)) {
      chosenIndices.add(idx)
      result.push(array[idx])
    }
  }
  return result
}


export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    
    // Parse query parameters
    const type = url.searchParams.get('type')?.toLowerCase() // 'desktop' | 'mobile'
    const category = url.searchParams.get('category')
    const color = url.searchParams.get('color')?.toLowerCase()
    const countParam = url.searchParams.get('count')
    const parsedCount = countParam !== null ? parseInt(countParam, 10) : 1
    if (Number.isNaN(parsedCount)) {
      return NextResponse.json(
        { error: 'Count must be a valid integer between 1 and 10' },
        { status: 400 }
      )
    }
    const count = Math.min(10, Math.max(1, parsedCount))

    // Fetch wallpapers from index.json (same as categories page)
    const indexData = await fetchIndexJson()
    if (!Array.isArray(indexData) || indexData.length === 0) {
      return NextResponse.json(
        { error: 'Wallpapers index temporarily unavailable' },
        { status: 502, headers: { 'Cache-Control': 'no-store' } }
      )
    }
    let wallpaperItems = indexData

    // Filter by category if specified
    if (category) {
      wallpaperItems = indexData.filter((item: any) => 
        item.category === `#${category}`
      )
      
      if (wallpaperItems.length === 0) {
        return NextResponse.json(
          { error: `Category '${category}' not found` }, 
          { status: 404 }
        )
      }
    }

    // Filter by color if specified
    if (color) {
      const targetColor = color.trim()
      wallpaperItems = wallpaperItems.filter((item: any) => {
        if (!item || !item.data) return false
        const primary = item.data.primary_colors
        const secondary = item.data.secondary_colors
        for (const src of [primary, secondary]) {
          if (Array.isArray(src)) {
            if (src.some((c: unknown) => typeof c === 'string' && c.trim().toLowerCase() === targetColor)) {
              return true
            }
          } else if (typeof src === 'string') {
            const parts = src.toLowerCase().split(/[\s,]+/)
            if (parts.includes(targetColor)) return true
          }
        }
        return false
      })
      
      if (wallpaperItems.length === 0) {
        return NextResponse.json(
          { error: `No wallpapers found with color '${color}'` }, 
          { status: 404 }
        )
      }
    }

    if (wallpaperItems.length === 0) {
      return NextResponse.json(
        { error: 'No wallpapers found' }, 
        { status: 404 }
      )
    }

    // Filter by type if specified (using orientation from index data)
    if (type === 'mobile' || type === 'desktop') {
      const targetOrientation = type === 'mobile' ? 'Mobile' : 'Desktop'
      wallpaperItems = wallpaperItems.filter((item: any) => item.orientation === targetOrientation)
      if (wallpaperItems.length === 0) {
        return NextResponse.json(
          { error: `No wallpapers found for type '${type}' matching the active filters` },
          { status: 404 }
        )
      }
    }

    // Select requested count of items randomly without heavy full-array shuffling
    const selectedItems = pickRandom(wallpaperItems, count)


    // Convert items to GitHub raw URLs
    const STORAGE_MAIN_BASE_URL =
      process.env.WALLWIDGY_MAIN_BASE_URL || "https://raw.githubusercontent.com/not-ayan/storage/main/main"

    const wallpapers = selectedItems.map((item: any) => {
      const mainName = item.file_main_name || item.file_name
      return `${STORAGE_MAIN_BASE_URL}/${mainName}`
    })

    // Prepare response
    const response = NextResponse.json({
      wallpapers,
      count: wallpapers.length,
      category: category || 'all',
      type: type || 'all',
      color: color || 'all'
    })

    // Add CORS headers for cross-origin access
    response.headers.set('Access-Control-Allow-Origin', '*')
    response.headers.set('Access-Control-Allow-Methods', 'GET')
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type')
    response.headers.set('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=59')

    return response

  } catch (error) {
    console.error('API Error:', error)
    console.error('Error details:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    })
    return NextResponse.json(
      { 
        error: 'Internal server error',
        debug: process.env.NODE_ENV === 'development' ? error instanceof Error ? error.message : 'Unknown error' : undefined
      }, 
      { status: 500 }
    )
  }
}

// Handle preflight requests for CORS
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  })
}
