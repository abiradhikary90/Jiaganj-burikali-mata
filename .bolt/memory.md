# Project memory

## Product intent & audience

- Official website for **Jiaganj Shri Shri Burikali Mata** (jiaganj-burikali-mata.com), a religious/spiritual site at Jiaganj.
- Public-facing devotional content (including an assistant chatbot) plus a private Admin Panel for full A-to-Z site management. Public site requires no login; admin access is Google-auth only.
- Priority: preserve the existing public website and all prior customization features — repair/restore, never redesign. Custom domain migration planned (currently hosted at `web-application-depl-ymhi.bolt.host`).

## Brand personality & voice

- Reverent, respectful tone appropriate for a devotional/spiritual context.
- Production-quality presentation expected; no fake placeholder data anywhere (especially stats or demo-only controls).

## Visual design & UX direction

- Stack: **Vite + React**, **Tailwind CSS**, **Lucide React** icons (per `.bolt/prompt`); `@/` alias maps to `src/`.
- Admin dashboard (`/admin`, `/login`) uses a tabbed layout: Overview, Users, Manage Admins, Admins list, Content sections, FAQ, Social media, Chatbot, Settings.
- Login page leads with a **"Continue with Google"** button; email/password sign-in and forgot-password remain as secondary options.
- Homepage includes an in-page "Admin panel" overlay for editing notice, puja timings, contact info, logo, photos, videos, nearby places, and a feedback inbox.
- Social dashboard: real stats cards, growth periods + chart, sync history log, manual Sync button, auto-sync toggle (30 min), connection status, per-platform Test buttons.
- Visitor chatbot is text-only: no image upload/camera/attachment UI of any kind.
- Chatbot logo customization lives in Admin Panel → Chatbot → Settings: device upload, live preview, replace, one-click restore to default, shape (circle/rounded/square) and size (24–64px) controls; single "Save all settings" publish.
- Show "no data" states with explanation rather than zeros when APIs fail or are unconnected.

## Decisions, constraints & rationale

- **Backend: Supabase** — auth, `profiles`, `admins`, `social_stats_cache`, follower-history, API-settings, and chatbot-settings (incl. logo) tables; edge functions server-side only.
- **Admin Panel visibility**: was never missing — route `/admin`, login page, dashboard code, and DB connection all intact; earlier root cause was a missing admin profile row, fixed previously.
- **Google-only admin auth implemented**: after Google sign-in, a **backend** edge function verifies the session and checks the verified email against an owner-managed authorization list; frontend role checks alone are never trusted. Unauthorized accounts are auto-signed-out and shown exactly: *"Access Denied. Your Google account is not authorized to access the Admin Panel. Please contact the website Owner."*
- **Manage Admins** tab is owner-only on the backend: add Gmail as Admin/Owner, view/change roles, remove access (effective immediately). Server-side safety rails: last Owner cannot be removed/demoted; owner cannot remove their own Owner account. Admins cannot self-promote to Owner.
- `adhikarygamingyt@gmail.com` is seeded as the **first Owner** (highest role) to avoid lockout. Passwords never persisted client-side; admin APIs verify caller session server-side.
- Router grants `/admin` by backend authorization list, with fallback to profile role / `ADMIN_EMAILS` in `constants.ts` (`adhikarygamingyt@gmail.com`, `burikalimatabusiness@gmail.com`, `burikalimata2026@gmail.com`, `adhikaryprivetlimited@gmail.com`) when profile row missing. Admin creation via `create-admin` edge function.
- Chatbot logo: stored persistently in DB/secure storage; uploads auto-resized/compressed for mobile; live DB updates push the new logo to the visitor chatbot without a full refresh.
- Security for logo/settings enforced at the database level (RLS-style server-side permission checks), not just hidden UI.
- Forgot-password flow on login page: email input → Supabase reset email → return to login to set new password.
- Social dashboard rebuilt: original was manual-entry cache (root cause of zeros — no API connected). `social-sync` edge function calls official YouTube/Instagram/Facebook APIs, credentials server-only, snapshot history recorded.
- **Full DB backup** exists: all 13 tables snapshotted into `backup_20261208` schema.
- Platforms requiring paid Meta insights display stated limitations instead of fake data.
- Custom domain: plan is CNAME from user's domain to current bolt.host URL via Bolt Hosting dashboard; no hosting changes without approval.

## Open questions & assumptions

- **Google provider must be enabled in the user's Supabase auth settings** — if the Google button errors, assistant will walk through setup; not yet confirmed by user.
- Google Login (owner, admin, and unauthorized-account paths) not yet tested by user; end-to-end customization save/publish flow not yet re-verified by user.
- Roles of the other 3 listed admin emails beyond the owner never explicitly specified.
- Awaiting user-supplied API credentials: YouTube API key + channel ID/handle; Instagram business account + Meta app token + IG user ID; Facebook Page ID + page access token. Dashboard shows "no data" until connected.
- Custom domain name itself not yet provided; HTTPS/admin routes expected to work unchanged.
- SEO/maintenance-mode/analytics admin features from the user's wishlist not yet confirmed as implemented.
- Chatbot logo not yet confirmed as tested end-to-end by the user (upload → live update on visitor chatbot).