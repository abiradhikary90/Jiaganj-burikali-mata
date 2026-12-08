/*
# Bootstrap approved temple administrators

1. Authentication behavior
- Approved temple committee email addresses receive the `admin` role when their profile is created.
- All other new accounts remain `user` with `active` status.

2. Security
- The role is assigned inside the database trigger, not by browser input.
- Staff and administrators may create activity records, while only administrators may read or mark them read.
*/

CREATE OR REPLACE FUNCTION public.handle_new_temple_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE assigned_role text := 'user';
BEGIN
  IF lower(COALESCE(NEW.email, '')) IN (
    'adhikarygamingyt@gmail.com',
    'adhikaryprivetlimited@gmail.com',
    'adhikarygaming9@gmail.com',
    'burikalimata2026@gmail.com'
  ) THEN assigned_role := 'admin'; END IF;
  INSERT INTO public.profiles (id, email, full_name, avatar_url, role, last_login_at)
  VALUES (NEW.id, COALESCE(NEW.email, ''), NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'avatar_url', assigned_role, now())
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, last_login_at = now();
  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS "notifications_staff_insert" ON public.admin_notifications;
CREATE POLICY "notifications_staff_insert" ON public.admin_notifications FOR INSERT TO authenticated WITH CHECK (public.is_temple_admin_or_staff() AND actor_id = auth.uid());
