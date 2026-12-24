/**
 * Web Community pages (/community, /community/submit, /admin/community) are now live
 * on production as of Wallwidgy v2.0. Set NEXT_PUBLIC_ENABLE_WEB_COMMUNITY=0 to hide them.
 * Android Bearer endpoints (/api/v1/app/community/*) remain active in all environments.
 */
export async function isWebCommunityVisible(): Promise<boolean> {
  if (process.env.NEXT_PUBLIC_ENABLE_WEB_COMMUNITY === '0') return false
  return true
}
