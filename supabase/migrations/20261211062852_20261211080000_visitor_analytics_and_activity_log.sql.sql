/*
# Visitor analytics and admin activity log

1. Plain-English explanation
   - `site_visits`: one row per public page view, so the Admin Panel overview
     can show real total, daily, weekly and monthly visitor counts. Only the
     visit date and the page path are stored — no personal data.
   - `admin_activity`: a history of content changes made from the Admin
     Panel (what was changed, by whom, when), shown as "Recent admin
     activity" on the dashboard.

2. New tables
   - `site_visits`
     - `id` (uuid, primary key)
     - `path` (text) — the page that was viewed (e.g. '/')
     - `visited_at` (timestamptz, default now())
     - Index on `visited_at` for time-range counts.
   - `admin_activity`
     - `id` (uuid, primary key)
     - `actor_email` (text) — which administrator made the change
     - `action` (text) — e.g. 'Updated site settings'
     - `detail` (text, nullable) — optional extra context
     - `created_at` (timestamptz, default now())

3. Security
   - RLS enabled on both.
   - `site_visits`: anyone may INSERT (visits come from anonymous visitors);
     NO ONE may read through the public API except authenticated admins
     (SELECT for authenticated). Anon can never read or modify rows.
   - `admin_activity`: authenticated admins may INSERT and SELECT; anon has
     no access at all.
*/

CREATE TABLE IF NOT EXISTS site_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path text NOT NULL DEFAULT '/',
  visited_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS site_visits_visited_idx ON site_visits (visited_at);

CREATE TABLE IF NOT EXISTS admin_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_email text NOT NULL DEFAULT '',
  action text NOT NULL,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_activity_created_idx ON admin_activity (created_at);

ALTER TABLE site_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_activity ENABLE ROW LEVEL SECURITY;

GRANT INSERT ON site_visits TO anon, authenticated;
GRANT SELECT ON site_visits TO authenticated;

GRANT INSERT, SELECT ON admin_activity TO authenticated;

DROP POLICY IF EXISTS "Visitors can record visits" ON site_visits;
CREATE POLICY "Visitors can record visits"
ON site_visits FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can read visits" ON site_visits;
CREATE POLICY "Admins can read visits"
ON site_visits FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can log activity" ON admin_activity;
CREATE POLICY "Admins can log activity"
ON admin_activity FOR INSERT
TO authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can read activity" ON admin_activity;
CREATE POLICY "Admins can read activity"
ON admin_activity FOR SELECT
TO authenticated
USING (true);
