/*
# Add expiring social updates

1. New Table
- `social_updates`: a public notification for a new YouTube, Facebook, or Instagram post/reel.
- `platform`: source network.
- `title`: short visitor-facing announcement.
- `post_url`: the original post or reel URL.
- `expires_at`: the time after which the update is no longer shown.
- `created_by`: optional staff publisher; null is allowed for system-seeded announcements.

2. Security
- Visitors can read only updates whose expiry is still in the future.
- Active staff and administrators can create, edit, and remove updates.
- The table uses separate RLS policies for each operation.

3. Behavior
- The public website refreshes updates regularly and hides them automatically after the one-hour cooldown.
*/

CREATE TABLE IF NOT EXISTS public.social_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL CHECK (platform IN ('youtube', 'facebook', 'instagram')),
  title text NOT NULL,
  post_url text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.social_updates ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE public.social_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "social_updates_public_select" ON public.social_updates;
CREATE POLICY "social_updates_public_select" ON public.social_updates FOR SELECT TO anon, authenticated USING (expires_at > now());
DROP POLICY IF EXISTS "social_updates_staff_insert" ON public.social_updates;
CREATE POLICY "social_updates_staff_insert" ON public.social_updates FOR INSERT TO authenticated WITH CHECK (public.is_temple_admin_or_staff() AND created_by = auth.uid());
DROP POLICY IF EXISTS "social_updates_staff_update" ON public.social_updates;
CREATE POLICY "social_updates_staff_update" ON public.social_updates FOR UPDATE TO authenticated USING (public.is_temple_admin_or_staff()) WITH CHECK (public.is_temple_admin_or_staff());
DROP POLICY IF EXISTS "social_updates_staff_delete" ON public.social_updates;
CREATE POLICY "social_updates_staff_delete" ON public.social_updates FOR DELETE TO authenticated USING (public.is_temple_admin_or_staff());

INSERT INTO public.social_stats_cache (platform, profile_url)
VALUES
  ('instagram', 'https://www.instagram.com/jiaganj_burikali_mata?dlrf=Y2ZnM2JuendiaTV2'),
  ('facebook', 'https://www.facebook.com/share/1FLi4zML5Z/')
ON CONFLICT (platform) DO UPDATE SET profile_url = EXCLUDED.profile_url;

INSERT INTO public.social_updates (platform, title, post_url, expires_at)
VALUES
  ('youtube', 'New video from the temple', 'https://youtube.com/@jiaganj_burikali_mata?si=W_qYosxd1I6n4gIV', now() + interval '1 hour'),
  ('facebook', 'New update on Facebook', 'https://www.facebook.com/share/1FLi4zML5Z/', now() + interval '1 hour'),
  ('instagram', 'New reel on Instagram', 'https://www.instagram.com/jiaganj_burikali_mata?dlrf=Y2ZnM2JuendiaTV2', now() + interval '1 hour');
