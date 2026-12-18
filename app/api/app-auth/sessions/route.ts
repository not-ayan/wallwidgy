import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { listUserAppSessions } from '@/lib/app-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
}

export async function GET() {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
    }

    const sessions = await listUserAppSessions(userId)
    return NextResponse.json({ sessions }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    console.error('Error listing app sessions:', err)
    return NextResponse.json({ error: 'Failed to load sessions' }, { status: 500, headers: NO_STORE_HEADERS })
  }
}

