import { NextRequest, NextResponse } from 'next/server'
import {
  AppAuthError,
  exchangeAuthorizationCode,
  refreshAppSession,
} from '@/lib/app-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
}

async function parseTokenRequestBody(request: NextRequest): Promise<Record<string, string>> {
  const contentType = request.headers.get('content-type') || ''
  if (contentType.includes('application/x-www-form-urlencoded')) {
    const text = await request.text()
    const params = new URLSearchParams(text)
    const out: Record<string, string> = {}
    params.forEach((value, key) => {
      out[key] = value
    })
    return out
  }
  const json = await request.json().catch(() => ({}))
  const out: Record<string, string> = {}
  if (json && typeof json === 'object') {
    for (const [key, value] of Object.entries(json)) {
      if (typeof value === 'string') out[key] = value
    }
  }
  return out
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseTokenRequestBody(request)
    const grantType = (body.grant_type || '').trim()
    const clientId = (body.client_id || '').trim()

    if (grantType === 'authorization_code') {
      const tokens = await exchangeAuthorizationCode({
        clientId,
        code: body.code || '',
        redirectUri: body.redirect_uri || '',
        codeVerifier: body.code_verifier || '',
      })
      return NextResponse.json(tokens, { headers: NO_STORE_HEADERS })
    }

    if (grantType === 'refresh_token') {
      const tokens = await refreshAppSession({
        clientId,
        refreshToken: body.refresh_token || '',
      })
      return NextResponse.json(tokens, { headers: NO_STORE_HEADERS })
    }

    return NextResponse.json(
      { error: 'unsupported_grant_type', error_description: 'Supported grants: authorization_code, refresh_token' },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    if (err instanceof AppAuthError) {
      return NextResponse.json(
        { error: err.code, error_description: err.message },
        { status: err.status, headers: NO_STORE_HEADERS }
      )
    }
    console.error('Error in POST /api/app-auth/token:', err)
    return NextResponse.json(
      { error: 'server_error', error_description: 'Failed to process token request' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}

