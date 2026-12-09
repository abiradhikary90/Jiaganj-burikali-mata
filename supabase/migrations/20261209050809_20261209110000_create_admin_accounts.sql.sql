/*
# Owner-managed admin accounts (Google sign-in authorization)

1. Plain-English explanation
   Creates the authoritative list of Google accounts allowed to open the
   Admin Panel. The Owner adds or removes Gmail addresses here; the login
   backend checks this table when someone signs in with Google. Accounts not
   on the list are denied, even if they complete Google sign-in.

2. New tables
   - `admin_accounts`
     - `email` (text, primary key) — the authorized Gmail address
     - `role` (text: 'owner' | 'admin')
     - `created_by` (uuid, nullable) — the Owner who added it
     - `created_at` (timestamptz)

3. Security
   - RLS enabled. No anon/authenticated grants: the table is read and
     written ONLY by server code (edge functions) using the service role,
     so visitors and normal signed-in users cannot read who the admins are
     or change the list. The Admin Panel reaches it through the admin-auth
     edge function, which verifies the caller is the Owner.

4. Seed
   - The current website Owner's Google account is inserted so the Owner
     can never be locked out.
*/

CREATE TABLE IF NOT EXISTS admin_accounts (
  email text PRIMARY KEY,
  role text NOT NULL CHECK (role = ANY (ARRAY['admin'::text, 'owner'::text])),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE admin_accounts ENABLE ROW LEVEL SECURITY;

INSERT INTO admin_accounts (email, role) VALUES ('adhikarygamingyt@gmail.com', 'owner')
ON CONFLICT (email) DO NOTHING;
