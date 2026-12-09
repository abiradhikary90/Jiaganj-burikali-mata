/*
# Chatbot logo customization and stricter settings permissions

1. Plain-English explanation
   - Adds logo fields to the chatbot configuration so the Owner/Admin can
     upload a custom chatbot logo, choose its shape and size, or restore the
     default icon.
   - Replaces the chatbot settings update rule: previously ANY signed-in user
     could edit chatbot settings; now only administrators (Owner/Admin role
     in profiles, or one of the listed admin emails) can. Visitors could
     never write anyway, but this enforces the admin requirement on the
     backend rather than in the interface.

2. Modified tables
   - `chatbot_settings`
     - `logo` (text, nullable) — the custom logo image (stored as compressed
       image data). NULL means "use the default icon".
     - `logo_shape` (text, default 'circle') — 'circle' | 'rounded' | 'square'
     - `logo_size` (integer, default 40) — display size in pixels (24-64)

3. Security
   - The `logo`, `logo_shape`, `logo_size` columns are added to both the
     readable and updatable column grants for the same roles as the rest of
     the public settings columns (read: everyone; write: authenticated only).
   - The UPDATE policy is replaced with an admin-only check evaluated in the
     database: the signed-in user must have an active admin/owner profile
     row, or be one of the designated admin emails.
*/

ALTER TABLE chatbot_settings ADD COLUMN IF NOT EXISTS logo text;
ALTER TABLE chatbot_settings ADD COLUMN IF NOT EXISTS logo_shape text NOT NULL DEFAULT 'circle' CHECK (logo_shape = ANY (ARRAY['circle'::text, 'rounded'::text, 'square'::text]));
ALTER TABLE chatbot_settings ADD COLUMN IF NOT EXISTS logo_size integer NOT NULL DEFAULT 40 CHECK (logo_size >= 24 AND logo_size <= 64);

GRANT SELECT (id, enabled, bot_name, welcome_message, fallback_message, contact_email, contact_phone, accent_color, language, allow_images, logo, logo_shape, logo_size, updated_at) ON chatbot_settings TO anon, authenticated;
GRANT UPDATE (enabled, bot_name, welcome_message, fallback_message, contact_email, contact_phone, accent_color, language, allow_images, logo, logo_shape, logo_size, updated_at) ON chatbot_settings TO authenticated;

DROP POLICY IF EXISTS "Admins can update chatbot settings" ON chatbot_settings;
CREATE POLICY "Admins can update chatbot settings"
ON chatbot_settings FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
      AND profiles.status = 'active'
      AND profiles.role IN ('admin', 'owner')
  )
  OR auth.email() IN (
    'adhikarygamingyt@gmail.com',
    'burikalimatabusiness@gmail.com',
    'burikalimata2026@gmail.com',
    'adhikaryprivetlimited@gmail.com'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
      AND profiles.status = 'active'
      AND profiles.role IN ('admin', 'owner')
  )
  OR auth.email() IN (
    'adhikarygamingyt@gmail.com',
    'burikalimatabusiness@gmail.com',
    'burikalimata2026@gmail.com',
    'adhikaryprivetlimited@gmail.com'
  )
);
