# Claude Creator Challenge

Static frontend for an independent Claude-powered project contest. The public page is hosted on GitHub Pages; private submissions, moderation, admin controls and the live leaderboard require Supabase.

## What is in this repository

- `index.html`: public contest page and project submission form.
- `admin.html`: password-only admin panel (no email sign-in).
- `config.js`: public Supabase URL + anon key placeholders only.
- `supabase/migrations/`: private submissions, bans, contest settings and a privacy-safe public leaderboard.
- `supabase/functions/api/`: server-side API for submissions, admin login, reviews, bans and contest settings.

## Required setup before accepting entries

1. Create a Supabase project.
2. In the Supabase SQL editor, run both migrations in filename order:
   - `supabase/migrations/202612020001_initial_schema.sql`
   - `supabase/migrations/202612020002_public_leaderboard.sql`
3. Install the Supabase CLI and link this project. Deploy the Edge Function:
   `supabase functions deploy api --no-verify-jwt`
   The function validates admin sessions itself; public endpoints use the anon key. Do not remove its application-level token checks.
4. Set Edge Function secrets (never commit these):
   - `SUPABASE_URL`: project URL
   - `SUPABASE_SERVICE_ROLE_KEY`: project service-role key
   - `ADMIN_PASSWORD`: a newly generated, long, unique admin password (at least 24 random characters)
   - `ADMIN_SESSION_SECRET`: a separate random secret (at least 32 random bytes)
   - `ALLOWED_ORIGIN`: exact public website origin, e.g. `https://OWNER.github.io`
   
   Example:
   `supabase secrets set SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... ADMIN_PASSWORD=... ADMIN_SESSION_SECRET=... ALLOWED_ORIGIN=...`
5. Edit `config.js` and replace the two placeholders with the Supabase project URL and **anon/public** key. The anon key is intended for browser use. Never put the service-role key or admin password in `config.js`, HTML, GitHub Actions variables exposed to the client, or any public file.
6. In Supabase Dashboard → Database → Replication, ensure `public_leaderboard` is enabled for Realtime. The migration attempts to add it to `supabase_realtime`; verify this in the dashboard.
7. Push the changes to GitHub. GitHub Pages should deploy via the existing Actions workflow. Open `/admin.html` to sign in.

## Important security and launch notes

- The password shared in the chat earlier should be considered exposed. Do not reuse it; create a new password and only store it as the server-side `ADMIN_PASSWORD` secret.
- This is a single shared admin password, not individual accounts. Use a password manager and keep access restricted.
- Configure `ALLOWED_ORIGIN` to the exact GitHub Pages origin. The function defaults to permissive CORS only for initial setup; do not launch with a wildcard.
- The API uses a signed 8-hour admin token stored in session storage. Sign out on shared devices.
- The public leaderboard exposes only approved project names, creator display names, categories, links and scores. Email addresses and moderation reasons are not public.
- Submissions are private and are accepted only before the server-side contest deadline and while the contest is not manually ended.
- The current contest close is initialized as 1 January 2027 at 23:59:59 UTC. The admin can change it or end the contest early.
- The current form asks for an email address so the organizer can identify repeat participants and deliver contest communications; no email login is used. Publish a privacy notice and retention policy before collecting real submissions.
- Add a real privacy notice, official rules, organizer identity, eligibility, judging/tie-break process and prize fulfillment terms before launch. The prize and worldwide availability have not been independently confirmed.
- This is an independent, unofficial project and is not affiliated with Anthropic.

## Local development

Serve the repository root with any static HTTP server. The public submission and admin functions will remain unavailable until Supabase setup above is complete.
