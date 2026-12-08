/*
# Include owners in privileged staff checks

1. Authorization change
- Owners now satisfy both privileged checks used by the existing temple management tables and the new community platform tables.
- This allows owners to manage users, hours, notifications, website sections, FAQs, and social updates.

2. Security
- The checks still require an active authenticated profile.
- No browser-provided role value is trusted; each check reads the caller's role from `profiles` using `auth.uid()`.
*/

CREATE OR REPLACE FUNCTION public.is_temple_admin_or_staff()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin', 'owner', 'temple_staff') AND status = 'active'); $$;

CREATE OR REPLACE FUNCTION public.is_temple_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin', 'owner') AND status = 'active'); $$;
