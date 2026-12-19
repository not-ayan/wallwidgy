import { NextRequest, NextResponse } from 'next/server'
import {
  communityErrorResponse,
  createCommunitySubmission,
  listApprovedCommunitySubmissions,
  parseMultipartCommunityUpload,
  type CommunitySort,
} from '@/lib/community'
import { requireClerkCommunityUser } from '@/lib/community-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: NextRequest) {
  try {
    const user = await requireClerkCommunityUser()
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
      mediaApiBase: '/api/community',
    })

    return NextResponse.json(
      { ...data, isAdmin: user.isAdmin },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (err) {
    return communityErrorResponse(err, 'Failed to load community wallpapers')
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireClerkCommunityUser()
    const upload = await parseMultipartCommunityUpload(request)
    const submission = await createCommunitySubmission({
      author: user.author,
      metadata: upload.metadata,
      fullBytes: upload.fullBytes,
      fullMimeType: upload.fullMimeType,
      thumbBytes: upload.thumbBytes,
      thumbMimeType: upload.thumbMimeType,
      mediaApiBase: '/api/community',
    })
    return NextResponse.json(
      { submission },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    return communityErrorResponse(err, 'Failed to submit wallpaper')
  }
}
