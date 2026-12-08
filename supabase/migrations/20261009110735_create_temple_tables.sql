/*
# Create tables for Buri Kali Mata temple website

## Overview
Creates four tables to support the temple website's content management,
photo gallery, visitor feedback, and logo management.

## New Tables

### site_config
- Single-row table holding the website's dynamic configuration as JSONB.
- Includes notice text, puja details, contact info, social links, about text,
  nearby places, video links, priest names, and amavasya puja info.
- `id` (int, primary key, always 1) — enforced by a check constraint.

### site_logo
- Single-row table holding the temple logo as a base64 data URL.
- `id` (int, primary key, always 1).

### gallery
- Stores gallery photos as base64 data URLs with optional captions.
- `id` (uuid, primary key)
- `title` (text, optional caption)
- `data` (text, base64 data URL of the image)
- `created_at` (bigint, millisecond timestamp for ordering)

### feedback
- Stores visitor feedback messages submitted through the website.
- `id` (uuid, primary key)
- `name` (text, visitor name)
- `contact` (text, optional phone or email)
- `rating` (int, 0-5 star rating)
- `message` (text, feedback content)
- `created_at` (bigint, millisecond timestamp)

## Security (RLS)

### site_config
- SELECT: public (anon, authenticated) — all visitors see the config.
- UPDATE/INSERT: authenticated only — only logged-in admins can change.

### site_logo
- SELECT: public (anon, authenticated).
- INSERT/UPDATE/DELETE: authenticated only.

### gallery
- SELECT: public (anon, authenticated).
- INSERT/UPDATE/DELETE: authenticated only.

### feedback
- SELECT: authenticated only — only admins can read visitor feedback.
- INSERT: public (anon, authenticated) — anyone can submit feedback.
- DELETE: authenticated only — only admins can remove feedback.

## Notes
1. The admin email allowlist is enforced in the frontend. Any authenticated
   user can write to config/logo/gallery tables; the frontend hides the admin
   panel unless the user's email is in the allowlist.
2. Feedback messages are protected from public viewing — only authenticated
   users (admins) can read them.
3. All tables use id=1 pattern for singleton rows (config, logo) to simplify
   upsert logic.
*/

CREATE TABLE IF NOT EXISTS site_config (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  config jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS site_logo (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data text
);

CREATE TABLE IF NOT EXISTS gallery (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text DEFAULT '',
  data text NOT NULL,
  created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
);

CREATE TABLE IF NOT EXISTS feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text DEFAULT '',
  contact text DEFAULT '',
  rating int DEFAULT 0,
  message text NOT NULL,
  created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
);

ALTER TABLE site_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_logo ENABLE ROW LEVEL SECURITY;
ALTER TABLE gallery ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;

-- site_config policies
DROP POLICY IF EXISTS "public_select_config" ON site_config;
CREATE POLICY "public_select_config" ON site_config FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "auth_write_config" ON site_config;
CREATE POLICY "auth_write_config" ON site_config FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "auth_update_config" ON site_config;
CREATE POLICY "auth_update_config" ON site_config FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

-- site_logo policies
DROP POLICY IF EXISTS "public_select_logo" ON site_logo;
CREATE POLICY "public_select_logo" ON site_logo FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "auth_insert_logo" ON site_logo;
CREATE POLICY "auth_insert_logo" ON site_logo FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "auth_update_logo" ON site_logo;
CREATE POLICY "auth_update_logo" ON site_logo FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_delete_logo" ON site_logo;
CREATE POLICY "auth_delete_logo" ON site_logo FOR DELETE
  TO authenticated USING (true);

-- gallery policies
DROP POLICY IF EXISTS "public_select_gallery" ON gallery;
CREATE POLICY "public_select_gallery" ON gallery FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "auth_insert_gallery" ON gallery;
CREATE POLICY "auth_insert_gallery" ON gallery FOR INSERT
  TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "auth_update_gallery" ON gallery;
CREATE POLICY "auth_update_gallery" ON gallery FOR UPDATE
  TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "auth_delete_gallery" ON gallery;
CREATE POLICY "auth_delete_gallery" ON gallery FOR DELETE
  TO authenticated USING (true);

-- feedback policies
DROP POLICY IF EXISTS "auth_select_feedback" ON feedback;
CREATE POLICY "auth_select_feedback" ON feedback FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "public_insert_feedback" ON feedback;
CREATE POLICY "public_insert_feedback" ON feedback FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "auth_delete_feedback" ON feedback;
CREATE POLICY "auth_delete_feedback" ON feedback FOR DELETE
  TO authenticated USING (true);

-- Index for gallery ordering
CREATE INDEX IF NOT EXISTS idx_gallery_created_at ON gallery (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON feedback (created_at DESC);
