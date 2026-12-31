-- Cloudflare D1 SQL Schema for Tracking Wallpaper Downloads
CREATE TABLE IF NOT EXISTS wallpaper_downloads (
  sha TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  platform TEXT,
  category TEXT,
  download_count INTEGER DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_wallpaper_downloads_count ON wallpaper_downloads(download_count DESC);

-- OAuth 2.0 PKCE short-lived authorization codes for WallWidgy mobile clients
CREATE TABLE IF NOT EXISTS app_auth_codes (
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
);

CREATE INDEX IF NOT EXISTS idx_app_auth_codes_user ON app_auth_codes(user_id);

-- Authorized mobile/app sessions with rotated hashed refresh tokens
CREATE TABLE IF NOT EXISTS app_auth_sessions (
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
);

CREATE INDEX IF NOT EXISTS idx_app_auth_sessions_user ON app_auth_sessions(user_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_app_auth_sessions_refresh ON app_auth_sessions(refresh_token_hash);

-- Remote community config (rules & announcements editable without app releases)
CREATE TABLE IF NOT EXISTS community_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);

-- Banned community uploaders (blocked from creating new submissions)
CREATE TABLE IF NOT EXISTS community_bans (
  user_id TEXT PRIMARY KEY,
  author_name TEXT,
  author_handle TEXT,
  reason TEXT,
  banned_by TEXT,
  created_at INTEGER NOT NULL
);
