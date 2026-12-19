import { NextRequest, NextResponse } from 'next/server'
import {
  APP_COMMUNITY_MEDIA_BASE,
  appCommunityErrorResponse,
  requireAppCommunityUser,
  resolveAppCommunityAuthor,
} from '@/lib/app-community-auth'
import {
  createCommunitySubmission,
  listApprovedCommunitySubmissions,
  parseMultipartCommunityUpload,
  type CommunitySort,
} from '@/lib/community'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: NextRequest) {
  try {
    const user = await requireAppCommunityUser(request)
    const { searchParams } = new URL(request.url)
    const sortParam = searchParams.get('sort')
    const sort: CommunitySort =
      sortParam === 'popular' || sortParam === 'downloads' ? sortParam : 'newest'

    const data = await listApprovedCommunitySubmissions({
      viewerUserId: user.userId,
      category: searchParams.get('category'),
      orientation: searchParams.get('orientation'),
      sort,
      query: searchParams.get('q'),
      limit: Number(searchParams.get('limit') || 40),
      offset: Number(searchParams.get('offset') || 0),
      mediaApiBase: APP_COMMUNITY_MEDIA_BASE,
    })

    return NextResponse.json(
      { ...data, isAdmin: user.isAdmin },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (err) {
    return appCommunityErrorResponse(err, 'Failed to load community wallpapers')
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAppCommunityUser(request)
    const [upload, author] = await Promise.all([
      parseMultipartCommunityUpload(request),
      resolveAppCommunityAuthor(user.userId),
    ])
    const submission = await createCommunitySubmission({
      author,
      metadata: upload.metadata,
      fullBytes: upload.fullBytes,
      fullMimeType: upload.fullMimeType,
      thumbBytes: upload.thumbBytes,
      thumbMimeType: upload.thumbMimeType,
      mediaApiBase: APP_COMMUNITY_MEDIA_BASE,
    })
    return NextResponse.json(
      { submission },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    return appCommunityErrorResponse(err, 'Failed to submit wallpaper')
  }
}
