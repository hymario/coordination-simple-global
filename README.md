# Collective Coordination — simple global PWA

A very simple site/PWA for the **Collective Coordination / Open Agora v2**
project, global version only, in English. The purpose is not the full app —
it is to convince people that **humans can coordinate**.

## What it contains

- **Home page (`index.html`)**
  - **Global counter** — 8,100,000,000 people on Earth, "Connect to the
    counter" button with no payment (and Disconnect).
  - **World map** — continents and countries with connection %, country picker.
  - **Basic information** — what it is, coordination first, €1 from each of us,
    guardians up to €100, coordinators without power, no veto, AGPL-3.0,
    links to the global platform and its GitHub repo:
    - Platform: https://hymario.github.io/collective-coordination-global/
    - Code: https://github.com/hymario/collective-coordination-global
  - **Persuasion** — evidence that humans already coordinate (language, money,
    Wikipedia, Linux), participation thresholds, a simple "cost ÷ people"
    simulator, FAQ.
  - A short forum teaser linking to the forum page.
- **Forum page (`forum.html`)** — its own page, Reddit-style: threads with
  upvote/downvote, Hot/New/Top sorting, categories (Questions, Ideas,
  Doubts, News), new threads, nested comments/replies, search, and a link
  back to the counter/map/information.
- **Google sign-in** (see below) or demo local sign-in with a name.
- **Moderator with limited powers** (see below): remove spam, pin
  announcements, home announcement — with a public moderation log.
- **Common free server (`server/`)** — Cloudflare Worker + D1, see below.
- PWA: manifest, service worker (network-first, offline shell including
  `forum.html`), icons.

## Two data modes

- **`SERVER_URL` set in `config.js` (current default):** the counter and the
  forum are **common for everyone** through the live common server,
  https://coordination-simple-server.hazizimarios98.workers.dev — same
  connected count (per country too), same threads, comments and votes on
  every device. The page shows "🌐 Common server". If the server is
  unreachable it says so and falls back to the local copy. Connecting to
  the common counter needs sign-in, so each person counts once.
- **`SERVER_URL` empty:** everything stays local on the device
  (`localStorage`) — session, counter connection, forum. The page says so
  clearly ("📱 Local mode").

## Common free server — deploy to Cloudflare (free tier)

The server is a **Cloudflare Worker + D1 database**, both on the free tier
(Workers: ~100,000 requests/day; D1: ~5 GB storage, ~5M rows read/day,
~100k rows written/day — check current Cloudflare limits). No card needed
for the free plan, and it does not sleep. Money never touches the server:
it only counts connections and hosts the forum.

One-time setup (needs a free Cloudflare account and Node.js):

```sh
cd server
npx wrangler login                          # opens the browser, log in free
npx wrangler d1 create coordination-simple  # prints a database_id
# paste that id into wrangler.toml (database_id = "...")
npx wrangler d1 execute coordination-simple --remote --file=schema.sql
npx wrangler deploy                         # prints your https://...workers.dev URL
```

The deployed server's URL is already set in `../config.js`:

```js
window.SERVER_URL = "https://coordination-simple-server.hazizimarios98.workers.dev";
```

so the counter and forum are common for everyone. If you deploy your own
copy, replace that URL with your Worker's and re-upload `config.js` with
the site.

Auth on the server:

- While `GOOGLE_CLIENT_ID` in `server/wrangler.toml` is empty, the server
  accepts **demo** sign-in (any name). Good for testing only: anyone can
  claim any name.
- Before going public, set the same Google Client ID in `config.js` **and**
  in `server/wrangler.toml`, then `npx wrangler deploy` again. Writes then
  require a Google ID token, which the Worker verifies with Google
  (audience, expiry, issuer) — demo names are rejected.
- Optionally tighten `ALLOWED_ORIGIN` in `wrangler.toml` from `"*"` to the
  site's origin, e.g. `"https://hymario.github.io"`.
- Set `MODERATOR_EMAILS` in `wrangler.toml` (and `config.js`) — see
  "Moderator — limited powers" below.
- A simple per-IP rate limit is built in (30 writes/min, 120 reads/min).

Local server test without Cloudflare: `node tests/server-test.mjs`
(in-memory mock D1). To run it for real locally: `cd server && npx wrangler dev`.

### Alternatives if Cloudflare does not fit

- **Oracle Cloud Always Free** — a small always-on ARM VM (about 2 OCPU /
  12 GB RAM, no expiry) that can run the Node sync server from the full
  editions. Truly free and always on, but signup asks for a card for
  verification, idle machines can be reclaimed (keep backups), and you
  administer the machine yourself (updates, HTTPS, backups).
- **Supabase free** — hosted Postgres + auth, about 500 MB database and
  50,000 monthly active users. Easy start, but free projects **pause after
  about a week of inactivity**, and its auth is email-based internally,
  which does not fit this project's no-email rule on the full platforms.
- Render/Railway free tiers sleep when idle — fine for a test, not for a
  public counter.

## Google sign-in — how to add the Client ID

Without a Client ID, sign-in works in **demo** form: you write a name and
enter, so the forum works immediately. For real Google sign-in:

1. Go to the [Google Cloud Console](https://console.cloud.google.com/) →
   create a project (e.g. "Collective Coordination").
2. **APIs & Services → OAuth consent screen**: External, app name, support
   email, save.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**
   → type **Web application**.
4. In **Authorized JavaScript origins** put the site's address (the domain
   where it will be hosted), with no path at the end. For local testing also
   add `http://localhost:8000`.
5. Copy the **Client ID** and put it in `config.js`:
   `window.GOOGLE_CLIENT_ID = "....apps.googleusercontent.com";`
   and the same value in `server/wrangler.toml` (`GOOGLE_CLIENT_ID`), then
   redeploy the Worker.
6. Re-upload `config.js`. The "Sign in with Google" button appears at the
   top right; the session is stored locally on the device. The Google ID
   token is kept with the session so the common server can verify writes;
   it expires after about an hour, then sign in again.

Note: Google sign-in here is only for this simple site/forum. On the full
platforms Mario's rule applies: no email/Gmail at all, only real name,
username and password.

## Moderator — limited powers

Mario is the moderator, with deliberately limited powers. A moderator can
**only**:

1. **Remove spam** threads/comments — a soft delete: the item stays visible
   as "[Removed by moderator — spam]", votes/comments on it close, and the
   original text is no longer served. Spam is the only allowed reason; the
   server rejects any other reason.
2. **Pin/unpin** an announcement thread in the forum (pinned threads sort
   first, marked 📌).
3. **Post the home announcement** shown to everyone at the top of the home
   page (empty text clears it).

A moderator **cannot** edit other people's text, delete ideas or
disagreement, or change the counter or votes — there are no such buttons or
server endpoints. **Every moderator action is written to a public,
append-only moderation log** shown at the bottom of the forum page
(`GET /moderation/log` on the server).

How to set who the moderator is:

- **Public / Google mode:** Mario's Google account
  (`hazizimarios98@gmail.com`) is already set as moderator in **both**
  places — `window.MODERATOR_EMAILS = ["hazizimarios98@gmail.com"]` in
  `config.js` (shows the buttons + "Moderator" badge) and
  `MODERATOR_EMAILS = "hazizimarios98@gmail.com"` in
  `server/wrangler.toml` (the server verifies the Google ID token's
  email against this list and enforces it; comma-separate several emails).
  To change the moderator, edit both lists, then redeploy the Worker and
  re-upload `config.js`.
- **Local testing only:** while there is no Google Client ID, demo sign-in
  with exactly the name in `DEMO_MODERATOR_NAME` (`"mario"` in `config.js`
  and `server/wrangler.toml`) gets the moderator buttons. Anyone can claim
  a demo name, so never rely on it in public — set the Google Client ID
  and `MODERATOR_EMAILS` first. In Google mode the demo name is rejected.

In local mode (no `SERVER_URL`) moderation works on this device only and
the log is stored locally; with the common server, moderation, the
announcement and the log are common for everyone and survive device
changes — progress is not lost.

Existing D1 database from before moderation: run the `ALTER TABLE`
commands noted at the bottom of `server/schema.sql` once, then re-run
`schema.sql` to add the `announcements` and `moderation_log` tables.

## Local test

```sh
python3 -m http.server 8000
# open http://localhost:8000  (forum: http://localhost:8000/forum.html)
node --check app.js && node --check config.js && node --check sw.js
node --check server/worker.js
node tests/headless-test.js
node tests/server-test.mjs
```

Licence: AGPL-3.0 — open forever, nobody can close it.
