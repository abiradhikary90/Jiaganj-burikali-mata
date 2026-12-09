# Project memory

## Product intent & audience

- Official website for **Jiaganj Shri Shri Burikali Mata** (jiaganj-burikali-mata.com), a religious/spiritual site at Jiaganj.
- Public-facing devotional content (including an assistant chatbot) plus a private, secure Admin Panel for full site management (content, media, admins, chatbot, social stats).
- Priority: preserve the existing public website; restore/repair rather than redesign. Custom domain migration planned (currently hosted at `web-application-depl-ymhi.bolt.host`).

## Brand personality & voice

- Reverent, respectful tone appropriate for a devotional/spiritual context.
- Production-quality presentation expected; no fake placeholder data anywhere (especially stats).

## Visual design & UX direction

- Stack: **Vite + React**, **Tailwind CSS**, **Lucide React** icons (per `.bolt/prompt`); `@/` alias maps to `src/`.
- Admin dashboard (`/admin`, `/login`) uses a tabbed layout: Overview, Users, Admins list, Content sections, FAQ, Social media, Chatbot, Settings.
- Homepage includes an in-page "Admin panel" overlay for editing notice, puja timings, contact info, logo, photos, videos, nearby places, and a feedback inbox.
- Social dashboard: real stats cards, growth periods + chart, sync history log, manual Sync button, auto-sync toggle (30 min), connection status, per-platform Test buttons.
- Visitor chatbot is text-only: no image upload/camera/attachment UI of any kind.
- Chatbot logo customization lives in Admin Panel → Chatbot → Settings: device upload, live preview, replace, one-click restore to default icon, shape (circle/rounded/square) and size (24–64px) controls; single "Save all settings" publish.
- Show "no data" states with explanation rather than zeros when APIs fail or are unconnected.

## Decisions, constraints & rationale

- **Backend: Supabase** — auth, `profiles`, `admins`, `social_stats_cache`, follower-history, API-settings, and chatbot-settings (incl. logo) tables; edge functions server-side only.
- **Admin emails** (`constants.ts` ADMIN_EMAILS): `adhikarygamingyt@gmail.com`, `burikalimatabusiness@gmail.com`, `burikalimata2026@gmail.com`, `adhikaryprivetlimited@gmail.com`.
- `adhikarygamingyt@gmail.com` confirmed as **owner** (highest role); can create other admin accounts. Passwords are never persisted in memory.
- Router grants `/admin` to roles `['admin','owner']`, falls back to ADMIN_EMAILS when profile row missing. Admin creation via `create-admin` edge function; password never client-side.
- Chatbot logo: stored persistently in the database/secure storage; uploaded images auto-resized/compressed for fast load on mobile/tablet/desktop; live DB updates push the new logo to the visitor chatbot without a full page refresh; persists across reloads.
- Security for logo/settings: enforced in the database (RLS-style backend permission checks for owner/admin), not just hidden UI — visitors and non-admin signed-in users are rejected server-side.
- Forgot-password flow on login page: email input → Supabase reset email → return to login to set new password.
- Social dashboard rebuilt: original was manual-entry cache (root cause of zeros — no API ever connected). New `social-sync` edge function calls official YouTube/Instagram/Facebook APIs, credentials stored server-only, snapshot history recorded.
- **Full DB backup** before changes: all 13 tables snapshotted into `backup_20261208` schema.
- Platforms requiring paid Meta insights display stated limitations instead of fake data.
- Custom domain: plan is CNAME from user's domain to current bolt.host URL via Bolt Hosting dashboard; no hosting changes without approval.

## Open questions & assumptions

- User hasn't confirmed successful sign-in or password change after it was shared in chat (advised Settings → Change password).
- Owner-vs-admin roles of the other 3 listed admins never explicitly specified.
- Awaiting user-supplied API credentials: YouTube API key + channel ID/handle; Instagram business account + Meta app token + IG user ID; Facebook Page ID + page access token. Dashboard shows "no data" until connected.
- Custom domain name itself not yet provided; HTTPS/admin routes expected to work unchanged.
- SEO/maintenance-mode/analytics admin features from the user's wishlist not yet confirmed as implemented.
- Chatbot logo not yet confirmed as tested end-to-end by the user (upload → live update on visitor chatbot).