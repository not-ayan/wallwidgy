import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AppAuthError,
  authenticateAppRequest,
  createAuthorizationCode,
  exchangeAuthorizationCode,
  generateOpaqueToken,
  listUserAppSessions,
  refreshAppSession,
  resetAppAuthDevStoreForTests,
  revokeAppSession,
  revokeUserAppSession,
  setAppAuthDbForTests,
  sha256Base64Url,
  validateAuthorizeParams,
} from '../lib/app-auth'
import {
  getUserAppAccountSnapshot,
  mutateAppUserFavorite,
  setClerkClientFactoryForTests,
  syncAppUserFavorites,
} from '../lib/app-account'

process.env.CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY || 'sk_test_wallwidgy_unit_test_secret_1234567890'

test('OAuth authorize parameter validation blocks open redirects, weak PKCE, and unknown clients', async () => {
  const verifier = generateOpaqueToken(32)
  const challenge = await sha256Base64Url(verifier)

  // Valid request passes
  const valid = validateAuthorizeParams({
    clientId: 'wallwidgy-android',
    redirectUri: 'wallwidgy://auth/callback',
    responseType: 'code',
    codeChallenge: challenge,
    codeChallengeMethod: 'S256',
    state: 'state_token_123456',
    scope: 'profile favorites setups',
    deviceName: 'Pixel 9 Pro',
  })
  assert.equal(valid.client.id, 'wallwidgy-android')
  assert.deepEqual(valid.scopes, ['profile', 'favorites', 'setups'])

  // Unknown client rejected
  assert.throws(
    () =>
      validateAuthorizeParams({
        clientId: 'evil-app',
        redirectUri: 'wallwidgy://auth/callback',
        responseType: 'code',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        state: 'state_token_123456',
      }),
    (err: any) => err instanceof AppAuthError && err.code === 'invalid_client'
  )

  // Open redirect rejected
  assert.throws(
    () =>
      validateAuthorizeParams({
        clientId: 'wallwidgy-android',
        redirectUri: 'https://attacker.example/steal',
        responseType: 'code',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        state: 'state_token_123456',
      }),
    (err: any) => err instanceof AppAuthError && err.code === 'invalid_redirect_uri'
  )

  // Plain PKCE rejected (must be S256)
  assert.throws(
    () =>
      validateAuthorizeParams({
        clientId: 'wallwidgy-android',
        redirectUri: 'wallwidgy://auth/callback',
        responseType: 'code',
        codeChallenge: challenge,
        codeChallengeMethod: 'plain',
        state: 'state_token_123456',
      }),
    (err: any) => err instanceof AppAuthError && err.code === 'invalid_request'
  )
})

test('PKCE authorization code exchange rejects wrong verifier and prevents replay', async () => {
  resetAppAuthDevStoreForTests()
  setAppAuthDbForTests(null)

  const verifier = generateOpaqueToken(32)
  const challenge = await sha256Base64Url(verifier)
  const validated = validateAuthorizeParams({
    clientId: 'wallwidgy-android',
    redirectUri: 'wallwidgy://auth/callback',
    responseType: 'code',
    codeChallenge: challenge,
    codeChallengeMethod: 'S256',
    state: 'csrf_state_123456',
    scope: 'profile favorites',
    deviceName: 'RMX5108',
  })

  const code = await createAuthorizationCode({
    userId: 'user_123',
    validated,
  })

  // Wrong code_verifier fails PKCE verification
  const wrongVerifier = generateOpaqueToken(32)
  await assert.rejects(
    () =>
      exchangeAuthorizationCode({
        clientId: 'wallwidgy-android',
        code,
        redirectUri: 'wallwidgy://auth/callback',
        codeVerifier: wrongVerifier,
      }),
    (err: any) => err instanceof AppAuthError && err.code === 'invalid_grant'
  )

  // Correct verifier succeeds
  const tokens = await exchangeAuthorizationCode({
    clientId: 'wallwidgy-android',
    code,
    redirectUri: 'wallwidgy://auth/callback',
    codeVerifier: verifier,
  })
  assert.ok(tokens.access_token.includes('.'))
  assert.ok(tokens.refresh_token.startsWith('wwr_'))
  assert.equal(tokens.scope, 'profile favorites')

  // Replaying same auth code must fail
  await assert.rejects(
    () =>
      exchangeAuthorizationCode({
        clientId: 'wallwidgy-android',
        code,
        redirectUri: 'wallwidgy://auth/callback',
        codeVerifier: verifier,
      }),
    (err: any) => err instanceof AppAuthError && err.code === 'invalid_grant'
  )
})

test('Refresh token rotates strictly and website revocation immediately kills both access and refresh tokens', async () => {
  resetAppAuthDevStoreForTests()
  setAppAuthDbForTests(null)

  const verifier = generateOpaqueToken(32)
  const challenge = await sha256Base64Url(verifier)
  const validated = validateAuthorizeParams({
    clientId: 'wallwidgy-android',
    redirectUri: 'wallwidgy://auth/callback',
    responseType: 'code',
    codeChallenge: challenge,
    codeChallengeMethod: 'S256',
    state: 'csrf_state_987654',
    scope: 'profile favorites',
    deviceName: 'Pixel 8',
  })

  const code = await createAuthorizationCode({ userId: 'user_abc', validated })
  const firstTokens = await exchangeAuthorizationCode({
    clientId: 'wallwidgy-android',
    code,
    redirectUri: 'wallwidgy://auth/callback',
    codeVerifier: verifier,
  })

  // Access token passes profile & favorites, fails setups scope (403)
  const profileReq = new Request('https://wallwidgy.app/api/v1/app/me', {
    headers: { Authorization: `Bearer ${firstTokens.access_token}` },
  })
  const authCtx = await authenticateAppRequest(profileReq, 'profile')
  assert.equal(authCtx.userId, 'user_abc')

  await assert.rejects(
    () => authenticateAppRequest(profileReq, 'setups'),
    (err: any) => err instanceof AppAuthError && err.status === 403 && err.code === 'insufficient_scope'
  )

  // Rotate refresh token
  const rotated = await refreshAppSession({
    clientId: 'wallwidgy-android',
    refreshToken: firstTokens.refresh_token,
  })
  assert.notEqual(rotated.refresh_token, firstTokens.refresh_token)

  // Old refresh token is rejected immediately
  await assert.rejects(
    () =>
      refreshAppSession({
        clientId: 'wallwidgy-android',
        refreshToken: firstTokens.refresh_token,
      }),
    (err: any) => err instanceof AppAuthError && err.status === 401
  )

  // Different user cannot revoke another user's session
  const wrongOwnerRevoked = await revokeUserAppSession('other_user', rotated.session_id)
  assert.equal(wrongOwnerRevoked, false)

  // Owner lists and revokes session
  const sessions = await listUserAppSessions('user_abc')
  assert.equal(sessions.length, 1)
  assert.equal(sessions[0].deviceName, 'Pixel 8')

  const ownerRevoked = await revokeUserAppSession('user_abc', rotated.session_id)
  assert.equal(ownerRevoked, true)

  // Revoked access token and refresh token both fail with 401
  const nextReq = new Request('https://wallwidgy.app/api/v1/app/me', {
    headers: { Authorization: `Bearer ${rotated.access_token}` },
  })
  await assert.rejects(
    () => authenticateAppRequest(nextReq, 'profile'),
    (err: any) => err instanceof AppAuthError && err.code === 'session_revoked'
  )
  await assert.rejects(
    () =>
      refreshAppSession({
        clientId: 'wallwidgy-android',
        refreshToken: rotated.refresh_token,
      }),
    (err: any) => err instanceof AppAuthError && err.code === 'session_revoked'
  )

  // Token-based revoke succeeds cleanly on another fresh session
  const v2 = generateOpaqueToken(32)
  const c2 = await sha256Base64Url(v2)
  const code2 = await createAuthorizationCode({
    userId: 'user_abc',
    validated: validateAuthorizeParams({
      clientId: 'wallwidgy-android',
      redirectUri: 'wallwidgy://auth/callback',
      responseType: 'code',
      codeChallenge: c2,
      codeChallengeMethod: 'S256',
      state: 'csrf_state_rev2',
    }),
  })
  const tokens2 = await exchangeAuthorizationCode({
    clientId: 'wallwidgy-android',
    code: code2,
    redirectUri: 'wallwidgy://auth/callback',
    codeVerifier: v2,
  })
  assert.equal(await revokeAppSession({ refreshToken: tokens2.refresh_token }), true)
})

test('App account sync merges local + cloud favorites cleanly without dropping or duplicating IDs', async () => {
  const fakeUser: any = {
    id: 'user_sync',
    username: 'ayan',
    fullName: 'Ayan',
    imageUrl: 'https://img.clerk.com/avatar.png',
    primaryEmailAddressId: 'em_1',
    emailAddresses: [{ id: 'em_1', emailAddress: 'ayan@example.com' }],
    createdAt: 1700000000000,
    publicMetadata: {
      backdrop: 'https://cdn.jsdelivr.net/gh/not-ayan/storage@main/cache/bg.webp',
      favorites: ['cloud-wall.png', 'shared-wall'],
      setups: [
        {
          id: 'setup-1',
          name: 'AMOLED',
          homescreen: { id: 'h1', name: 'Home', previewUrl: 'https://cdn.jsdelivr.net/gh/not-ayan/storage@main/cache/h1.webp' },
        },
      ],
    },
  }

  setClerkClientFactoryForTests(async () => ({
    users: {
      async getUser(userId: string) {
        assert.equal(userId, 'user_sync')
        return fakeUser
      },
      async updateUserMetadata(userId: string, params: { publicMetadata: Record<string, any> }) {
        assert.equal(userId, 'user_sync')
        fakeUser.publicMetadata = {
          ...fakeUser.publicMetadata,
          ...params.publicMetadata,
        }
        return fakeUser
      },
    },
  }))

  try {
    const initial = await getUserAppAccountSnapshot('user_sync')
    assert.equal(initial.user.username, 'ayan')
    assert.equal(initial.setups.length, 1)

    // Merge local favorites (note 'shared-wall.webp' normalizes to 'shared-wall', avoiding duplicates!)
    const merged = await syncAppUserFavorites({
      userId: 'user_sync',
      favorites: ['shared-wall.webp', 'local-wall'],
      mode: 'merge',
    })
    assert.deepEqual(merged, ['cloud-wall.png', 'shared-wall', 'local-wall'])

    // Single favorite removal preserves other favorites and setups metadata
    const afterRemove = await mutateAppUserFavorite({
      userId: 'user_sync',
      wallpaperId: 'cloud-wall.webp',
      action: 'remove',
    })
    assert.deepEqual(afterRemove, ['shared-wall', 'local-wall'])
    assert.equal(fakeUser.publicMetadata.setups.length, 1)
  } finally {
    setClerkClientFactoryForTests(null)
    resetAppAuthDevStoreForTests()
    setAppAuthDbForTests(undefined)
  }
})

