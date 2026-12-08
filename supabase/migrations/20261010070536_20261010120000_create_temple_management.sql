/*
# Create temple management tables and access rules

1. New Tables
- `profiles`: one row per signed-in user with email, name, avatar, role, status, and login timestamps.
- `temple_hours`: one regular weekly opening schedule for each weekday.
- `temple_special_hours`: date-specific holiday and event overrides.
- `admin_notifications`: protected activity log for staff and administrators.

2. Security
- Row level security is enabled on every new table.
- Profiles are readable by their owner; administrators can read and update all profiles.
- Roles and status are protected from direct client edits and are changed only through a checked database function.
- Regular and special hours are publicly readable, but only administrators and temple staff can change them.
- Notifications are visible only to administrators and can only be marked read by administrators.

3. Important Notes
- New sign-ups receive a safe `user` role and `active` status through a trigger.
- The first administrator must be promoted by an operator through the database because no browser user can self-promote.
- The helper functions use a fixed search path and derive the acting user from `auth.uid()`.
*/

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  full_name text,
  avatar_url text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'temple_staff', 'admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.temple_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week integer NOT NULL UNIQUE CHECK (day_of_week BETWEEN 0 AND 6),
  open_time time,
  close_time time,
  is_closed boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.temple_special_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL UNIQUE,
  label text NOT NULL,
  open_time time,
  close_time time,
  is_closed boolean NOT NULL DEFAULT false,
  special_notice text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,
  message text NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  target_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_temple_admin_or_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'temple_staff') AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_temple_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.handle_new_temple_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, last_login_at)
  VALUES (NEW.id, COALESCE(NEW.email, ''), NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'avatar_url', now())
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, last_login_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_temple_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_temple_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_temple_profile();

CREATE OR REPLACE FUNCTION public.update_temple_user(p_user_id uuid, p_role text, p_status text)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE updated_profile public.profiles;
BEGIN
  IF NOT public.is_temple_admin() THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_role NOT IN ('user', 'temple_staff', 'admin') OR p_status NOT IN ('active', 'inactive') THEN RAISE EXCEPTION 'Invalid profile values'; END IF;
  UPDATE public.profiles SET role = p_role, status = p_status WHERE id = p_user_id RETURNING * INTO updated_profile;
  IF updated_profile.id IS NULL THEN RAISE EXCEPTION 'Profile not found'; END IF;
  RETURN updated_profile;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_temple_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_temple_admin() THEN RAISE EXCEPTION 'Not authorized'; END IF;
  UPDATE public.profiles SET status = 'inactive' WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.is_temple_admin_or_staff() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_temple_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_temple_user(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_temple_user(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_temple_admin_or_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_temple_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_temple_user(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_temple_user(uuid) TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.temple_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.temple_special_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name, avatar_url) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "profiles_owner_select" ON public.profiles;
CREATE POLICY "profiles_owner_select" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id OR public.is_temple_admin());
DROP POLICY IF EXISTS "profiles_owner_update" ON public.profiles;
CREATE POLICY "profiles_owner_update" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id OR public.is_temple_admin()) WITH CHECK (auth.uid() = id OR public.is_temple_admin());
DROP POLICY IF EXISTS "profiles_admin_insert" ON public.profiles;
CREATE POLICY "profiles_admin_insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (public.is_temple_admin());
DROP POLICY IF EXISTS "profiles_admin_delete" ON public.profiles;
CREATE POLICY "profiles_admin_delete" ON public.profiles FOR DELETE TO authenticated USING (public.is_temple_admin());

DROP POLICY IF EXISTS "hours_public_select" ON public.temple_hours;
CREATE POLICY "hours_public_select" ON public.temple_hours FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "hours_staff_insert" ON public.temple_hours;
CREATE POLICY "hours_staff_insert" ON public.temple_hours FOR INSERT TO authenticated WITH CHECK (public.is_temple_admin_or_staff());
DROP POLICY IF EXISTS "hours_staff_update" ON public.temple_hours;
CREATE POLICY "hours_staff_update" ON public.temple_hours FOR UPDATE TO authenticated USING (public.is_temple_admin_or_staff()) WITH CHECK (public.is_temple_admin_or_staff());
DROP POLICY IF EXISTS "hours_staff_delete" ON public.temple_hours;
CREATE POLICY "hours_staff_delete" ON public.temple_hours FOR DELETE TO authenticated USING (public.is_temple_admin_or_staff());

DROP POLICY IF EXISTS "special_public_select" ON public.temple_special_hours;
CREATE POLICY "special_public_select" ON public.temple_special_hours FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "special_staff_insert" ON public.temple_special_hours;
CREATE POLICY "special_staff_insert" ON public.temple_special_hours FOR INSERT TO authenticated WITH CHECK (public.is_temple_admin_or_staff() AND created_by = auth.uid());
DROP POLICY IF EXISTS "special_staff_update" ON public.temple_special_hours;
CREATE POLICY "special_staff_update" ON public.temple_special_hours FOR UPDATE TO authenticated USING (public.is_temple_admin_or_staff()) WITH CHECK (public.is_temple_admin_or_staff());
DROP POLICY IF EXISTS "special_staff_delete" ON public.temple_special_hours;
CREATE POLICY "special_staff_delete" ON public.temple_special_hours FOR DELETE TO authenticated USING (public.is_temple_admin_or_staff());

DROP POLICY IF EXISTS "notifications_admin_select" ON public.admin_notifications;
CREATE POLICY "notifications_admin_select" ON public.admin_notifications FOR SELECT TO authenticated USING (public.is_temple_admin());
DROP POLICY IF EXISTS "notifications_admin_insert" ON public.admin_notifications;
CREATE POLICY "notifications_admin_insert" ON public.admin_notifications FOR INSERT TO authenticated WITH CHECK (public.is_temple_admin());
DROP POLICY IF EXISTS "notifications_admin_update" ON public.admin_notifications;
CREATE POLICY "notifications_admin_update" ON public.admin_notifications FOR UPDATE TO authenticated USING (public.is_temple_admin()) WITH CHECK (public.is_temple_admin());
DROP POLICY IF EXISTS "notifications_admin_delete" ON public.admin_notifications;
CREATE POLICY "notifications_admin_delete" ON public.admin_notifications FOR DELETE TO authenticated USING (public.is_temple_admin());

INSERT INTO public.temple_hours (day_of_week, open_time, close_time)
VALUES (0, '05:00', '21:00'), (1, '05:00', '21:00'), (2, '05:00', '21:00'), (3, '05:00', '21:00'), (4, '05:00', '21:00'), (5, '05:00', '21:00'), (6, '05:00', '21:00')
ON CONFLICT (day_of_week) DO NOTHING;

ALTER TABLE public.temple_hours REPLICA IDENTITY FULL;
ALTER TABLE public.temple_special_hours REPLICA IDENTITY FULL;
