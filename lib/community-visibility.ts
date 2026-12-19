import { headers } from 'next/headers'

/**
 * Web Community pages (/community, /community/submit, /admin/community) stay hidden
 * on live production until the Android app update ships, while remaining visible
 * on localhost / development or when NEXT_PUBLIC_ENABLE_WEB_COMMUNITY=1 is set.
 * Android Bearer endpoints (/api/v1/app/community/*) remain active in all environments.
 */
export async function isWebCommunityVisible(): Promise<boolean> {
  if (process.env.NEXT_PUBLIC_ENABLE_WEB_COMMUNITY === '1') return true
  if (process.env.NODE_ENV !== 'production') return true

  try {
    const h = await headers()
    const host = (h.get('x-forwarded-host') || h.get('host') || '').toLowerCase()
    if (
      host.startsWith('localhost') ||
      host.startsWith('127.0.0.1') ||
      host.startsWith('[::1]')
    ) {
      return true
    }
  } catch {
    // Ignore when headers() is unavailable outside a request
  }

  return false
}
