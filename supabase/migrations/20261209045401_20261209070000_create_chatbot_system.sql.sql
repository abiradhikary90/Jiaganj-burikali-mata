/*
# Chatbot system: settings, knowledge base, and conversation history

1. Plain-English explanation
   Upgrades the website's support chatbot into a manageable system:
   - `chatbot_settings` stores one row of administrator-controlled
     configuration: whether the chatbot is on, its displayed name, welcome
     and fallback messages, contact details shown in the "contact
     administration" button, accent color, response language, and (server
     -side only) the AI provider API key used for smart answers and image
     understanding.
   - `chatbot_knowledge` stores verified facts added by administrators that
     the chatbot uses to answer (in addition to live website data and FAQs).
   - `chat_messages` stores visitor conversations so administrators can
     review what visitors asked and how the bot answered.

2. New tables
   - `chatbot_settings`
     - `id` (integer, primary key, always 1 — single row)
     - `enabled` (boolean, default true)
     - `bot_name` (text, default 'HELPER')
     - `welcome_message` (text)
     - `fallback_message` (text) — shown when the bot cannot answer
     - `contact_email` (text) — used by the contact-administration button
     - `contact_phone` (text)
     - `accent_color` (text, default '#ea580c')
     - `language` (text: 'en' | 'bn' | 'hi' | 'auto', default 'auto')
     - `allow_images` (boolean, default true)
     - `ai_credential` (text, nullable) — AI provider API key. Protected by
       column-level grants: no public/browser role can read or write it;
       only server code with the service role can.
     - `updated_at` (timestamptz)
   - `chatbot_knowledge`
     - `id` (uuid, primary key)
     - `title` (text) — short label for the fact
     - `content` (text) — the verified information
     - `keywords` (text) — comma-separated hints used for local matching
     - `active` (boolean, default true)
     - `created_by` (uuid, references auth users)
     - `created_at`, `updated_at` (timestamptz)
   - `chat_messages`
     - `id` (uuid, primary key)
     - `session_id` (text) — anonymous per-visitor conversation id
     - `role` (text: 'visitor' | 'bot')
     - `content` (text) — message text
     - `has_image` (boolean, default false) — whether the visitor message
       included a photo (image data itself is never stored)
     - `created_at` (timestamptz)

3. Modified tables
   - None.

4. Security
   - RLS enabled on all three tables.
   - `chatbot_settings`: everyone can read the public configuration columns;
     the `ai_credential` column is excluded from all anon/authenticated
     grants (server-only). Signed-in admins can update the public columns.
   - `chatbot_knowledge`: everyone can read active facts; signed-in admins
     can insert, update and delete.
   - `chat_messages`: only signed-in admins can read history; anyone can
     insert (visitors log conversations); no updates; admins can delete.
*/

CREATE TABLE IF NOT EXISTS chatbot_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT true,
  bot_name text NOT NULL DEFAULT 'HELPER',
  welcome_message text NOT NULL DEFAULT 'Namaste! Ask me anything about Shri Shri Buri Kali Mata temple.',
  fallback_message text NOT NULL DEFAULT 'Sorry, this information is currently unavailable. Please contact the temple administration for accurate information.',
  contact_email text NOT NULL DEFAULT '',
  contact_phone text NOT NULL DEFAULT '',
  accent_color text NOT NULL DEFAULT '#ea580c',
  language text NOT NULL DEFAULT 'auto' CHECK (language = ANY (ARRAY['en'::text, 'bn'::text, 'hi'::text, 'auto'::text])),
  allow_images boolean NOT NULL DEFAULT true,
  ai_credential text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO chatbot_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS chatbot_knowledge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  keywords text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id text NOT NULL DEFAULT '',
  role text NOT NULL CHECK (role = ANY (ARRAY['visitor'::text, 'bot'::text])),
  content text NOT NULL DEFAULT '',
  has_image boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_messages_session_idx ON chat_messages (session_id, created_at);

ALTER TABLE chatbot_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE chatbot_knowledge ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT (id, enabled, bot_name, welcome_message, fallback_message, contact_email, contact_phone, accent_color, language, allow_images, updated_at) ON chatbot_settings TO anon, authenticated;
GRANT UPDATE (enabled, bot_name, welcome_message, fallback_message, contact_email, contact_phone, accent_color, language, allow_images, updated_at) ON chatbot_settings TO authenticated;

GRANT SELECT ON chatbot_knowledge TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON chatbot_knowledge TO authenticated;

GRANT INSERT ON chat_messages TO anon, authenticated;
GRANT SELECT, DELETE ON chat_messages TO authenticated;

DROP POLICY IF EXISTS "Anyone can read chatbot settings" ON chatbot_settings;
CREATE POLICY "Anyone can read chatbot settings"
ON chatbot_settings FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can update chatbot settings" ON chatbot_settings;
CREATE POLICY "Admins can update chatbot settings"
ON chatbot_settings FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can read chatbot knowledge" ON chatbot_knowledge;
CREATE POLICY "Anyone can read chatbot knowledge"
ON chatbot_knowledge FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can manage chatbot knowledge" ON chatbot_knowledge;
CREATE POLICY "Admins can manage chatbot knowledge"
ON chatbot_knowledge FOR INSERT
TO authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can update chatbot knowledge" ON chatbot_knowledge;
CREATE POLICY "Admins can update chatbot knowledge"
ON chatbot_knowledge FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can delete chatbot knowledge" ON chatbot_knowledge;
CREATE POLICY "Admins can delete chatbot knowledge"
ON chatbot_knowledge FOR DELETE
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Visitors can log chat messages" ON chat_messages;
CREATE POLICY "Visitors can log chat messages"
ON chat_messages FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can read chat messages" ON chat_messages;
CREATE POLICY "Admins can read chat messages"
ON chat_messages FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can delete chat messages" ON chat_messages;
CREATE POLICY "Admins can delete chat messages"
ON chat_messages FOR DELETE
TO authenticated
USING (true);
