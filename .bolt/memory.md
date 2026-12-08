# Project memory

## Product intent & audience

- Official website for **Jiaganj Shri Shri Burikali Mata** (jiaganj-burikali-mata.com), a religious/spiritual site at Jiaganj.
- Public-facing devotional content plus a private, secure Admin Panel for full site management (content, media, admins, social stats).
- User priority: preserve the existing public website exactly; restore/repair rather than redesign. Custom domain migration planned for the future (currently hosted at `web-application-depl-ymhi.bolt.host`).

## Brand personality & voice

- Reverent, respectful tone appropriate for a devotional/spiritual context.
- Production-quality presentation expected; no fake placeholder data anywhere (especially stats).

## Visual design & UX direction

- Stack: **Vite + React**, **Tailwind CSS**, **Lucide React** icons (per `.bolt/prompt`); `@/` alias maps to `src/`.
- Admin dashboard (at `/admin` and `/login`) uses a tabbed layout: Overview, Users, Admins list, Content sections, FAQ, Social media, Settings.
- Homepage includes an in-page "Admin panel" overlay for editing notice, puja timings, contact info, logo, photos, videos, nearby places, and a feedback inbox.
- Social dashboard: real stats cards, daily/weekly/monthly growth, growth chart, sync history log, manual Sync button, auto-sync toggle (30 min), connection status + errors, per-platform Test buttons.
- Login page: "Forgot password?" link below the sign-in button — email entry triggers a reset email; sign-in and account-creation screens unchanged. Includes an **"Owner check"** walkthrough section (redirect to dashboard, OWNER badge, all tabs, admin creation, social dashboard access) plus a direct `/admin` link.
- Show "no data" states with explanation rather than zeros when APIs fail or are unconnected.

## Decisions, constraints & rationale

- **Backend: Supabase** — auth, `profiles`, `admins`, `social_stats_cache`, follower-history and API-settings tables; edge functions server-side only.
- **Admin emails** (`constants.ts` ADMIN_EMAILS): `adhikarygamingyt@gmail.com`, `burikalimatabusiness@gmail.com`, `burikalimata2026@gmail.com`, `adhikaryprivetlimited@gmail.com`.
- `adhikarygamingyt@gmail.com` confirmed as **owner** (highest role) — can manage everything including creating other admin accounts. Password set directly by request; per policy, passwords are not persisted in memory.
- Router grants `/admin` to roles `['admin','owner']`, falls back to ADMIN_EMAILS when profile row missing. All admins can create admins (name, email, password min 6, role ADMIN/OWNER) via `create-admin` edge function — password never client-side.
- **Forgot-password flow** implemented on login page: email input → Supabase password-reset email → user returns to login to set a new password.
- Social dashboard rebuilt: original screen was a manual-entry cache (root cause of zeros — no API was ever connected). New `social-sync` edge function calls official YouTube/Instagram/Facebook APIs, stores credentials server-only, records snapshot history.
- **Full DB backup** taken before changes: all 13 tables snapshotted into `backup_20261208` schema.
- Platforms requiring paid Meta insights (gained/lost breakdowns) display stated limitations instead of fake data.
- Custom domain: plan is CNAME from user's domain to current bolt.host URL via Bolt Hosting dashboard; no hosting changes made without approval.

## Open questions & assumptions

- User hasn't confirmed they signed in successfully or changed the password after it was shared in chat (advised to change it via Settings → Change password).
- Owner-vs-admin roles of the other 3 listed admins never explicitly specified.
- Awaiting user-supplied API credentials: YouTube API key + channel ID/handle; Instagram business account + Meta app token + IG user ID; Facebook Page ID + page access token. Dashboard shows "no data" until connected.
- Custom domain name itself not yet provided; HTTPS/admin routes expected to work unchanged.
- SEO/maintenance-mode/analytics admin features from the user's wishlist not yet confirmed as implemented.