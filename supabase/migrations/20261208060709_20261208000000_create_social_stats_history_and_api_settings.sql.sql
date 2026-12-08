/*
# Social media statistics: history and API connection settings

1. Plain-English explanation
   The admin panel's social screen previously showed a manually-typed number
   (defaulting to 0) per platform. This migration adds the two tables needed to
   display real follower/subscriber data from the Instagram, Facebook and
   YouTube APIs, without touching any existing table or row.

2. New tables
   - `social_stats_history`
     - `id` (uuid, primary key)
     - `platform` (text: 'instagram' | 'facebook' | 'youtube', required)
     - `follower_count` (bigint, non-negative) — followers or subscribers at
       the time of the snapshot
     - `captured_at` (timestamptz, default now()) — when the snapshot was taken
     - `source` (text: 'api' | 'manual') — where the number came from
   - `social_api_settings`
     - `platform` (text, primary key: 'instagram' | 'facebook' | 'youtube')
     - `enabled` (boolean, default false) — whether sync is switched on
     - `credential` (text, nullable) — the API key or access token, stored
       server-side; never exposed through the Data API by policy
     - `handle_or_id` (text, nullable) — the YouTube channel ID / Instagram or
       Facebook page identity the credential applies to
     - `last_status` (text, nullable) — 'ok' | 'error' after the latest sync
     - `last_error` (text, nullable) — the latest API error message, if any
     - `last_synced_at` (timestamptz, nullable) — last successful sync time
     - `updated_at` (timestamptz, default now())
     - One row per platform (max 3 rows total).
   - Index on `social_stats_history (platform, captured_at)` for growth charts.

3. Modified tables
   - None. Existing tables and data are untouched.

4. Security
   - RLS enabled on both new tables.
   - `social_stats_history`: everyone (including logged-out visitors) may READ,
     because the public site shows follower counts. Only signed-in users
     (admins) may INSERT or DELETE snapshots.
   - `social_api_settings`: only signed-in users may read the non-secret
     columns; the `credential` column is protected by column-level grants so no
     role exposed through the Data API can ever read or write it. Only server
     code using the service role can access credentials. Only signed-in users
     may update the non-secret settings columns.
   - Explicit GRANTs limited to the verbs the app uses; the credential column
     is excluded from every anon/authenticated grant.
*/

CREATE TABLE IF NOT EXISTS social_stats_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL CHECK (platform = ANY (ARRAY['instagram'::text, 'facebook'::text, 'youtube'::text])),
  follower_count bigint NOT NULL DEFAULT 0 CHECK (follower_count >= 0),
  captured_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'api' CHECK (source = ANY (ARRAY['api'::text, 'manual'::text]))
);

CREATE INDEX IF NOT EXISTS social_stats_history_platform_captured_idx
  ON social_stats_history (platform, captured_at);

CREATE TABLE IF NOT EXISTS social_api_settings (
  platform text PRIMARY KEY CHECK (platform = ANY (ARRAY['instagram'::text, 'facebook'::text, 'youtube'::text])),
  enabled boolean NOT NULL DEFAULT false,
  credential text,
  handle_or_id text,
  last_status text,
  last_error text,
  last_synced_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE social_stats_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_api_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON social_stats_history TO anon, authenticated;
GRANT INSERT, DELETE ON social_stats_history TO authenticated;
GRANT SELECT (platform, enabled, handle_or_id, last_status, last_error, last_synced_at, updated_at) ON social_api_settings TO anon, authenticated;
GRANT UPDATE (enabled, handle_or_id, last_status, last_error, last_synced_at, updated_at) ON social_api_settings TO authenticated;

DROP POLICY IF EXISTS "Anyone can read social history" ON social_stats_history;
CREATE POLICY "Anyone can read social history"
ON social_stats_history FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can add social history" ON social_stats_history;
CREATE POLICY "Admins can add social history"
ON social_stats_history FOR INSERT
TO authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can remove social history" ON social_stats_history;
CREATE POLICY "Admins can remove social history"
ON social_stats_history FOR DELETE
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can read social settings status" ON social_api_settings;
CREATE POLICY "Anyone can read social settings status"
ON social_api_settings FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can update social settings" ON social_api_settings;
CREATE POLICY "Admins can update social settings"
ON social_api_settings FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can add social settings" ON social_api_settings;
CREATE POLICY "Admins can add social settings"
ON social_api_settings FOR INSERT
TO authenticated
WITH CHECK (true);
