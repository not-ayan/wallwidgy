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

-- Community user-submitted wallpapers stored in Cloudflare R2
CREATE TABLE IF NOT EXISTS community_submissions (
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
);

CREATE INDEX IF NOT EXISTS idx_community_status_created ON community_submissions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_status_likes ON community_submissions(status, like_count DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_user ON community_submissions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS community_likes (
  submission_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (submission_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_community_likes_user ON community_likes(user_id);

CREATE TABLE IF NOT EXISTS community_reports (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL,
  reporter_user_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  UNIQUE(submission_id, reporter_user_id)
);

CREATE INDEX IF NOT EXISTS idx_community_reports_submission ON community_reports(submission_id, status);
