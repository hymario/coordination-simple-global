# Common server (Cloudflare Worker + D1, free tier)

- `worker.js` — the API: common counter (connect/disconnect, per country)
  and common forum (threads, nested comments, votes), CORS, simple rate
  limit, Google ID token verification when `GOOGLE_CLIENT_ID` is set,
  demo-name fallback while it is empty.
- Moderator endpoints (`/moderation/remove|pin|announcement`,
  `/moderation/log`, `/announcement`): limited powers only — remove spam
  (soft delete), pin announcements, home announcement — enforced by
  verifying the Google email against `MODERATOR_EMAILS` in
  `wrangler.toml`, every action in the public `moderation_log`. Demo
  moderator name (`DEMO_MODERATOR_NAME`) works only while
  `GOOGLE_CLIENT_ID` is empty, for local testing.
- `schema.sql` — D1 tables (incl. `announcements`, `moderation_log`) +
  seed threads; migration `ALTER TABLE`s for older databases are noted
  at the bottom of the file.
- `wrangler.toml` — deploy template (paste your D1 `database_id`).

Deploy steps, free-tier limits and alternatives (Oracle Always Free,
Supabase free) are in [../README.md](../README.md), section
"Common free server". Licence: AGPL-3.0.
