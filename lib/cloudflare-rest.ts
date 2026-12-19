const DEFAULT_CF_ACCOUNT_ID = 'b3c06550dda82165d0aee58b52a162a1'
const DEFAULT_CF_D1_ID = 'c29dd30b-06a5-42b3-82e0-3ad67ff4b5f9'
const DEFAULT_CF_R2_BUCKET = 'wallwidgy'

function getConfig() {
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim()
  if (!token) return null
  return {
    token,
    accountId: (process.env.CLOUDFLARE_ACCOUNT_ID || DEFAULT_CF_ACCOUNT_ID).trim(),
    databaseId: (process.env.CLOUDFLARE_D1_DATABASE_ID || DEFAULT_CF_D1_ID).trim(),
    bucket: (process.env.CLOUDFLARE_R2_BUCKET || DEFAULT_CF_R2_BUCKET).trim(),
  }
}

interface RemotePreparedStatement {
  sql: string
  params: any[]
  bind: (...args: any[]) => RemotePreparedStatement
  first: (col?: string) => Promise<any>
  all: () => Promise<{ results: any[] }>
  run: () => Promise<{ success: boolean }>
}

async function executeD1Rest(
  cfg: NonNullable<ReturnType<typeof getConfig>>,
  sql: string,
  params: any[]
): Promise<any[]> {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${cfg.accountId}/d1/database/${cfg.databaseId}/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sql, params }),
      cache: 'no-store',
    }
  )
  const payload = (await res.json().catch(() => null)) as {
    success?: boolean
    result?: Array<{ results?: any[] }>
    errors?: Array<{ message?: string }>
  } | null

  if (!res.ok || !payload?.success) {
    const msg = payload?.errors?.[0]?.message || `D1 REST query failed (${res.status})`
    throw new Error(msg)
  }
  return payload.result?.[0]?.results || []
}

export function createRemoteD1FromEnv(): any | null {
  const cfg = getConfig()
  if (!cfg) return null

  const makeStatement = (sql: string, boundParams: any[] = []): RemotePreparedStatement => ({
    sql,
    params: boundParams,
    bind(...args: any[]) {
      return makeStatement(sql, args)
    },
    async first(col?: string) {
      const rows = await executeD1Rest(cfg, sql, boundParams)
      const row = rows[0] ?? null
      if (!row) return null
      return col ? row[col] : row
    },
    async all() {
      const rows = await executeD1Rest(cfg, sql, boundParams)
      return { results: rows }
    },
    async run() {
      await executeD1Rest(cfg, sql, boundParams)
      return { success: true }
    },
  })

  return {
    prepare(sql: string) {
      return makeStatement(sql, [])
    },
    async batch(stmts: RemotePreparedStatement[]) {
      const out = []
      for (const s of stmts) {
        const results = await executeD1Rest(cfg, s.sql, s.params)
        out.push({ results, success: true })
      }
      return out
    },
  }
}

function encodeObjectKey(key: string): string {
  return key
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')
}

export function createRemoteR2FromEnv(): any | null {
  const cfg = getConfig()
  if (!cfg) return null

  const baseUrl = `https://api.cloudflare.com/client/v4/accounts/${cfg.accountId}/r2/buckets/${cfg.bucket}/objects`

  return {
    async put(
      key: string,
      bytes: Uint8Array,
      opts?: { httpMetadata?: { contentType?: string; cacheControl?: string } }
    ) {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${cfg.token}`,
      }
      if (opts?.httpMetadata?.contentType) {
        headers['Content-Type'] = opts.httpMetadata.contentType
      }
      if (opts?.httpMetadata?.cacheControl) {
        headers['Cache-Control'] = opts.httpMetadata.cacheControl
      }
      const copy = new Uint8Array(bytes.byteLength)
      copy.set(bytes)
      const res = await fetch(`${baseUrl}/${encodeObjectKey(key)}`, {
        method: 'PUT',
        headers,
        body: copy,
      })
      if (!res.ok) {
        throw new Error(`R2 REST put failed (${res.status})`)
      }
    },
    async get(key: string) {
      const res = await fetch(`${baseUrl}/${encodeObjectKey(key)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
        },
        cache: 'no-store',
      })
      if (res.status === 404) return null
      if (!res.ok) {
        throw new Error(`R2 REST get failed (${res.status})`)
      }
      return {
        arrayBuffer: () => res.arrayBuffer(),
        httpMetadata: {
          contentType: res.headers.get('content-type') || 'application/octet-stream',
        },
      }
    },
    async delete(key: string) {
      const res = await fetch(`${baseUrl}/${encodeObjectKey(key)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
        },
      })
      if (!res.ok && res.status !== 404) {
        throw new Error(`R2 REST delete failed (${res.status})`)
      }
    },
  }
}
