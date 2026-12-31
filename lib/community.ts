import type { AuthenticatedAppContext } from '@/lib/app-auth'
import { createRemoteD1FromEnv, createRemoteR2FromEnv } from '@/lib/cloudflare-rest'

export const COMMUNITY_R2_PUBLIC_BASE_URL = (
  process.env.COMMUNITY_R2_PUBLIC_URL || 'https://pub-73f5ec1652b74ed9a983e54b1917e9f0.r2.dev'
).replace(/\/+$/, '')

export const COMMUNITY_MAX_FILE_BYTES = 15 * 1024 * 1024 // 15 MB
export const COMMUNITY_MAX_THUMB_BYTES = 2 * 1024 * 1024 // 2 MB
export const COMMUNITY_MIN_DIMENSION_PX = 400
export const COMMUNITY_MAX_TAGS = 12
export const COMMUNITY_MAX_CHARACTERS = 10
export const COMMUNITY_MAX_COLORS = 5
export const COMMUNITY_MAX_TITLE_LEN = 60
export const COMMUNITY_MAX_DESC_LEN = 240
export const COMMUNITY_MAX_DAILY_SUBMISSIONS = 15
export const COMMUNITY_AUTO_HIDE_REPORT_THRESHOLD = 3

export const COMMUNITY_ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

export const COMMUNITY_CATEGORIES = [
  'Abstract',
  'Amoled',
  'Anime',
  'Architecture',
  'Art',
  'Cyberpunk',
  'Dark',
  'Gaming',
  'Minimal',
  'Nature',
  'Portrait',
  'Scenery',
  'Sci-Fi',
  'Vehicles',
  'Other',
] as const

export const COMMUNITY_MOODS = [
  'Calm',
  'Dark',
  'Moody',
  'Vibrant',
  'Warm',
  'Minimal',
  'Dreamy',
  'Dramatic',
] as const

export const COMMUNITY_ART_STYLES = [
  'Illustration',
  'Photography',
  '3D Render',
  'Digital Art',
  'Minimal Vector',
  'Painting',
  'Pixel Art',
] as const

export type CommunityStatus = 'pending' | 'approved' | 'rejected' | 'removed'
export type CommunityOrientation = 'Mobile' | 'Desktop'
export type CommunitySort = 'newest' | 'popular' | 'downloads'
export type CommunityReportReason = 'nsfw' | 'copyright' | 'spam' | 'other'

export interface CommunityAuthor {
  id: string
  name: string
  handle: string | null
  avatarUrl: string | null
}

export interface CommunitySubmission {
  id: string
  author: CommunityAuthor
  title: string
  category: string
  orientation: CommunityOrientation
  resolution: string
  series: string | null
  characterNames: string[]
  tags: string[]
  artStyle: string | null
  mood: string | null
  description: string | null
  sourceUrl: string | null
  primaryColors: string[]
  colorPalette: string | null
  width: number
  height: number
  mimeType: string
  fileSize: number
  r2FullKey: string
  r2ThumbKey: string
  fullUrl: string
  thumbUrl: string
  status: CommunityStatus
  rejectReason: string | null
  likeCount: number
  downloadCount: number
  reportCount: number
  likedByMe: boolean
  isOwner: boolean
  reviewedBy: string | null
  reviewedAt: number | null
  createdAt: number
  updatedAt: number
}

export interface CommunityMetadataInput {
  title: string
  category: string
  orientation?: string | null
  series?: string | null
  characterNames?: string[] | string | null
  tags?: string[] | string | null
  artStyle?: string | null
  mood?: string | null
  description?: string | null
  sourceUrl?: string | null
  primaryColors?: string[] | string | null
  colorPalette?: string | null
  width: number
  height: number
}

export interface CommunityAdminCounts {
  pending: number
  reported: number
  approved: number
  rejected: number
}

export class CommunityError extends Error {
  readonly status: number
  readonly code: string

  constructor(code: string, message: string, status = 400) {
    super(message)
    this.code = code
    this.status = status
  }
}

interface StoredObject {
  bytes: Uint8Array
  contentType: string
}

interface DevCommunityStore {
  submissions: Map<string, CommunitySubmissionRow>
  likes: Set<string> // `${submissionId}::${userId}`
  reports: Map<string, CommunityReportRow>
  objects: Map<string, StoredObject>
}

interface CommunitySubmissionRow {
  id: string
  user_id: string
  author_name: string
  author_handle: string | null
  author_avatar: string | null
  title: string
  category: string
  orientation: CommunityOrientation
  resolution: string
  series: string | null
  character_names: string
  tags: string
  art_style: string | null
  mood: string | null
  description: string | null
  source_url: string | null
  primary_colors: string
  color_palette: string | null
  width: number
  height: number
  mime_type: string
  file_size: number
  r2_full_key: string
  r2_thumb_key: string
  status: CommunityStatus
  reject_reason: string | null
  like_count: number
  download_count: number
  report_count: number
  reviewed_by: string | null
  reviewed_at: number | null
  created_at: number
  updated_at: number
}

interface CommunityReportRow {
  id: string
  submission_id: string
  reporter_user_id: string
  reason: CommunityReportReason
  details: string | null
  status: 'open' | 'resolved' | 'dismissed'
  created_at: number
}

const globalForCommunity = globalThis as typeof globalThis & {
  __wallwidgyCommunityStore?: DevCommunityStore
}

function getDevStore(): DevCommunityStore {
  if (!globalForCommunity.__wallwidgyCommunityStore) {
    globalForCommunity.__wallwidgyCommunityStore = {
      submissions: new Map(),
      likes: new Set(),
      reports: new Map(),
      objects: new Map(),
    }
  }
  return globalForCommunity.__wallwidgyCommunityStore
}

export function resetCommunityDevStoreForTests() {
  globalForCommunity.__wallwidgyCommunityStore = {
    submissions: new Map(),
    likes: new Set(),
    reports: new Map(),
    objects: new Map(),
  }
}

let testDbOverride: any | undefined
let testR2Override: any | undefined
let testAdminIdsOverride: string | undefined
let tablesInitialized = false

export function setCommunityEnvForTests(opts: {
  db?: any
  r2?: any
  adminUserIds?: string
}) {
  testDbOverride = opts.db
  testR2Override = opts.r2
  testAdminIdsOverride = opts.adminUserIds
  tablesInitialized = false
}

async function getCloudflareEnv(): Promise<Record<string, any> | null> {
  try {
    const { getCloudflareContext } = await import('@opennextjs/cloudflare')
    const context = await getCloudflareContext({ async: true })
    return (context.env as Record<string, any>) || null
  } catch {
    return null
  }
}

async function getD1(): Promise<any | null> {
  if (testDbOverride !== undefined) return testDbOverride
  if (process.env.NODE_ENV !== 'production') {
    const remote = createRemoteD1FromEnv()
    if (remote) return remote
  }
  const env = await getCloudflareEnv()
  if (env?.DB) return env.DB
  return createRemoteD1FromEnv()
}

async function getR2(): Promise<any | null> {
  if (testR2Override !== undefined) return testR2Override
  if (process.env.NODE_ENV !== 'production') {
    const remote = createRemoteR2FromEnv()
    if (remote) return remote
  }
  const env = await getCloudflareEnv()
  if (env?.COMMUNITY_R2) return env.COMMUNITY_R2
  return createRemoteR2FromEnv()
}

export async function getAdminUserIds(): Promise<Set<string>> {
  let raw = testAdminIdsOverride
  if (raw === undefined) {
    raw = process.env.ADMIN_USER_IDS || ''
    if (!raw) {
      const env = await getCloudflareEnv()
      if (typeof env?.ADMIN_USER_IDS === 'string') {
        raw = env.ADMIN_USER_IDS
      }
    }
  }
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  )
}

export async function isAdminUserId(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false
  const admins = await getAdminUserIds()
  return admins.has(userId)
}

export async function assertAppAdmin(authCtx: AuthenticatedAppContext): Promise<void> {
  const ok = await isAdminUserId(authCtx.userId)
  if (!ok) {
    throw new CommunityError('forbidden', 'Admin access required', 403)
  }
}

async function ensureCommunityTables(db: any): Promise<void> {
  if (!db || tablesInitialized) return
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS community_submissions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_handle TEXT,
        author_avatar TEXT,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        orientation TEXT NOT NULL,
        resolution TEXT,
        series TEXT,
        character_names TEXT NOT NULL DEFAULT '[]',
        tags TEXT NOT NULL DEFAULT '[]',
        art_style TEXT,
        mood TEXT,
        description TEXT,
        source_url TEXT,
        primary_colors TEXT NOT NULL DEFAULT '[]',
        color_palette TEXT,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        mime_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        r2_full_key TEXT NOT NULL,
        r2_thumb_key TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        reject_reason TEXT,
        like_count INTEGER NOT NULL DEFAULT 0,
        download_count INTEGER NOT NULL DEFAULT 0,
        report_count INTEGER NOT NULL DEFAULT 0,
        reviewed_by TEXT,
        reviewed_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_community_status_created ON community_submissions(status, created_at DESC)`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_community_status_likes ON community_submissions(status, like_count DESC, created_at DESC)`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_community_user ON community_submissions(user_id, created_at DESC)`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS community_likes (
        submission_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (submission_id, user_id)
      )`
    ),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_community_likes_user ON community_likes(user_id)`),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS community_reports (
        id TEXT PRIMARY KEY,
        submission_id TEXT NOT NULL,
        reporter_user_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        details TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        created_at INTEGER NOT NULL,
        UNIQUE(submission_id, reporter_user_id)
      )`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_community_reports_submission ON community_reports(submission_id, status)`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS community_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_by TEXT,
        updated_at INTEGER NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS community_bans (
        user_id TEXT PRIMARY KEY,
        author_name TEXT,
        author_handle TEXT,
        reason TEXT,
        banned_by TEXT,
        created_at INTEGER NOT NULL
      )`
    ),
  ])
  tablesInitialized = true
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function safeJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string')
  } catch {
    return []
  }
}

export function normalizeStringList(
  input: string[] | string | null | undefined,
  maxItems: number,
  options?: { lowercase?: boolean; stripHash?: boolean; maxLen?: number }
): string[] {
  let rawList: unknown[] = []
  if (Array.isArray(input)) {
    rawList = input
  } else if (typeof input === 'string') {
    const trimmed = input.trim()
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) rawList = parsed
      } catch {
        rawList = trimmed.split(/[,\n]/)
      }
    } else {
      rawList = trimmed.split(/[,\n]/)
    }
  }

  const maxLen = options?.maxLen ?? 32
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of rawList) {
    if (typeof item !== 'string') continue
    // Also clean previously double-encoded fragments like `["hashira"` or `"anime"]`
    let clean = item
      .trim()
      .replace(/^\[+|\]+$/g, '')
      .replace(/^"+|"+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (options?.stripHash) clean = clean.replace(/^#+/, '')
    if (!clean) continue
    if (options?.lowercase) clean = clean.toLowerCase()
    clean = clean.slice(0, maxLen)
    const dedupeKey = clean.toLowerCase()
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    out.push(clean)
    if (out.length >= maxItems) break
  }
  return out
}

export function normalizeHexColors(input: string[] | string | null | undefined): string[] {
  const raw = normalizeStringList(input, COMMUNITY_MAX_COLORS * 2, {
    lowercase: false,
    stripHash: true,
    maxLen: 8,
  })
  const out: string[] = []
  const seen = new Set<string>()
  for (const token of raw) {
    if (!/^[0-9a-fA-F]{6}$/.test(token)) continue
    const normalized = `#${token.toUpperCase()}`
    if (seen.has(normalized)) continue
    seen.add(normalized)
    out.push(normalized)
    if (out.length >= COMMUNITY_MAX_COLORS) break
  }
  return out
}

export function sanitizeSourceUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.toString().slice(0, 300)
  } catch {
    return null
  }
}

export function normalizeCommunityMetadata(input: CommunityMetadataInput) {
  const title = (input.title || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, COMMUNITY_MAX_TITLE_LEN)
  if (!title) {
    throw new CommunityError('invalid_title', 'Please enter a title for your wallpaper', 400)
  }

  const rawCategory = (input.category || '').trim().replace(/^#+/, '')
  const matchedCategory = COMMUNITY_CATEGORIES.find(
    (c) => c.toLowerCase() === rawCategory.toLowerCase()
  )
  const category = matchedCategory || 'Other'

  const width = Math.round(Number(input.width) || 0)
  const height = Math.round(Number(input.height) || 0)
  if (width < COMMUNITY_MIN_DIMENSION_PX || height < COMMUNITY_MIN_DIMENSION_PX) {
    throw new CommunityError(
      'invalid_dimensions',
      `Image must be at least ${COMMUNITY_MIN_DIMENSION_PX}px on both sides`,
      400
    )
  }

  const orientation: CommunityOrientation =
    input.orientation === 'Desktop' || input.orientation === 'Mobile'
      ? input.orientation
      : height >= width
        ? 'Mobile'
        : 'Desktop'

  const tags = normalizeStringList(input.tags, COMMUNITY_MAX_TAGS, {
    lowercase: true,
    stripHash: true,
    maxLen: 28,
  })
  const characterNames = normalizeStringList(input.characterNames, COMMUNITY_MAX_CHARACTERS, {
    lowercase: false,
    maxLen: 40,
  })
  const primaryColors = normalizeHexColors(input.primaryColors)
  const colorPalette =
    normalizeHexColors(input.colorPalette ? [input.colorPalette] : [])[0] ||
    primaryColors[0] ||
    null

  const series =
    typeof input.series === 'string' && input.series.trim()
      ? input.series.trim().replace(/\s+/g, ' ').slice(0, 60)
      : null
  const artStyle =
    typeof input.artStyle === 'string' && input.artStyle.trim()
      ? input.artStyle.trim().replace(/\s+/g, ' ').slice(0, 40)
      : null
  const mood =
    typeof input.mood === 'string' && input.mood.trim()
      ? input.mood.trim().replace(/\s+/g, ' ').slice(0, 40)
      : null
  const description =
    typeof input.description === 'string' && input.description.trim()
      ? input.description.trim().slice(0, COMMUNITY_MAX_DESC_LEN)
      : null

  return {
    title,
    category,
    orientation,
    resolution: `${width}x${height}`,
    width,
    height,
    series,
    characterNames,
    tags,
    artStyle,
    mood,
    description,
    sourceUrl: sanitizeSourceUrl(input.sourceUrl),
    primaryColors,
    colorPalette,
  }
}

export function extForMimeType(mimeType: string): string {
  switch (mimeType) {
    case 'image/png':
      return 'png'
    case 'image/webp':
      return 'webp'
    case 'image/jpeg':
    default:
      return 'jpg'
  }
}

function resolveMediaUrls(
  row: CommunitySubmissionRow,
  mediaApiBase: string,
  hasRemoteR2: boolean
) {
  if (hasRemoteR2 && row.status === 'approved' && row.r2_full_key.startsWith('public/')) {
    return {
      fullUrl: `${COMMUNITY_R2_PUBLIC_BASE_URL}/${row.r2_full_key}`,
      thumbUrl: `${COMMUNITY_R2_PUBLIC_BASE_URL}/${row.r2_thumb_key}`,
    }
  }
  return {
    fullUrl: `${mediaApiBase}/${encodeURIComponent(row.id)}/media?variant=full`,
    thumbUrl: `${mediaApiBase}/${encodeURIComponent(row.id)}/media?variant=thumb`,
  }
}

function rowToSubmission(
  row: CommunitySubmissionRow,
  opts: {
    viewerUserId?: string | null
    likedIds?: Set<string>
    mediaApiBase?: string
    hasRemoteR2?: boolean
  } = {}
): CommunitySubmission {
  const mediaApiBase = opts.mediaApiBase || '/api/community'
  const { fullUrl, thumbUrl } = resolveMediaUrls(row, mediaApiBase, Boolean(opts.hasRemoteR2))
  return {
    id: row.id,
    author: {
      id: row.user_id,
      name: row.author_name,
      handle: row.author_handle,
      avatarUrl: row.author_avatar,
    },
    title: row.title,
    category: row.category,
    orientation: row.orientation,
    resolution: row.resolution || `${row.width}x${row.height}`,
    series: row.series,
    characterNames: safeJsonStringArray(row.character_names),
    tags: safeJsonStringArray(row.tags),
    artStyle: row.art_style,
    mood: row.mood,
    description: row.description,
    sourceUrl: row.source_url,
    primaryColors: safeJsonStringArray(row.primary_colors),
    colorPalette: row.color_palette,
    width: Number(row.width),
    height: Number(row.height),
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    r2FullKey: row.r2_full_key,
    r2ThumbKey: row.r2_thumb_key,
    fullUrl,
    thumbUrl,
    status: row.status,
    rejectReason: row.reject_reason,
    likeCount: Number(row.like_count || 0),
    downloadCount: Number(row.download_count || 0),
    reportCount: Number(row.report_count || 0),
    likedByMe: opts.likedIds ? opts.likedIds.has(row.id) : false,
    isOwner: Boolean(opts.viewerUserId && row.user_id === opts.viewerUserId),
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at ? Number(row.reviewed_at) : null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  }
}

export async function putCommunityObject(
  key: string,
  bytes: Uint8Array,
  contentType: string
): Promise<void> {
  const r2 = await getR2()
  if (r2) {
    await r2.put(key, bytes, {
      httpMetadata: {
        contentType,
        cacheControl: key.startsWith('public/')
          ? 'public, max-age=31536000, immutable'
          : 'private, no-store',
      },
    })
    return
  }
  getDevStore().objects.set(key, { bytes, contentType })
}

export async function getCommunityObject(
  key: string
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const r2 = await getR2()
  if (r2) {
    const obj = await r2.get(key)
    if (!obj) return null
    const buf = await obj.arrayBuffer()
    return {
      bytes: new Uint8Array(buf),
      contentType: obj.httpMetadata?.contentType || 'application/octet-stream',
    }
  }
  return getDevStore().objects.get(key) || null
}

export async function deleteCommunityObject(key: string): Promise<void> {
  if (!key) return
  const r2 = await getR2()
  if (r2) {
    await r2.delete(key).catch(() => {})
    return
  }
  getDevStore().objects.delete(key)
}

async function moveObjectToPublic(
  sourceKey: string,
  destKey: string,
  fallbackMime: string
): Promise<void> {
  if (sourceKey === destKey) return
  const existing = await getCommunityObject(sourceKey)
  if (!existing) {
    throw new CommunityError('missing_media', 'Stored wallpaper file was not found in R2', 404)
  }
  await putCommunityObject(destKey, existing.bytes, existing.contentType || fallbackMime)
  await deleteCommunityObject(sourceKey)
}

export async function createCommunitySubmission(params: {
  author: CommunityAuthor
  metadata: CommunityMetadataInput
  fullBytes: Uint8Array
  fullMimeType: string
  thumbBytes: Uint8Array
  thumbMimeType?: string
  mediaApiBase?: string
}): Promise<CommunitySubmission> {
  if (!COMMUNITY_ALLOWED_MIME_TYPES.has(params.fullMimeType)) {
    throw new CommunityError(
      'unsupported_type',
      'Only JPG, PNG, and WebP images are supported',
      400
    )
  }
  if (params.fullBytes.byteLength === 0 || params.fullBytes.byteLength > COMMUNITY_MAX_FILE_BYTES) {
    throw new CommunityError(
      'invalid_size',
      `Image must be between 1 byte and ${Math.round(COMMUNITY_MAX_FILE_BYTES / (1024 * 1024))} MB`,
      400
    )
  }
  if (params.thumbBytes.byteLength === 0 || params.thumbBytes.byteLength > COMMUNITY_MAX_THUMB_BYTES) {
    throw new CommunityError('invalid_thumbnail', 'Thumbnail image is invalid or too large', 400)
  }

  const normalized = normalizeCommunityMetadata(params.metadata)
  const db = await getD1()
  const now = Date.now()
  const oneDayAgo = now - 24 * 60 * 60 * 1000

  if (db) {
    await ensureCommunityTables(db)
    const banRow = (await db
      .prepare(`SELECT reason FROM community_bans WHERE user_id = ?`)
      .bind(params.author.id)
      .first()) as { reason?: string | null } | null
    if (banRow) {
      const reason = typeof banRow.reason === 'string' && banRow.reason.trim() ? `: ${banRow.reason.trim()}` : ''
      throw new CommunityError(
        'user_banned',
        `Your account is banned from uploading to the community${reason}`,
        403
      )
    }
    const countRow = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM community_submissions
         WHERE user_id = ? AND created_at >= ?`
      )
      .bind(params.author.id, oneDayAgo)
      .first()
    if (Number(countRow?.cnt || 0) >= COMMUNITY_MAX_DAILY_SUBMISSIONS) {
      throw new CommunityError(
        'rate_limited',
        `Daily upload limit reached (${COMMUNITY_MAX_DAILY_SUBMISSIONS}/day). Try again tomorrow.`,
        429
      )
    }
  } else {
    let recentCount = 0
    for (const row of getDevStore().submissions.values()) {
      if (row.user_id === params.author.id && row.created_at >= oneDayAgo) recentCount++
    }
    if (recentCount >= COMMUNITY_MAX_DAILY_SUBMISSIONS) {
      throw new CommunityError(
        'rate_limited',
        `Daily upload limit reached (${COMMUNITY_MAX_DAILY_SUBMISSIONS}/day). Try again tomorrow.`,
        429
      )
    }
  }

  const id = randomHex(12)
  const privateToken = randomHex(12)
  const fullExt = extForMimeType(params.fullMimeType)
  const thumbMime = params.thumbMimeType && COMMUNITY_ALLOWED_MIME_TYPES.has(params.thumbMimeType)
    ? params.thumbMimeType
    : 'image/webp'
  const thumbExt = extForMimeType(thumbMime)

  const r2FullKey = `pending/${id}/${privateToken}/full.${fullExt}`
  const r2ThumbKey = `pending/${id}/${privateToken}/thumb.${thumbExt}`

  await Promise.all([
    putCommunityObject(r2FullKey, params.fullBytes, params.fullMimeType),
    putCommunityObject(r2ThumbKey, params.thumbBytes, thumbMime),
  ])

  const row: CommunitySubmissionRow = {
    id,
    user_id: params.author.id,
    author_name: (params.author.name || 'Curator').slice(0, 80),
    author_handle: params.author.handle ? params.author.handle.slice(0, 60) : null,
    author_avatar: params.author.avatarUrl || null,
    title: normalized.title,
    category: normalized.category,
    orientation: normalized.orientation,
    resolution: normalized.resolution,
    series: normalized.series,
    character_names: JSON.stringify(normalized.characterNames),
    tags: JSON.stringify(normalized.tags),
    art_style: normalized.artStyle,
    mood: normalized.mood,
    description: normalized.description,
    source_url: normalized.sourceUrl,
    primary_colors: JSON.stringify(normalized.primaryColors),
    color_palette: normalized.colorPalette,
    width: normalized.width,
    height: normalized.height,
    mime_type: params.fullMimeType,
    file_size: params.fullBytes.byteLength,
    r2_full_key: r2FullKey,
    r2_thumb_key: r2ThumbKey,
    status: 'pending',
    reject_reason: null,
    like_count: 0,
    download_count: 0,
    report_count: 0,
    reviewed_by: null,
    reviewed_at: null,
    created_at: now,
    updated_at: now,
  }

  try {
    if (db) {
      await db
        .prepare(
          `INSERT INTO community_submissions (
            id, user_id, author_name, author_handle, author_avatar,
            title, category, orientation, resolution, series,
            character_names, tags, art_style, mood, description,
            source_url, primary_colors, color_palette,
            width, height, mime_type, file_size,
            r2_full_key, r2_thumb_key, status, reject_reason,
            like_count, download_count, report_count,
            reviewed_by, reviewed_at, created_at, updated_at
          ) VALUES (
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?
          )`
        )
        .bind(
          row.id, row.user_id, row.author_name, row.author_handle, row.author_avatar,
          row.title, row.category, row.orientation, row.resolution, row.series,
          row.character_names, row.tags, row.art_style, row.mood, row.description,
          row.source_url, row.primary_colors, row.color_palette,
          row.width, row.height, row.mime_type, row.file_size,
          row.r2_full_key, row.r2_thumb_key, row.status, row.reject_reason,
          row.like_count, row.download_count, row.report_count,
          row.reviewed_by, row.reviewed_at, row.created_at, row.updated_at
        )
        .run()
    } else {
      getDevStore().submissions.set(row.id, row)
    }
  } catch (err) {
    await Promise.all([deleteCommunityObject(r2FullKey), deleteCommunityObject(r2ThumbKey)])
    throw err
  }

  const hasRemoteR2 = Boolean(await getR2())
  return rowToSubmission(row, {
    viewerUserId: params.author.id,
    mediaApiBase: params.mediaApiBase,
    hasRemoteR2,
  })
}

async function getLikedIdsForUser(
  db: any | null,
  viewerUserId: string | null | undefined,
  submissionIds: string[]
): Promise<Set<string>> {
  const liked = new Set<string>()
  if (!viewerUserId || submissionIds.length === 0) return liked

  if (db) {
    const placeholders = submissionIds.map(() => '?').join(',')
    const res = await db
      .prepare(
        `SELECT submission_id FROM community_likes
         WHERE user_id = ? AND submission_id IN (${placeholders})`
      )
      .bind(viewerUserId, ...submissionIds)
      .all()
    for (const r of res?.results || []) {
      liked.add(String(r.submission_id))
    }
    return liked
  }

  const devLikes = getDevStore().likes
  for (const id of submissionIds) {
    if (devLikes.has(`${id}::${viewerUserId}`)) liked.add(id)
  }
  return liked
}

export async function listApprovedCommunitySubmissions(params: {
  viewerUserId?: string | null
  category?: string | null
  orientation?: string | null
  sort?: CommunitySort
  query?: string | null
  limit?: number
  offset?: number
  mediaApiBase?: string
}): Promise<{ items: CommunitySubmission[]; total: number }> {
  const limit = Math.min(Math.max(Number(params.limit) || 40, 1), 100)
  const offset = Math.max(Number(params.offset) || 0, 0)
  const sort: CommunitySort =
    params.sort === 'popular' || params.sort === 'downloads' ? params.sort : 'newest'
  const category = params.category?.trim()
  const orientation = params.orientation?.trim()
  const q = params.query?.trim().toLowerCase() || ''

  const db = await getD1()
  let rows: CommunitySubmissionRow[] = []
  let total = 0

  if (db) {
    await ensureCommunityTables(db)
    const where: string[] = [`status = 'approved'`]
    const binds: any[] = []
    if (category && category.toLowerCase() !== 'all') {
      where.push(`LOWER(category) = LOWER(?)`)
      binds.push(category)
    }
    if (orientation === 'Mobile' || orientation === 'Desktop') {
      where.push(`orientation = ?`)
      binds.push(orientation)
    }
    if (q) {
      const likeTerm = `%${q}%`
      where.push(
        `(LOWER(title) LIKE ? OR LOWER(COALESCE(series,'')) LIKE ? OR LOWER(tags) LIKE ? OR LOWER(character_names) LIKE ? OR LOWER(COALESCE(author_name,'')) LIKE ? OR LOWER(COALESCE(mood,'')) LIKE ? OR LOWER(COALESCE(art_style,'')) LIKE ?)`
      )
      binds.push(likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm, likeTerm)
    }
    const whereSql = where.join(' AND ')
    const orderBy =
      sort === 'popular'
        ? `like_count DESC, created_at DESC`
        : sort === 'downloads'
          ? `download_count DESC, created_at DESC`
          : `created_at DESC`

    const countRow = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM community_submissions WHERE ${whereSql}`)
      .bind(...binds)
      .first()
    total = Number(countRow?.cnt || 0)

    const res = await db
      .prepare(
        `SELECT * FROM community_submissions
         WHERE ${whereSql}
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`
      )
      .bind(...binds, limit, offset)
      .all()
    rows = (res?.results || []) as CommunitySubmissionRow[]
  } else {
    let all = Array.from(getDevStore().submissions.values()).filter((r) => r.status === 'approved')
    if (category && category.toLowerCase() !== 'all') {
      all = all.filter((r) => r.category.toLowerCase() === category.toLowerCase())
    }
    if (orientation === 'Mobile' || orientation === 'Desktop') {
      all = all.filter((r) => r.orientation === orientation)
    }
    if (q) {
      all = all.filter((r) => {
        const hay = [
          r.title,
          r.series || '',
          r.tags,
          r.character_names,
          r.author_name,
          r.mood || '',
          r.art_style || '',
        ]
          .join(' ')
          .toLowerCase()
        return hay.includes(q)
      })
    }
    all.sort((a, b) => {
      if (sort === 'popular') return b.like_count - a.like_count || b.created_at - a.created_at
      if (sort === 'downloads') return b.download_count - a.download_count || b.created_at - a.created_at
      return b.created_at - a.created_at
    })
    total = all.length
    rows = all.slice(offset, offset + limit)
  }

  const likedIds = await getLikedIdsForUser(
    db,
    params.viewerUserId,
    rows.map((r) => r.id)
  )
  const hasRemoteR2 = Boolean(await getR2())
  return {
    items: rows.map((row) =>
      rowToSubmission(row, {
        viewerUserId: params.viewerUserId,
        likedIds,
        mediaApiBase: params.mediaApiBase,
        hasRemoteR2,
      })
    ),
    total,
  }
}

export async function getCommunitySubmissionRow(id: string): Promise<CommunitySubmissionRow | null> {
  const db = await getD1()
  if (db) {
    await ensureCommunityTables(db)
    const row = await db
      .prepare(`SELECT * FROM community_submissions WHERE id = ?`)
      .bind(id)
      .first()
    return (row as CommunitySubmissionRow) || null
  }
  return getDevStore().submissions.get(id) || null
}

export async function getCommunitySubmissionById(
  id: string,
  viewerUserId?: string | null,
  opts?: { allowOwnerOrAdmin?: boolean; isAdmin?: boolean; mediaApiBase?: string }
): Promise<CommunitySubmission | null> {
  const row = await getCommunitySubmissionRow(id)
  if (!row) return null
  if (row.status !== 'approved') {
    const canSee =
      opts?.allowOwnerOrAdmin && (opts.isAdmin || (viewerUserId && row.user_id === viewerUserId))
    if (!canSee) return null
  }
  const db = await getD1()
  const likedIds = await getLikedIdsForUser(db, viewerUserId, [row.id])
  const hasRemoteR2 = Boolean(await getR2())
  return rowToSubmission(row, {
    viewerUserId,
    likedIds,
    mediaApiBase: opts?.mediaApiBase,
    hasRemoteR2,
  })
}

export async function listUserCommunitySubmissions(
  userId: string,
  mediaApiBase?: string
): Promise<CommunitySubmission[]> {
  const db = await getD1()
  let rows: CommunitySubmissionRow[] = []
  if (db) {
    await ensureCommunityTables(db)
    const res = await db
      .prepare(
        `SELECT * FROM community_submissions
         WHERE user_id = ? AND status != 'removed'
         ORDER BY created_at DESC
         LIMIT 100`
      )
      .bind(userId)
      .all()
    rows = (res?.results || []) as CommunitySubmissionRow[]
  } else {
    rows = Array.from(getDevStore().submissions.values())
      .filter((r) => r.user_id === userId && r.status !== 'removed')
      .sort((a, b) => b.created_at - a.created_at)
  }
  const likedIds = await getLikedIdsForUser(
    db,
    userId,
    rows.map((r) => r.id)
  )
  const hasRemoteR2 = Boolean(await getR2())
  return rows.map((row) =>
    rowToSubmission(row, { viewerUserId: userId, likedIds, mediaApiBase, hasRemoteR2 })
  )
}

export async function listAdminCommunitySubmissions(params: {
  adminUserId: string
  filter: 'pending' | 'reported' | 'approved' | 'rejected'
  limit?: number
  mediaApiBase?: string
}): Promise<{ items: CommunitySubmission[]; counts: CommunityAdminCounts }> {
  const limit = Math.min(Math.max(Number(params.limit) || 60, 1), 100)
  const db = await getD1()
  let rows: CommunitySubmissionRow[] = []
  let counts: CommunityAdminCounts = { pending: 0, reported: 0, approved: 0, rejected: 0 }

  if (db) {
    await ensureCommunityTables(db)
    const countRows = await db
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
           SUM(CASE WHEN report_count > 0 AND status != 'removed' THEN 1 ELSE 0 END) AS reported,
           SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
           SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected
         FROM community_submissions`
      )
      .first()
    counts = {
      pending: Number(countRows?.pending || 0),
      reported: Number(countRows?.reported || 0),
      approved: Number(countRows?.approved || 0),
      rejected: Number(countRows?.rejected || 0),
    }

    const sql =
      params.filter === 'reported'
        ? `SELECT * FROM community_submissions WHERE report_count > 0 AND status != 'removed' ORDER BY report_count DESC, updated_at DESC LIMIT ?`
        : `SELECT * FROM community_submissions WHERE status = ? ORDER BY created_at DESC LIMIT ?`

    const res =
      params.filter === 'reported'
        ? await db.prepare(sql).bind(limit).all()
        : await db.prepare(sql).bind(params.filter, limit).all()
    rows = (res?.results || []) as CommunitySubmissionRow[]
  } else {
    const all = Array.from(getDevStore().submissions.values())
    counts = {
      pending: all.filter((r) => r.status === 'pending').length,
      reported: all.filter((r) => r.report_count > 0 && r.status !== 'removed').length,
      approved: all.filter((r) => r.status === 'approved').length,
      rejected: all.filter((r) => r.status === 'rejected').length,
    }
    rows =
      params.filter === 'reported'
        ? all
            .filter((r) => r.report_count > 0 && r.status !== 'removed')
            .sort((a, b) => b.report_count - a.report_count || b.updated_at - a.updated_at)
        : all
            .filter((r) => r.status === params.filter)
            .sort((a, b) => b.created_at - a.created_at)
    rows = rows.slice(0, limit)
  }

  const hasRemoteR2 = Boolean(await getR2())
  return {
    items: rows.map((row) =>
      rowToSubmission(row, {
        viewerUserId: params.adminUserId,
        mediaApiBase: params.mediaApiBase,
        hasRemoteR2,
      })
    ),
    counts,
  }
}

export async function reviewCommunitySubmission(params: {
  id: string
  adminUserId: string
  action: 'approve' | 'reject' | 'remove' | 'dismiss_reports' | 'edit'
  rejectReason?: string | null
  metadataPatch?: Partial<CommunityMetadataInput>
  mediaApiBase?: string
}): Promise<CommunitySubmission> {
  const row = await getCommunitySubmissionRow(params.id)
  if (!row) {
    throw new CommunityError('not_found', 'Submission not found', 404)
  }

  const db = await getD1()
  const now = Date.now()
  let nextFullKey = row.r2_full_key
  let nextThumbKey = row.r2_thumb_key
  let nextStatus: CommunityStatus = row.status
  let nextRejectReason = row.reject_reason
  let nextReportCount = row.report_count

  const mergedMeta = normalizeCommunityMetadata({
    title: params.metadataPatch?.title ?? row.title,
    category: params.metadataPatch?.category ?? row.category,
    orientation: params.metadataPatch?.orientation ?? row.orientation,
    series: params.metadataPatch?.series !== undefined ? params.metadataPatch.series : row.series,
    characterNames:
      params.metadataPatch?.characterNames !== undefined
        ? params.metadataPatch.characterNames
        : safeJsonStringArray(row.character_names),
    tags:
      params.metadataPatch?.tags !== undefined
        ? params.metadataPatch.tags
        : safeJsonStringArray(row.tags),
    artStyle:
      params.metadataPatch?.artStyle !== undefined ? params.metadataPatch.artStyle : row.art_style,
    mood: params.metadataPatch?.mood !== undefined ? params.metadataPatch.mood : row.mood,
    description:
      params.metadataPatch?.description !== undefined
        ? params.metadataPatch.description
        : row.description,
    sourceUrl:
      params.metadataPatch?.sourceUrl !== undefined
        ? params.metadataPatch.sourceUrl
        : row.source_url,
    primaryColors:
      params.metadataPatch?.primaryColors !== undefined
        ? params.metadataPatch.primaryColors
        : safeJsonStringArray(row.primary_colors),
    colorPalette:
      params.metadataPatch?.colorPalette !== undefined
        ? params.metadataPatch.colorPalette
        : row.color_palette,
    width: row.width,
    height: row.height,
  })

  if (params.action === 'approve') {
    const fullExt = extForMimeType(row.mime_type)
    const thumbExt = row.r2_thumb_key.split('.').pop() || 'webp'
    const targetFullKey = `public/${row.id}/full.${fullExt}`
    const targetThumbKey = `public/${row.id}/thumb.${thumbExt}`

    await moveObjectToPublic(row.r2_full_key, targetFullKey, row.mime_type)
    await moveObjectToPublic(row.r2_thumb_key, targetThumbKey, `image/${thumbExt}`)

    nextFullKey = targetFullKey
    nextThumbKey = targetThumbKey
    nextStatus = 'approved'
    nextRejectReason = null
    nextReportCount = 0
  } else if (params.action === 'reject') {
    await Promise.all([
      deleteCommunityObject(row.r2_full_key),
      deleteCommunityObject(row.r2_thumb_key),
    ])
    nextStatus = 'rejected'
    nextRejectReason =
      typeof params.rejectReason === 'string' && params.rejectReason.trim()
        ? params.rejectReason.trim().slice(0, 180)
        : 'Did not meet community guidelines'
  } else if (params.action === 'remove') {
    await Promise.all([
      deleteCommunityObject(row.r2_full_key),
      deleteCommunityObject(row.r2_thumb_key),
    ])
    nextStatus = 'removed'
    nextRejectReason =
      typeof params.rejectReason === 'string' && params.rejectReason.trim()
        ? params.rejectReason.trim().slice(0, 180)
        : 'Removed by moderator'
  } else if (params.action === 'dismiss_reports') {
    nextReportCount = 0
  } else if (params.action === 'edit') {
    // Metadata-only update (rename / recategorize / edit tags) without touching status or R2 objects
  }

  const updated: CommunitySubmissionRow = {
    ...row,
    title: mergedMeta.title,
    category: mergedMeta.category,
    orientation: mergedMeta.orientation,
    series: mergedMeta.series,
    character_names: JSON.stringify(mergedMeta.characterNames),
    tags: JSON.stringify(mergedMeta.tags),
    art_style: mergedMeta.artStyle,
    mood: mergedMeta.mood,
    description: mergedMeta.description,
    source_url: mergedMeta.sourceUrl,
    primary_colors: JSON.stringify(mergedMeta.primaryColors),
    color_palette: mergedMeta.colorPalette,
    r2_full_key: nextFullKey,
    r2_thumb_key: nextThumbKey,
    status: nextStatus,
    reject_reason: nextRejectReason,
    report_count: nextReportCount,
    reviewed_by: params.action === 'edit' ? row.reviewed_by : params.adminUserId,
    reviewed_at: params.action === 'edit' ? row.reviewed_at : now,
    updated_at: now,
  }

  if (db) {
    await ensureCommunityTables(db)
    const stmts = [
      db
        .prepare(
          `UPDATE community_submissions
           SET title = ?, category = ?, orientation = ?, series = ?,
               character_names = ?, tags = ?, art_style = ?, mood = ?,
               description = ?, source_url = ?, primary_colors = ?, color_palette = ?,
               r2_full_key = ?, r2_thumb_key = ?, status = ?, reject_reason = ?,
               report_count = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(
          updated.title, updated.category, updated.orientation, updated.series,
          updated.character_names, updated.tags, updated.art_style, updated.mood,
          updated.description, updated.source_url, updated.primary_colors, updated.color_palette,
          updated.r2_full_key, updated.r2_thumb_key, updated.status, updated.reject_reason,
          updated.report_count, updated.reviewed_by, updated.reviewed_at, updated.updated_at,
          updated.id
        ),
    ]
    if (params.action === 'approve' || params.action === 'dismiss_reports') {
      stmts.push(
        db
          .prepare(`UPDATE community_reports SET status = 'dismissed' WHERE submission_id = ? AND status = 'open'`)
          .bind(updated.id)
      )
    } else if (params.action === 'remove') {
      stmts.push(
        db
          .prepare(`UPDATE community_reports SET status = 'resolved' WHERE submission_id = ? AND status = 'open'`)
          .bind(updated.id)
      )
    }
    await db.batch(stmts)
  } else {
    getDevStore().submissions.set(updated.id, updated)
    if (params.action === 'approve' || params.action === 'dismiss_reports' || params.action === 'remove') {
      const nextReportStatus = params.action === 'remove' ? 'resolved' : 'dismissed'
      for (const report of getDevStore().reports.values()) {
        if (report.submission_id === updated.id && report.status === 'open') {
          report.status = nextReportStatus
        }
      }
    }
  }

  const hasRemoteR2 = Boolean(await getR2())
  return rowToSubmission(updated, {
    viewerUserId: params.adminUserId,
    mediaApiBase: params.mediaApiBase,
    hasRemoteR2,
  })
}

export async function toggleCommunityLike(
  submissionId: string,
  userId: string
): Promise<{ liked: boolean; likeCount: number }> {
  const row = await getCommunitySubmissionRow(submissionId)
  if (!row || row.status !== 'approved') {
    throw new CommunityError('not_found', 'Community wallpaper not found', 404)
  }

  const db = await getD1()
  const now = Date.now()
  if (db) {
    await ensureCommunityTables(db)
    const existing = await db
      .prepare(`SELECT 1 FROM community_likes WHERE submission_id = ? AND user_id = ?`)
      .bind(submissionId, userId)
      .first()

    if (existing) {
      await db.batch([
        db
          .prepare(`DELETE FROM community_likes WHERE submission_id = ? AND user_id = ?`)
          .bind(submissionId, userId),
        db
          .prepare(
            `UPDATE community_submissions
             SET like_count = MAX(0, like_count - 1), updated_at = ?
             WHERE id = ?`
          )
          .bind(now, submissionId),
      ])
    } else {
      await db.batch([
        db
          .prepare(`INSERT OR IGNORE INTO community_likes (submission_id, user_id, created_at) VALUES (?, ?, ?)`)
          .bind(submissionId, userId, now),
        db
          .prepare(
            `UPDATE community_submissions
             SET like_count = like_count + 1, updated_at = ?
             WHERE id = ?`
          )
          .bind(now, submissionId),
      ])
    }
    const updated = await db
      .prepare(`SELECT like_count FROM community_submissions WHERE id = ?`)
      .bind(submissionId)
      .first()
    return { liked: !existing, likeCount: Number(updated?.like_count || 0) }
  }

  const key = `${submissionId}::${userId}`
  const store = getDevStore()
  if (store.likes.has(key)) {
    store.likes.delete(key)
    row.like_count = Math.max(0, row.like_count - 1)
    row.updated_at = now
    return { liked: false, likeCount: row.like_count }
  }
  store.likes.add(key)
  row.like_count += 1
  row.updated_at = now
  return { liked: true, likeCount: row.like_count }
}

export async function reportCommunitySubmission(params: {
  submissionId: string
  reporterUserId: string
  reason: CommunityReportReason
  details?: string | null
}): Promise<{ reportCount: number; autoHidden: boolean }> {
  const row = await getCommunitySubmissionRow(params.submissionId)
  if (!row || row.status !== 'approved') {
    throw new CommunityError('not_found', 'Community wallpaper not found', 404)
  }
  if (!['nsfw', 'copyright', 'spam', 'other'].includes(params.reason)) {
    throw new CommunityError('invalid_reason', 'Invalid report reason', 400)
  }

  const details =
    typeof params.details === 'string' && params.details.trim()
      ? params.details.trim().slice(0, 240)
      : null
  const db = await getD1()
  const now = Date.now()
  const reportId = randomHex(10)

  if (db) {
    await ensureCommunityTables(db)
    await db
      .prepare(
        `INSERT OR IGNORE INTO community_reports (id, submission_id, reporter_user_id, reason, details, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'open', ?)`
      )
      .bind(reportId, params.submissionId, params.reporterUserId, params.reason, details, now)
      .run()

    const countRow = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM community_reports WHERE submission_id = ? AND status = 'open'`
      )
      .bind(params.submissionId)
      .first()
    const reportCount = Number(countRow?.cnt || 0)
    const autoHidden = reportCount >= COMMUNITY_AUTO_HIDE_REPORT_THRESHOLD
    await db
      .prepare(
        `UPDATE community_submissions
         SET report_count = ?,
             status = CASE WHEN ? THEN 'pending' ELSE status END,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(reportCount, autoHidden ? 1 : 0, now, params.submissionId)
      .run()
    return { reportCount, autoHidden }
  }

  const store = getDevStore()
  const duplicate = Array.from(store.reports.values()).some(
    (r) =>
      r.submission_id === params.submissionId &&
      r.reporter_user_id === params.reporterUserId &&
      r.status === 'open'
  )
  if (!duplicate) {
    store.reports.set(reportId, {
      id: reportId,
      submission_id: params.submissionId,
      reporter_user_id: params.reporterUserId,
      reason: params.reason,
      details,
      status: 'open',
      created_at: now,
    })
  }
  const openCount = Array.from(store.reports.values()).filter(
    (r) => r.submission_id === params.submissionId && r.status === 'open'
  ).length
  row.report_count = openCount
  const autoHidden = openCount >= COMMUNITY_AUTO_HIDE_REPORT_THRESHOLD
  if (autoHidden) row.status = 'pending'
  row.updated_at = now
  return { reportCount: openCount, autoHidden }
}

export async function deleteOwnCommunitySubmission(
  id: string,
  userId: string,
  isAdmin: boolean
): Promise<boolean> {
  const row = await getCommunitySubmissionRow(id)
  if (!row) return false
  if (row.user_id !== userId && !isAdmin) {
    throw new CommunityError('forbidden', 'You can only delete your own submissions', 403)
  }

  await Promise.all([
    deleteCommunityObject(row.r2_full_key),
    deleteCommunityObject(row.r2_thumb_key),
  ])

  const db = await getD1()
  if (db) {
    await ensureCommunityTables(db)
    await db.batch([
      db.prepare(`DELETE FROM community_likes WHERE submission_id = ?`).bind(id),
      db.prepare(`DELETE FROM community_reports WHERE submission_id = ?`).bind(id),
      db.prepare(`DELETE FROM community_submissions WHERE id = ?`).bind(id),
    ])
  } else {
    const store = getDevStore()
    store.submissions.delete(id)
    for (const key of Array.from(store.likes)) {
      if (key.startsWith(`${id}::`)) store.likes.delete(key)
    }
    for (const [rId, r] of Array.from(store.reports.entries())) {
      if (r.submission_id === id) store.reports.delete(rId)
    }
  }
  return true
}

export async function incrementCommunityDownload(id: string): Promise<void> {
  const db = await getD1()
  if (db) {
    await ensureCommunityTables(db)
    await db
      .prepare(
        `UPDATE community_submissions
         SET download_count = download_count + 1
         WHERE id = ? AND status = 'approved'`
      )
      .bind(id)
      .run()
    return
  }
  const row = getDevStore().submissions.get(id)
  if (row && row.status === 'approved') row.download_count += 1
}

export async function parseMultipartCommunityUpload(
  request: Request
): Promise<{
  metadata: CommunityMetadataInput
  fullBytes: Uint8Array
  fullMimeType: string
  thumbBytes: Uint8Array
  thumbMimeType: string
}> {
  const form = await request.formData()
  const fullEntry = form.get('image')
  const thumbEntry = form.get('thumbnail')

  if (!(fullEntry instanceof File)) {
    throw new CommunityError('missing_image', 'Please attach a wallpaper image', 400)
  }
  const fullMimeType = (fullEntry.type || 'image/jpeg').toLowerCase()
  const fullBytes = new Uint8Array(await fullEntry.arrayBuffer())

  let thumbBytes: Uint8Array
  let thumbMimeType: string
  if (thumbEntry instanceof File && thumbEntry.size > 0) {
    thumbBytes = new Uint8Array(await thumbEntry.arrayBuffer())
    thumbMimeType = (thumbEntry.type || 'image/webp').toLowerCase()
  } else {
    if (fullBytes.byteLength > COMMUNITY_MAX_THUMB_BYTES) {
      throw new CommunityError('missing_thumbnail', 'Thumbnail is required for large images', 400)
    }
    thumbBytes = fullBytes
    thumbMimeType = fullMimeType
  }

  const getStr = (k: string) => {
    const v = form.get(k)
    return typeof v === 'string' ? v : ''
  }

  return {
    metadata: {
      title: getStr('title'),
      category: getStr('category'),
      orientation: getStr('orientation') || null,
      series: getStr('series') || null,
      characterNames: getStr('characterNames') || null,
      tags: getStr('tags') || null,
      artStyle: getStr('artStyle') || null,
      mood: getStr('mood') || null,
      description: getStr('description') || null,
      sourceUrl: getStr('sourceUrl') || null,
      primaryColors: getStr('primaryColors') || null,
      colorPalette: getStr('colorPalette') || null,
      width: Number(getStr('width')),
      height: Number(getStr('height')),
    },
    fullBytes,
    fullMimeType,
    thumbBytes,
    thumbMimeType,
  }
}

export function buildCommunityImageResponse(
  obj: { bytes: Uint8Array; contentType: string },
  isPublic: boolean
): Response {
  const copy = new Uint8Array(obj.bytes.byteLength)
  copy.set(obj.bytes)
  return new Response(copy, {
    status: 200,
    headers: {
      'Content-Type': obj.contentType || 'image/webp',
      'Cache-Control': isPublic
        ? 'public, max-age=31536000, immutable'
        : 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export function communityErrorResponse(err: unknown, fallback = 'Community request failed'): Response {
  if (err instanceof CommunityError) {
    return Response.json(
      { error: err.code, message: err.message },
      { status: err.status, headers: { 'Cache-Control': 'no-store' } }
    )
  }
  console.error('Community API error:', err)
  return Response.json(
    { error: 'server_error', message: fallback },
    { status: 500, headers: { 'Cache-Control': 'no-store' } }
  )
}

export interface CommunityConfig {
  notice: string
  rules: string[]
  updatedAt: number
}

const COMMUNITY_CONFIG_KEY = 'community_info'
export const COMMUNITY_MAX_NOTICE_LEN = 280
export const COMMUNITY_MAX_RULES_COUNT = 20
export const COMMUNITY_MAX_RULE_LEN = 240

export const DEFAULT_COMMUNITY_RULES: string[] = [
  'High-resolution, clean wallpapers only (minimum 400px, no blurry screenshots).',
  'No watermarks, logos, or promotional overlays.',
  'Credit the original artist or link the source when known.',
  'No NSFW, hateful, or offensive content.',
  'No duplicate uploads already in the gallery.',
]

export async function getCommunityConfig(): Promise<CommunityConfig> {
  const db = await getD1()
  if (!db) {
    return { notice: '', rules: DEFAULT_COMMUNITY_RULES, updatedAt: 0 }
  }
  try {
    await ensureCommunityTables(db)
    const row = (await db
      .prepare(`SELECT value, updated_at FROM community_config WHERE key = ?`)
      .bind(COMMUNITY_CONFIG_KEY)
      .first()) as { value?: string; updated_at?: number } | null
    if (!row?.value) {
      return { notice: '', rules: DEFAULT_COMMUNITY_RULES, updatedAt: 0 }
    }
    const parsed = JSON.parse(row.value) as Partial<CommunityConfig>
    const notice = typeof parsed.notice === 'string' ? parsed.notice.trim().slice(0, COMMUNITY_MAX_NOTICE_LEN) : ''
    const rules = Array.isArray(parsed.rules)
      ? parsed.rules
          .filter((r): r is string => typeof r === 'string')
          .map((r) => r.trim().slice(0, COMMUNITY_MAX_RULE_LEN))
          .filter(Boolean)
          .slice(0, COMMUNITY_MAX_RULES_COUNT)
      : DEFAULT_COMMUNITY_RULES
    return {
      notice,
      rules: rules.length > 0 ? rules : DEFAULT_COMMUNITY_RULES,
      updatedAt: Number(row.updated_at || parsed.updatedAt || 0),
    }
  } catch (err) {
    console.warn('Failed to load community config, using defaults:', err)
    return { notice: '', rules: DEFAULT_COMMUNITY_RULES, updatedAt: 0 }
  }
}

export async function updateCommunityConfig(input: {
  notice?: string | null
  rules?: string[] | null
  adminUserId: string
}): Promise<CommunityConfig> {
  const db = await getD1()
  if (!db) {
    throw new CommunityError('db_unavailable', 'Database unavailable', 503)
  }
  await ensureCommunityTables(db)
  const notice = typeof input.notice === 'string' ? input.notice.trim().slice(0, COMMUNITY_MAX_NOTICE_LEN) : ''
  const rawRules = Array.isArray(input.rules) ? input.rules : []
  const rules = rawRules
    .filter((r): r is string => typeof r === 'string')
    .map((r) => r.trim().slice(0, COMMUNITY_MAX_RULE_LEN))
    .filter(Boolean)
    .slice(0, COMMUNITY_MAX_RULES_COUNT)

  if (rules.length === 0) {
    throw new CommunityError('invalid_rules', 'Provide at least one non-empty rule', 400)
  }

  const now = Date.now()
  const payload: CommunityConfig = { notice, rules, updatedAt: now }
  await db
    .prepare(
      `INSERT INTO community_config (key, value, updated_by, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    )
    .bind(COMMUNITY_CONFIG_KEY, JSON.stringify(payload), input.adminUserId, now)
    .run()

  return payload
}

export interface CommunityBan {
  userId: string
  authorName: string | null
  authorHandle: string | null
  reason: string | null
  bannedBy: string | null
  createdAt: number
}

export async function listCommunityBans(): Promise<CommunityBan[]> {
  const db = await getD1()
  if (!db) return []
  await ensureCommunityTables(db)
  const res = await db
    .prepare(
      `SELECT user_id, author_name, author_handle, reason, banned_by, created_at
       FROM community_bans
       ORDER BY created_at DESC`
    )
    .all()
  const rows = Array.isArray(res?.results) ? res.results : []
  return rows.map((r: any) => ({
    userId: String(r.user_id || ''),
    authorName: r.author_name ? String(r.author_name) : null,
    authorHandle: r.author_handle ? String(r.author_handle) : null,
    reason: r.reason ? String(r.reason) : null,
    bannedBy: r.banned_by ? String(r.banned_by) : null,
    createdAt: Number(r.created_at || 0),
  }))
}

export async function banCommunityUser(params: {
  userId: string
  authorName?: string | null
  authorHandle?: string | null
  reason?: string | null
  adminUserId: string
}): Promise<CommunityBan> {
  const userId = params.userId.trim()
  if (!userId) {
    throw new CommunityError('invalid_user', 'Missing user id to ban', 400)
  }
  const admins = await getAdminUserIds()
  if (admins.has(userId)) {
    throw new CommunityError('cannot_ban_admin', 'Cannot ban an administrator account', 400)
  }
  const db = await getD1()
  if (!db) {
    throw new CommunityError('db_unavailable', 'Database unavailable', 503)
  }
  await ensureCommunityTables(db)
  const now = Date.now()
  const authorName = params.authorName?.trim().slice(0, 80) || null
  const authorHandle = params.authorHandle?.trim().slice(0, 60) || null
  const reason = params.reason?.trim().slice(0, 180) || null

  await db
    .prepare(
      `INSERT INTO community_bans (user_id, author_name, author_handle, reason, banned_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         author_name = COALESCE(excluded.author_name, community_bans.author_name),
         author_handle = COALESCE(excluded.author_handle, community_bans.author_handle),
         reason = excluded.reason,
         banned_by = excluded.banned_by,
         created_at = excluded.created_at`
    )
    .bind(userId, authorName, authorHandle, reason, params.adminUserId, now)
    .run()

  return {
    userId,
    authorName,
    authorHandle,
    reason,
    bannedBy: params.adminUserId,
    createdAt: now,
  }
}

export async function unbanCommunityUser(userId: string): Promise<void> {
  const cleanId = userId.trim()
  if (!cleanId) {
    throw new CommunityError('invalid_user', 'Missing user id to unban', 400)
  }
  const db = await getD1()
  if (!db) {
    throw new CommunityError('db_unavailable', 'Database unavailable', 503)
  }
  await ensureCommunityTables(db)
  await db.prepare(`DELETE FROM community_bans WHERE user_id = ?`).bind(cleanId).run()
}
