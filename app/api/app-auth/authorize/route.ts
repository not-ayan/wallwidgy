import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import {
  AppAuthError,
  buildCallbackRedirectUrl,
  createAuthorizationCode,
  validateAuthorizeParams,
} from '@/lib/app-auth'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: 'unauthorized', error_description: 'Sign in with your WallWidgy account first' },
        { status: 401, headers: NO_STORE_HEADERS }
      )
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'Malformed request body' },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    const validated = validateAuthorizeParams({
      clientId: body.client_id,
      redirectUri: body.redirect_uri,
      responseType: body.response_type,
      codeChallenge: body.code_challenge,
      codeChallengeMethod: body.code_challenge_method,
      state: body.state,
      scope: body.scope,
      deviceName: body.device_name,
    })

    const decision = body.decision === 'deny' ? 'deny' : 'allow'
    if (decision === 'deny') {
      const redirectUrl = buildCallbackRedirectUrl(validated.redirectUri, {
        error: 'access_denied',
        error_description: 'The user denied the authorization request',
        state: validated.state,
      })
      return NextResponse.json({ redirectUrl }, { headers: NO_STORE_HEADERS })
    }

    const code = await createAuthorizationCode({
      userId,
      validated,
    })

    const redirectUrl = buildCallbackRedirectUrl(validated.redirectUri, {
      code,
      state: validated.state,
    })

    return NextResponse.json(
      {
        redirectUrl,
        scope: validated.scopeString,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    if (err instanceof AppAuthError) {
      return NextResponse.json(
        { error: err.code, error_description: err.message },
        { status: err.status, headers: NO_STORE_HEADERS }
      )
    }
    console.error('Error in POST /api/app-auth/authorize:', err)
    return NextResponse.json(
      { error: 'server_error', error_description: 'Failed to authorize app session' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}

