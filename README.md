# Collective Coordination — simple global PWA

A very simple site/PWA for the **Collective Coordination / Open Agora v2**
project, global version only, in English. The purpose is not the full app —
it is to convince people that **humans can coordinate**.

## What it contains

- **Global counter** — 8,100,000,000 people on Earth, "Connect to the
  counter" button with no payment.
- **World map** — continents and countries with connection %, country picker.
- **Basic information** — what it is, coordination first, €1 from each of us,
  guardians up to €100, coordinators without power, no veto, AGPL-3.0,
  links to the global platform and its GitHub repo:
  - Platform: https://hymario.github.io/collective-coordination-global/
  - Code: https://github.com/hymario/collective-coordination-global
- **Persuasion** — evidence that humans already coordinate (language, money,
  Wikipedia, Linux), participation thresholds, a simple "cost ÷ people"
  simulator, FAQ.
- **Reddit-style forum** — threads with upvote/downvote, Hot/New/Top sorting,
  categories (Questions, Ideas, Doubts, News), new threads, nested
  comments/replies, search.
- **Google sign-in** (see below) or demo local sign-in with a name.
- PWA: manifest, service worker (network-first, offline shell), icons.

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
6. Re-upload `config.js`. The "Sign in with Google" button appears at the
   top right; the session is stored locally on the device.

Note: Google sign-in here is only for this simple site/forum. On the full
platforms Mario's rule applies: no email/Gmail at all, only real name,
username and password.

## Data

Everything stays local on the device (`localStorage`): session, counter
connection, forum threads/comments/votes. A common counter and a common forum
for everyone need a common backend/sync server — the server is written in the
full editions and is waiting for a host.

## Local test

```sh
python3 -m http.server 8000
# open http://localhost:8000
node --check app.js && node tests/headless-test.js
```

Licence: AGPL-3.0 — open forever, nobody can close it.
