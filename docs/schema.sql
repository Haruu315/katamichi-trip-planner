-- ============================================================================
-- みちのり（Katamichi Trip）データベーススキーマ
-- 1) ランタイム実行用（Node.js 24+ node:sqlite）
-- 2) 本番スケール用（PostgreSQL / Supabase 互換定義）
-- ============================================================================

-- [1] SQLite ランタイムスキーマ（src/server/db.ts で自動作成）
CREATE TABLE IF NOT EXISTS snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL DEFAULT 'toyota',
  fetched_at TEXT NOT NULL,
  pricing_json TEXT,
  warnings_json TEXT NOT NULL,
  listings_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS listing_history (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'toyota',
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  ended_at TEXT
);

CREATE TABLE IF NOT EXISTS fetch_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fetched_at TEXT NOT NULL,
  status TEXT NOT NULL,
  listing_count INTEGER NOT NULL DEFAULT 0,
  active_count INTEGER NOT NULL DEFAULT 0,
  error TEXT
);

-- ============================================================================
-- [2] PostgreSQL / Supabase 移行用リレーショナルスキーマ（参考DDL）
-- ============================================================================
/*
CREATE TABLE data_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  official_url TEXT NOT NULL,
  terms_note TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE vehicle_models (
  id TEXT PRIMARY KEY,
  series TEXT NOT NULL,
  label TEXT NOT NULL,
  body_type TEXT,
  luxury BOOLEAN NOT NULL DEFAULT FALSE,
  estimated_km_per_l NUMERIC(4,1)
);

CREATE TABLE vehicle_images (
  id BIGSERIAL PRIMARY KEY,
  vehicle_model_id TEXT NOT NULL REFERENCES vehicle_models(id),
  local_url TEXT NOT NULL,
  source_url TEXT NOT NULL,
  license TEXT NOT NULL,
  license_url TEXT NOT NULL,
  author TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('exterior','interior','rear','cargo')),
  obtained_on DATE NOT NULL,
  modification TEXT NOT NULL
);

CREATE TABLE rental_shops (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES data_providers(id),
  company TEXT NOT NULL,
  name TEXT NOT NULL,
  prefecture TEXT,
  city TEXT,
  address TEXT,
  phone TEXT,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  approximate_lat DOUBLE PRECISION,
  approximate_lon DOUBLE PRECISION,
  hours_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  source_url TEXT
);

CREATE TABLE pricing_rules (
  id BIGSERIAL PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES data_providers(id),
  tiers_json JSONB NOT NULL,
  max_hours INTEGER NOT NULL,
  waiver_daily_yen INTEGER NOT NULL,
  one_way_included BOOLEAN NOT NULL DEFAULT TRUE,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_url TEXT NOT NULL
);

CREATE TABLE vehicle_listings (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES data_providers(id),
  vehicle_number TEXT,
  raw_name TEXT NOT NULL,
  vehicle_model_id TEXT REFERENCES vehicle_models(id),
  pickup_shop_id TEXT NOT NULL REFERENCES rental_shops(id),
  return_label TEXT NOT NULL,
  return_company TEXT,
  return_source_url TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  seats INTEGER,
  transmission TEXT,
  winter_tire BOOLEAN,
  drivetrain TEXT,
  powertrain TEXT,
  etc_equipped BOOLEAN,
  license_years_min INTEGER,
  conditions_raw TEXT,
  reservation_phone TEXT,
  reservation_office TEXT,
  closed BOOLEAN NOT NULL DEFAULT FALSE,
  first_seen_at TIMESTAMPTZ NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ
);

CREATE INDEX idx_listings_active ON vehicle_listings (closed, end_date, start_date);
CREATE INDEX idx_listings_vehicle ON vehicle_listings (vehicle_model_id);
*/
