/*
# Create community platform management tables

1. New Tables
- `login_history`: per-session timestamp, device, browser, OS, location, and IP metadata.
- `admins`: explicit role assignments linked to profiles for owner-managed access records.
- `website_sections`: editable public sections with ordering and draft/published visibility.
- `faq_entries`: configurable public HELPER questions and answers.
- `social_stats_cache`: cached social follower counts and refresh timestamps.

2. Security
- RLS is enabled on every new table.
- Public visitors can read published website sections, active FAQs, and social count cache.
- Signed-in users can insert only their own login history and read their own history.
- Admins can manage content, FAQs, and social cache; only owners can manage admins and all login history.
- Privileged role changes use the existing database role checks and never trust a browser-supplied actor.

3. Bootstrap
- `adhikarygamingyt@gmail.com` and `burikalimata2026@gmail.com` are assigned the owner role when their auth profile is created.
*/

CREATE TABLE IF NOT EXISTS public.login_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  logged_in_at timestamptz NOT NULL DEFAULT now(),
  device_type text NOT NULL DEFAULT 'desktop' CHECK (device_type IN ('mobile', 'tablet', 'desktop')),
  browser text NOT NULL DEFAULT 'Unknown',
  os text NOT NULL DEFAULT 'Unknown',
  location text NOT NULL DEFAULT 'Unknown',
  ip text NOT NULL DEFAULT 'Unknown'
);

CREATE TABLE IF NOT EXISTS public.admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'owner')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.website_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  content text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.faq_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question text NOT NULL,
  answer text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.social_stats_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL UNIQUE CHECK (platform IN ('instagram', 'facebook')),
  follower_count bigint NOT NULL DEFAULT 0 CHECK (follower_count >= 0),
  profile_url text NOT NULL DEFAULT '',
  feed_url text,
  last_updated timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_temple_owner()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'owner' AND status = 'active'); $$;

CREATE OR REPLACE FUNCTION public.handle_new_temple_profile()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE assigned_role text := 'user';
BEGIN
  IF lower(COALESCE(NEW.email, '')) IN ('adhikarygamingyt@gmail.com', 'burikalimata2026@gmail.com') THEN assigned_role := 'owner';
  ELSIF lower(COALESCE(NEW.email, '')) IN ('adhikaryprivetlimited@gmail.com', 'adhikarygaming9@gmail.com') THEN assigned_role := 'admin'; END IF;
  INSERT INTO public.profiles (id, email, full_name, avatar_url, role, last_login_at)
  VALUES (NEW.id, COALESCE(NEW.email, ''), NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'avatar_url', assigned_role, now())
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, last_login_at = now();
  IF assigned_role IN ('owner', 'admin') THEN
    INSERT INTO public.admins (profile_id, role, created_by) VALUES (NEW.id, assigned_role, NEW.id) ON CONFLICT (profile_id) DO UPDATE SET role = EXCLUDED.role;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.is_temple_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_temple_owner() TO authenticated;

ALTER TABLE public.login_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faq_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_stats_cache ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "login_history_own_select" ON public.login_history;
CREATE POLICY "login_history_own_select" ON public.login_history FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_temple_owner() OR public.is_temple_admin());
DROP POLICY IF EXISTS "login_history_own_insert" ON public.login_history;
CREATE POLICY "login_history_own_insert" ON public.login_history FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "login_history_owner_update" ON public.login_history;
CREATE POLICY "login_history_owner_update" ON public.login_history FOR UPDATE TO authenticated USING (public.is_temple_owner()) WITH CHECK (public.is_temple_owner());
DROP POLICY IF EXISTS "login_history_owner_delete" ON public.login_history;
CREATE POLICY "login_history_owner_delete" ON public.login_history FOR DELETE TO authenticated USING (public.is_temple_owner());

DROP POLICY IF EXISTS "admins_owner_select" ON public.admins;
CREATE POLICY "admins_owner_select" ON public.admins FOR SELECT TO authenticated USING (public.is_temple_owner() OR profile_id = auth.uid());
DROP POLICY IF EXISTS "admins_owner_insert" ON public.admins;
CREATE POLICY "admins_owner_insert" ON public.admins FOR INSERT TO authenticated WITH CHECK (public.is_temple_owner());
DROP POLICY IF EXISTS "admins_owner_update" ON public.admins;
CREATE POLICY "admins_owner_update" ON public.admins FOR UPDATE TO authenticated USING (public.is_temple_owner()) WITH CHECK (public.is_temple_owner());
DROP POLICY IF EXISTS "admins_owner_delete" ON public.admins;
CREATE POLICY "admins_owner_delete" ON public.admins FOR DELETE TO authenticated USING (public.is_temple_owner());

DROP POLICY IF EXISTS "sections_public_select" ON public.website_sections;
CREATE POLICY "sections_public_select" ON public.website_sections FOR SELECT TO anon, authenticated USING (is_published OR public.is_temple_admin_or_staff());
DROP POLICY IF EXISTS "sections_staff_insert" ON public.website_sections;
CREATE POLICY "sections_staff_insert" ON public.website_sections FOR INSERT TO authenticated WITH CHECK (public.is_temple_admin_or_staff() AND created_by = auth.uid());
DROP POLICY IF EXISTS "sections_staff_update" ON public.website_sections;
CREATE POLICY "sections_staff_update" ON public.website_sections FOR UPDATE TO authenticated USING (public.is_temple_admin_or_staff()) WITH CHECK (public.is_temple_admin_or_staff());
DROP POLICY IF EXISTS "sections_staff_delete" ON public.website_sections;
CREATE POLICY "sections_staff_delete" ON public.website_sections FOR DELETE TO authenticated USING (public.is_temple_admin_or_staff());

DROP POLICY IF EXISTS "faq_public_select" ON public.faq_entries;
CREATE POLICY "faq_public_select" ON public.faq_entries FOR SELECT TO anon, authenticated USING (active OR public.is_temple_admin_or_staff());
DROP POLICY IF EXISTS "faq_staff_insert" ON public.faq_entries;
CREATE POLICY "faq_staff_insert" ON public.faq_entries FOR INSERT TO authenticated WITH CHECK (public.is_temple_admin_or_staff() AND created_by = auth.uid());
DROP POLICY IF EXISTS "faq_staff_update" ON public.faq_entries;
CREATE POLICY "faq_staff_update" ON public.faq_entries FOR UPDATE TO authenticated USING (public.is_temple_admin_or_staff()) WITH CHECK (public.is_temple_admin_or_staff());
DROP POLICY IF EXISTS "faq_staff_delete" ON public.faq_entries;
CREATE POLICY "faq_staff_delete" ON public.faq_entries FOR DELETE TO authenticated USING (public.is_temple_admin_or_staff());

DROP POLICY IF EXISTS "social_public_select" ON public.social_stats_cache;
CREATE POLICY "social_public_select" ON public.social_stats_cache FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "social_staff_insert" ON public.social_stats_cache;
CREATE POLICY "social_staff_insert" ON public.social_stats_cache FOR INSERT TO authenticated WITH CHECK (public.is_temple_admin_or_staff());
DROP POLICY IF EXISTS "social_staff_update" ON public.social_stats_cache;
CREATE POLICY "social_staff_update" ON public.social_stats_cache FOR UPDATE TO authenticated USING (public.is_temple_admin_or_staff()) WITH CHECK (public.is_temple_admin_or_staff());
DROP POLICY IF EXISTS "social_staff_delete" ON public.social_stats_cache;
CREATE POLICY "social_staff_delete" ON public.social_stats_cache FOR DELETE TO authenticated USING (public.is_temple_admin_or_staff());

INSERT INTO public.social_stats_cache (platform, profile_url) VALUES ('instagram', 'https://instagram.com/'), ('facebook', 'https://facebook.com/') ON CONFLICT (platform) DO NOTHING;
