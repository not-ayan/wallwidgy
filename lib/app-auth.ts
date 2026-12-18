export const APP_CLIENT_ID = 'wallwidgy-android'
export const APP_DEFAULT_REDIRECT_URI = 'wallwidgy://auth/callback'
export const APP_ALLOWED_SCOPES = ['profile', 'favorites', 'setups'] as const
export type AppScope = (typeof APP_ALLOWED_SCOPES)[number]

const AUTH_CODE_TTL_MS = 2 * 60 * 1000 // 2 minutes single-use auth code
const ACCESS_TOKEN_TTL_SEC = 15 * 60 // 15 minutes short-lived access token
const REFRESH_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000 // 90 days sliding refresh token
const LAST_USED_TOUCH_INTERVAL_MS = 60 * 1000

export interface AppClientConfig {
  id: string
  name: string
  redirectUris: readonly string[]
  allowedScopes: readonly AppScope[]
}

export const REGISTERED_APP_CLIENTS: Record<string, AppClientConfig> = {
  [APP_CLIENT_ID]: {
    id: APP_CLIENT_ID,
    name: 'WallWidgy Android',
    redirectUris: [APP_DEFAULT_REDIRECT_URI],
    allowedScopes: APP_ALLOWED_SCOPES,
  },
}

export interface ValidatedAuthorizeParams {
  client: AppClientConfig
  redirectUri: string
  state: string
  codeChallenge: string
  scopes: AppScope[]
  scopeString: string
  deviceName: string
}

export interface AppAuthCodeRecord {
  codeHash: string
  userId: string
  clientId: string
  redirectUri: string
  codeChallenge: string
  scope: string
  deviceName: string
  expiresAt: number
  usedAt: number | null
  createdAt: number
}

export interface AppAuthSessionRecord {
  id: string
  userId: string
  clientId: string
  deviceName: string
  scope: string
  refreshTokenHash: string
  expiresAt: number
  revokedAt: number | null
  lastUsedAt: number
  createdAt: number
}

export interface PublicAppSession {
  id: string
  clientId: string
  clientName: string
  deviceName: string
  scopes: string[]
  lastUsedAt: number
  createdAt: number
  expiresAt: number
}

export interface TokenExchangeResult {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  refresh_token: string
  scope: string
  session_id: string
}

export interface AuthenticatedAppContext {
  userId: string
  sessionId: string
  clientId: string
  deviceName: string
  scopes: AppScope[]
}

export class AppAuthError extends Error {
  readonly status: number
  readonly code: string

  constructor(code: string, message: string, status = 400) {
    super(message)
    this.code = code
    this.status = status
  }
}

interface DevAuthStore {
  codes: Map<string, AppAuthCodeRecord>
  sessions: Map<string, AppAuthSessionRecord>
}

const globalForDevAuth = globalThis as typeof globalThis & {
  __wallwidgyAppAuthStore?: DevAuthStore
}

function getDevStore(): DevAuthStore {
  if (!globalForDevAuth.__wallwidgyAppAuthStore) {
    globalForDevAuth.__wallwidgyAppAuthStore = {
      codes: new Map(),
      sessions: new Map(),
    }
  }
  return globalForDevAuth.__wallwidgyAppAuthStore
}

export function resetAppAuthDevStoreForTests() {
  globalForDevAuth.__wallwidgyAppAuthStore = {
    codes: new Map(),
    sessions: new Map(),
  }
}

let testDbOverride: any | undefined

export function setAppAuthDbForTests(db: any | undefined) {
  testDbOverride = db
  tablesInitialized = false
}

let tablesInitialized = false

async function getD1Database(): Promise<any | null> {
  if (testDbOverride !== undefined) return testDbOverride
  try {
    const { getCloudflareContext } = await import('@opennextjs/cloudflare')
    const context = await getCloudflareContext({ async: true })
    return (context.env as any)?.DB || null
  } catch {
    return null
  }
}

async function ensureAuthTables(db: any): Promise<void> {
  if (!db || tablesInitialized) return
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS app_auth_codes (
        code_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        client_id TEXT NOT NULL,
        redirect_uri TEXT NOT NULL,
        code_challenge TEXT NOT NULL,
        scope TEXT NOT NULL,
        device_name TEXT,
        expires_at INTEGER NOT NULL,
        used_at INTEGER,
        created_at INTEGER NOT NULL
      )`
    ),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_app_auth_codes_user ON app_auth_codes(user_id)`),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS app_auth_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        client_id TEXT NOT NULL,
        device_name TEXT,
        scope TEXT NOT NULL,
        refresh_token_hash TEXT NOT NULL UNIQUE,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER,
        last_used_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      )`
    ),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_app_auth_sessions_user ON app_auth_sessions(user_id, revoked_at)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_app_auth_sessions_refresh ON app_auth_sessions(refresh_token_hash)`),
  ])
  tablesInitialized = true
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4)
  const binary = atob(padded)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

export function generateOpaqueToken(byteLength = 32, prefix = ''): string {
  const bytes = new Uint8Array(byteLength)
  globalThis.crypto.getRandomValues(bytes)
  return `${prefix}${toBase64Url(bytes)}`
}

export async function sha256Base64Url(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded)
  return toBase64Url(new Uint8Array(digest))
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const lenA = a.length
  const lenB = b.length
  const maxLen = Math.max(lenA, lenB)
  let diff = lenA ^ lenB
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < lenA ? a.charCodeAt(i) : 0
    const codeB = i < lenB ? b.charCodeAt(i) : 0
    diff |= codeA ^ codeB
  }
  return diff === 0
}

function getSigningSecret(): string {
  const raw = process.env.APP_AUTH_SECRET || process.env.CLERK_SECRET_KEY
  if (!raw || raw.trim().length < 16) {
    throw new AppAuthError(
      'server_misconfigured',
      'Server authentication secret is not configured',
      500
    )
  }
  return `wallwidgy-app-auth-v1:${raw}`
}

async function importHmacKey(): Promise<CryptoKey> {
  const secretBytes = new TextEncoder().encode(getSigningSecret())
  return globalThis.crypto.subtle.importKey(
    'raw',
    secretBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  )
}

interface AccessTokenPayload {
  typ: 'wallwidgy_app_access'
  sub: string
  sid: string
  cid: string
  scp: string
  iat: number
  exp: number
}

export async function signAccessToken(payload: Omit<AccessTokenPayload, 'typ' | 'iat' | 'exp'>): Promise<{
  token: string
  expiresIn: number
}> {
  const nowSec = Math.floor(Date.now() / 1000)
  const fullPayload: AccessTokenPayload = {
    typ: 'wallwidgy_app_access',
    ...payload,
    iat: nowSec,
    exp: nowSec + ACCESS_TOKEN_TTL_SEC,
  }
  const headerB64 = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(fullPayload)))
  const signingInput = `${headerB64}.${payloadB64}`

  const key = await importHmacKey()
  const sig = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(signingInput)
  )
  const sigB64 = toBase64Url(new Uint8Array(sig))
  return {
    token: `${signingInput}.${sigB64}`,
    expiresIn: ACCESS_TOKEN_TTL_SEC,
  }
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const parts = token.split('.')
  if (parts.length !== 3) {
    throw new AppAuthError('invalid_token', 'Malformed access token', 401)
  }
  const [headerB64, payloadB64, sigB64] = parts
  if (!headerB64 || !payloadB64 || !sigB64) {
    throw new AppAuthError('invalid_token', 'Malformed access token', 401)
  }

  let sigBytes: Uint8Array
  try {
    sigBytes = fromBase64Url(sigB64)
  } catch {
    throw new AppAuthError('invalid_token', 'Invalid access token signature encoding', 401)
  }

  const key = await importHmacKey()
  const signingInput = `${headerB64}.${payloadB64}`
  const expectedSig = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(signingInput)
  )
  const expectedB64 = toBase64Url(new Uint8Array(expectedSig))
  if (!timingSafeEqualStrings(sigB64, expectedB64) || sigBytes.length === 0) {
    throw new AppAuthError('invalid_token', 'Invalid access token signature', 401)
  }

  let payload: AccessTokenPayload
  try {
    const jsonText = new TextDecoder().decode(fromBase64Url(payloadB64))
    payload = JSON.parse(jsonText) as AccessTokenPayload
  } catch {
    throw new AppAuthError('invalid_token', 'Invalid access token payload', 401)
  }

  if (
    payload.typ !== 'wallwidgy_app_access' ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    typeof payload.sid !== 'string' ||
    !payload.sid ||
    typeof payload.exp !== 'number'
  ) {
    throw new AppAuthError('invalid_token', 'Invalid access token claims', 401)
  }

  const nowSec = Math.floor(Date.now() / 1000)
  if (nowSec >= payload.exp) {
    throw new AppAuthError('token_expired', 'Access token has expired', 401)
  }

  return payload
}

export function normalizeScopes(rawScope: string | null | undefined, allowed: readonly AppScope[]): AppScope[] {
  if (!rawScope || !rawScope.trim()) {
    return [...allowed]
  }
  const requested = rawScope
    .trim()
    .split(/\s+/)
    .map((s) => s.toLowerCase())
    .filter((s): s is AppScope => (allowed as readonly string[]).includes(s))
  const unique = Array.from(new Set(requested))
  if (unique.length === 0) {
    throw new AppAuthError('invalid_scope', 'No valid requested scopes', 400)
  }
  return unique
}

export function sanitizeDeviceName(raw: string | null | undefined): string {
  const cleaned = (raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\w\s.\-()/+]/g, '')
    .trim()
    .slice(0, 64)
  return cleaned || 'Android Device'
}

export function validateAuthorizeParams(input: {
  clientId?: string | null
  redirectUri?: string | null
  responseType?: string | null
  codeChallenge?: string | null
  codeChallengeMethod?: string | null
  state?: string | null
  scope?: string | null
  deviceName?: string | null
}): ValidatedAuthorizeParams {
  const clientId = (input.clientId || '').trim()
  const client = REGISTERED_APP_CLIENTS[clientId]
  if (!client) {
    throw new AppAuthError('invalid_client', 'Unknown or unauthorized app client', 400)
  }

  const redirectUri = (input.redirectUri || '').trim()
  if (!client.redirectUris.includes(redirectUri)) {
    throw new AppAuthError('invalid_redirect_uri', 'Redirect URI is not registered for this client', 400)
  }

  const responseType = (input.responseType || 'code').trim()
  if (responseType !== 'code') {
    throw new AppAuthError('unsupported_response_type', 'Only authorization code flow is supported', 400)
  }

  const state = (input.state || '').trim()
  if (state.length < 12 || state.length > 256 || !/^[A-Za-z0-9\-_]+$/.test(state)) {
    throw new AppAuthError('invalid_state', 'Missing or invalid CSRF state parameter', 400)
  }

  const codeChallengeMethod = (input.codeChallengeMethod || '').trim()
  if (codeChallengeMethod !== 'S256') {
    throw new AppAuthError('invalid_request', 'PKCE code_challenge_method=S256 is required', 400)
  }

  const codeChallenge = (input.codeChallenge || '').trim()
  if (codeChallenge.length < 43 || codeChallenge.length > 128 || !/^[A-Za-z0-9\-_]+$/.test(codeChallenge)) {
    throw new AppAuthError('invalid_request', 'Invalid PKCE code_challenge', 400)
  }

  const scopes = normalizeScopes(input.scope, client.allowedScopes)
  return {
    client,
    redirectUri,
    state,
    codeChallenge,
    scopes,
    scopeString: scopes.join(' '),
    deviceName: sanitizeDeviceName(input.deviceName),
  }
}

export function buildCallbackRedirectUrl(
  redirectUri: string,
  params: Record<string, string | undefined>
): string {
  const url = new URL(redirectUri)
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string' && value.length > 0) {
      url.searchParams.set(key, value)
    }
  }
  return url.toString()
}

export async function createAuthorizationCode(params: {
  userId: string
  validated: ValidatedAuthorizeParams
}): Promise<string> {
  const now = Date.now()
  const rawCode = generateOpaqueToken(32, 'wwc_')
  const codeHash = await sha256Base64Url(rawCode)

  const record: AppAuthCodeRecord = {
    codeHash,
    userId: params.userId,
    clientId: params.validated.client.id,
    redirectUri: params.validated.redirectUri,
    codeChallenge: params.validated.codeChallenge,
    scope: params.validated.scopeString,
    deviceName: params.validated.deviceName,
    expiresAt: now + AUTH_CODE_TTL_MS,
    usedAt: null,
    createdAt: now,
  }

  const db = await getD1Database()
  if (db) {
    await ensureAuthTables(db)
    await db
      .prepare(
        `INSERT INTO app_auth_codes
          (code_hash, user_id, client_id, redirect_uri, code_challenge, scope, device_name, expires_at, used_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      )
      .bind(
        record.codeHash,
        record.userId,
        record.clientId,
        record.redirectUri,
        record.codeChallenge,
        record.scope,
        record.deviceName,
        record.expiresAt,
        record.createdAt
      )
      .run()
  } else {
    const store = getDevStore()
    // Prune expired codes on insert in dev
    for (const [hash, existing] of store.codes.entries()) {
      if (existing.expiresAt <= now) store.codes.delete(hash)
    }
    store.codes.set(record.codeHash, record)
  }

  return rawCode
}

export async function exchangeAuthorizationCode(input: {
  clientId: string
  code: string
  redirectUri: string
  codeVerifier: string
}): Promise<TokenExchangeResult> {
  const clientId = input.clientId.trim()
  const client = REGISTERED_APP_CLIENTS[clientId]
  if (!client) {
    throw new AppAuthError('invalid_client', 'Unknown client_id', 400)
  }

  const code = input.code.trim()
  const redirectUri = input.redirectUri.trim()
  const codeVerifier = input.codeVerifier.trim()
  if (!code || !redirectUri || !/^[A-Za-z0-9\-._~]{43,128}$/.test(codeVerifier)) {
    throw new AppAuthError('invalid_grant', 'Invalid authorization code or code_verifier', 400)
  }

  const now = Date.now()
  const codeHash = await sha256Base64Url(code)
  const expectedChallenge = await sha256Base64Url(codeVerifier)
  const db = await getD1Database()

  let codeRecord: AppAuthCodeRecord | null = null

  if (db) {
    await ensureAuthTables(db)
    const row = await db
      .prepare(
        `SELECT code_hash, user_id, client_id, redirect_uri, code_challenge, scope, device_name, expires_at, used_at, created_at
         FROM app_auth_codes WHERE code_hash = ?`
      )
      .bind(codeHash)
      .first()

    if (row) {
      codeRecord = {
        codeHash: row.code_hash,
        userId: row.user_id,
        clientId: row.client_id,
        redirectUri: row.redirect_uri,
        codeChallenge: row.code_challenge,
        scope: row.scope,
        deviceName: row.device_name || 'Android Device',
        expiresAt: Number(row.expires_at),
        usedAt: row.used_at != null ? Number(row.used_at) : null,
        createdAt: Number(row.created_at),
      }
    }
  } else {
    codeRecord = getDevStore().codes.get(codeHash) || null
  }

  if (!codeRecord) {
    throw new AppAuthError('invalid_grant', 'Authorization code is invalid', 400)
  }
  if (codeRecord.clientId !== clientId || codeRecord.redirectUri !== redirectUri) {
    throw new AppAuthError('invalid_grant', 'Authorization code client or redirect mismatch', 400)
  }
  if (codeRecord.usedAt !== null) {
    throw new AppAuthError('invalid_grant', 'Authorization code has already been used', 400)
  }
  if (codeRecord.expiresAt <= now) {
    throw new AppAuthError('invalid_grant', 'Authorization code has expired', 400)
  }
  if (!timingSafeEqualStrings(expectedChallenge, codeRecord.codeChallenge)) {
    throw new AppAuthError('invalid_grant', 'PKCE verification failed', 400)
  }

  // Atomically mark code used before creating a session
  if (db) {
    const consumeRes = await db
      .prepare(
        `UPDATE app_auth_codes
         SET used_at = ?
         WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?`
      )
      .bind(now, codeHash, now)
      .run()
    const changes = Number(consumeRes?.meta?.changes ?? 0)
    if (changes !== 1) {
      throw new AppAuthError('invalid_grant', 'Authorization code could not be consumed', 400)
    }
  } else {
    if (codeRecord.usedAt !== null) {
      throw new AppAuthError('invalid_grant', 'Authorization code has already been used', 400)
    }
    codeRecord.usedAt = now
  }

  const sessionId = generateOpaqueToken(18, 'wws_')
  const refreshToken = generateOpaqueToken(48, 'wwr_')
  const refreshTokenHash = await sha256Base64Url(refreshToken)
  const session: AppAuthSessionRecord = {
    id: sessionId,
    userId: codeRecord.userId,
    clientId: codeRecord.clientId,
    deviceName: codeRecord.deviceName,
    scope: codeRecord.scope,
    refreshTokenHash,
    expiresAt: now + REFRESH_TOKEN_TTL_MS,
    revokedAt: null,
    lastUsedAt: now,
    createdAt: now,
  }

  if (db) {
    await db
      .prepare(
        `INSERT INTO app_auth_sessions
          (id, user_id, client_id, device_name, scope, refresh_token_hash, expires_at, revoked_at, last_used_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
      )
      .bind(
        session.id,
        session.userId,
        session.clientId,
        session.deviceName,
        session.scope,
        session.refreshTokenHash,
        session.expiresAt,
        session.lastUsedAt,
        session.createdAt
      )
      .run()
  } else {
    getDevStore().sessions.set(session.id, session)
  }

  const { token: accessToken, expiresIn } = await signAccessToken({
    sub: session.userId,
    sid: session.id,
    cid: session.clientId,
    scp: session.scope,
  })

  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: expiresIn,
    refresh_token: refreshToken,
    scope: session.scope,
    session_id: session.id,
  }
}

export async function refreshAppSession(input: {
  clientId: string
  refreshToken: string
}): Promise<TokenExchangeResult> {
  const clientId = input.clientId.trim()
  const refreshToken = input.refreshToken.trim()
  if (!REGISTERED_APP_CLIENTS[clientId] || !refreshToken) {
    throw new AppAuthError('invalid_grant', 'Invalid refresh request', 401)
  }

  const now = Date.now()
  const oldHash = await sha256Base64Url(refreshToken)
  const db = await getD1Database()

  let session: AppAuthSessionRecord | null = null
  if (db) {
    await ensureAuthTables(db)
    const row = await db
      .prepare(
        `SELECT id, user_id, client_id, device_name, scope, refresh_token_hash, expires_at, revoked_at, last_used_at, created_at
         FROM app_auth_sessions WHERE refresh_token_hash = ?`
      )
      .bind(oldHash)
      .first()
    if (row) {
      session = {
        id: row.id,
        userId: row.user_id,
        clientId: row.client_id,
        deviceName: row.device_name || 'Android Device',
        scope: row.scope,
        refreshTokenHash: row.refresh_token_hash,
        expiresAt: Number(row.expires_at),
        revokedAt: row.revoked_at != null ? Number(row.revoked_at) : null,
        lastUsedAt: Number(row.last_used_at),
        createdAt: Number(row.created_at),
      }
    }
  } else {
    for (const s of getDevStore().sessions.values()) {
      if (timingSafeEqualStrings(s.refreshTokenHash, oldHash)) {
        session = s
        break
      }
    }
  }

  if (!session || session.clientId !== clientId) {
    throw new AppAuthError('invalid_grant', 'Invalid or rotated refresh token', 401)
  }
  if (session.revokedAt !== null) {
    throw new AppAuthError('session_revoked', 'This app session was revoked', 401)
  }
  if (session.expiresAt <= now) {
    throw new AppAuthError('invalid_grant', 'Refresh token expired', 401)
  }

  const nextRefreshToken = generateOpaqueToken(48, 'wwr_')
  const nextRefreshHash = await sha256Base64Url(nextRefreshToken)
  const nextExpiresAt = now + REFRESH_TOKEN_TTL_MS

  if (db) {
    const updateRes = await db
      .prepare(
        `UPDATE app_auth_sessions
         SET refresh_token_hash = ?, expires_at = ?, last_used_at = ?
         WHERE id = ? AND refresh_token_hash = ? AND revoked_at IS NULL AND expires_at > ?`
      )
      .bind(nextRefreshHash, nextExpiresAt, now, session.id, oldHash, now)
      .run()
    const changes = Number(updateRes?.meta?.changes ?? 0)
    if (changes !== 1) {
      throw new AppAuthError('invalid_grant', 'Refresh token rotation conflict', 401)
    }
  } else {
    session.refreshTokenHash = nextRefreshHash
    session.expiresAt = nextExpiresAt
    session.lastUsedAt = now
  }

  const { token: accessToken, expiresIn } = await signAccessToken({
    sub: session.userId,
    sid: session.id,
    cid: session.clientId,
    scp: session.scope,
  })

  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: expiresIn,
    refresh_token: nextRefreshToken,
    scope: session.scope,
    session_id: session.id,
  }
}

export async function revokeAppSession(input: {
  refreshToken?: string
  accessToken?: string
}): Promise<boolean> {
  const now = Date.now()
  const db = await getD1Database()

  if (input.refreshToken && input.refreshToken.trim()) {
    const refreshHash = await sha256Base64Url(input.refreshToken.trim())
    if (db) {
      await ensureAuthTables(db)
      const res = await db
        .prepare(
          `UPDATE app_auth_sessions SET revoked_at = ? WHERE refresh_token_hash = ? AND revoked_at IS NULL`
        )
        .bind(now, refreshHash)
        .run()
      return Number(res?.meta?.changes ?? 0) > 0
    }
    for (const s of getDevStore().sessions.values()) {
      if (timingSafeEqualStrings(s.refreshTokenHash, refreshHash) && s.revokedAt === null) {
        s.revokedAt = now
        return true
      }
    }
    return false
  }

  if (input.accessToken && input.accessToken.trim()) {
    try {
      const claims = await verifyAccessToken(input.accessToken.trim())
      if (db) {
        await ensureAuthTables(db)
        const res = await db
          .prepare(`UPDATE app_auth_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`)
          .bind(now, claims.sid)
          .run()
        return Number(res?.meta?.changes ?? 0) > 0
      }
      const existing = getDevStore().sessions.get(claims.sid)
      if (existing && existing.revokedAt === null) {
        existing.revokedAt = now
        return true
      }
    } catch {
      return false
    }
  }

  return false
}

export async function listUserAppSessions(userId: string): Promise<PublicAppSession[]> {
  const now = Date.now()
  const db = await getD1Database()
  const rows: AppAuthSessionRecord[] = []

  if (db) {
    await ensureAuthTables(db)
    const { results } = await db
      .prepare(
        `SELECT id, user_id, client_id, device_name, scope, refresh_token_hash, expires_at, revoked_at, last_used_at, created_at
         FROM app_auth_sessions
         WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
         ORDER BY last_used_at DESC`
      )
      .bind(userId, now)
      .all()

    for (const row of results || []) {
      rows.push({
        id: row.id,
        userId: row.user_id,
        clientId: row.client_id,
        deviceName: row.device_name || 'Android Device',
        scope: row.scope,
        refreshTokenHash: row.refresh_token_hash,
        expiresAt: Number(row.expires_at),
        revokedAt: null,
        lastUsedAt: Number(row.last_used_at),
        createdAt: Number(row.created_at),
      })
    }
  } else {
    for (const s of getDevStore().sessions.values()) {
      if (s.userId === userId && s.revokedAt === null && s.expiresAt > now) {
        rows.push(s)
      }
    }
    rows.sort((a, b) => b.lastUsedAt - a.lastUsedAt)
  }

  return rows.map((row) => ({
    id: row.id,
    clientId: row.clientId,
    clientName: REGISTERED_APP_CLIENTS[row.clientId]?.name || row.clientId,
    deviceName: row.deviceName,
    scopes: row.scope.split(/\s+/).filter(Boolean),
    lastUsedAt: row.lastUsedAt,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
  }))
}

export async function revokeUserAppSession(userId: string, sessionId: string): Promise<boolean> {
  const now = Date.now()
  const db = await getD1Database()
  if (db) {
    await ensureAuthTables(db)
    const res = await db
      .prepare(
        `UPDATE app_auth_sessions
         SET revoked_at = ?
         WHERE id = ? AND user_id = ? AND revoked_at IS NULL`
      )
      .bind(now, sessionId, userId)
      .run()
    return Number(res?.meta?.changes ?? 0) > 0
  }
  const existing = getDevStore().sessions.get(sessionId)
  if (existing && existing.userId === userId && existing.revokedAt === null) {
    existing.revokedAt = now
    return true
  }
  return false
}

export async function authenticateAppRequest(
  request: Request,
  requiredScope?: AppScope
): Promise<AuthenticatedAppContext> {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization') || ''
  const match = authHeader.match(/^Bearer\s+(.+)$/i)
  if (!match) {
    throw new AppAuthError('unauthorized', 'Missing Bearer access token', 401)
  }

  const claims = await verifyAccessToken(match[1].trim())
  const scopes = claims.scp
    .split(/\s+/)
    .filter((s): s is AppScope => (APP_ALLOWED_SCOPES as readonly string[]).includes(s))

  if (requiredScope && !scopes.includes(requiredScope)) {
    throw new AppAuthError('insufficient_scope', `Missing required scope: ${requiredScope}`, 403)
  }

  const now = Date.now()
  const db = await getD1Database()
  let deviceName = 'Android Device'

  if (db) {
    await ensureAuthTables(db)
    const row = await db
      .prepare(
        `SELECT id, user_id, device_name, revoked_at, expires_at, last_used_at
         FROM app_auth_sessions WHERE id = ?`
      )
      .bind(claims.sid)
      .first()
    if (!row || row.user_id !== claims.sub || row.revoked_at != null || Number(row.expires_at) <= now) {
      throw new AppAuthError('session_revoked', 'App session is invalid or revoked', 401)
    }
    deviceName = row.device_name || 'Android Device'
    if (now - Number(row.last_used_at) >= LAST_USED_TOUCH_INTERVAL_MS) {
      await db
        .prepare(`UPDATE app_auth_sessions SET last_used_at = ? WHERE id = ?`)
        .bind(now, claims.sid)
        .run()
    }
  } else {
    const devSession = getDevStore().sessions.get(claims.sid)
    if (!devSession || devSession.userId !== claims.sub || devSession.revokedAt !== null || devSession.expiresAt <= now) {
      throw new AppAuthError('session_revoked', 'App session is invalid or revoked', 401)
    }
    deviceName = devSession.deviceName
    if (now - devSession.lastUsedAt >= LAST_USED_TOUCH_INTERVAL_MS) {
      devSession.lastUsedAt = now
    }
  }

  return {
    userId: claims.sub,
    sessionId: claims.sid,
    clientId: claims.cid,
    deviceName,
    scopes,
  }
}
