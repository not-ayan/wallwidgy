import { NextResponse } from 'next/server'
import { fetchGridIndexString } from '@/lib/wallpapers'

export const revalidate = 3600

export async function GET() {
  try {
    const gridJsonString = await fetchGridIndexString()

    if (!gridJsonString || gridJsonString === '[]') {
      return NextResponse.json({ error: 'Wallpapers grid index is empty or failed to load' }, {
        status: 502,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      })
    }

    return new Response(gridJsonString, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
      },
    })
  } catch (error) {
    console.error('Error fetching wallpapers grid index:', error)
    return NextResponse.json({ error: 'Failed to load wallpapers grid index' }, {
      status: 500,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    })
  }
}
