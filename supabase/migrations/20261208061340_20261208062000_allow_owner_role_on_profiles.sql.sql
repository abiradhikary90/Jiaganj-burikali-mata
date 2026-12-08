/*
# Allow the 'owner' role on profiles

1. Plain-English explanation
   The admin access check accepts the roles 'admin' and 'owner', but the
   profiles table's allowed-values list only contained 'user',
   'temple_staff' and 'admin'. Any attempt to mark someone as 'owner' failed.
   This adds 'owner' to the allowed list.

2. Modified tables
   - `profiles`: the role values check now also accepts 'owner'.

3. Security
   - No policy changes.
*/

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role = ANY (ARRAY['user'::text, 'temple_staff'::text, 'admin'::text, 'owner'::text]));
