-- Collective Coordination — common server schema (Cloudflare D1 / SQLite).
-- Apply once:  wrangler d1 execute coordination-simple --remote --file=schema.sql
-- Money never touches this database: only counter connections and the forum.

CREATE TABLE IF NOT EXISTS connections (
  user_id    TEXT PRIMARY KEY,          -- google:<sub> or demo:<name>
  name       TEXT NOT NULL,
  country    TEXT NOT NULL,
  created_at INTEGER NOT NULL           -- ms since epoch
);

CREATE TABLE IF NOT EXISTS posts (
  id          TEXT PRIMARY KEY,
  cat         TEXT NOT NULL,            -- Questions | Ideas | Doubts | News
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  author_id   TEXT NOT NULL,
  author_name TEXT NOT NULL,
  base_score  INTEGER NOT NULL DEFAULT 0,  -- seed score; real votes add on top
  pinned      INTEGER NOT NULL DEFAULT 0,  -- moderator-pinned announcement
  removed_at  INTEGER,                     -- soft delete (spam only)
  removed_reason TEXT,                     -- always 'spam'
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
  id          TEXT PRIMARY KEY,
  post_id     TEXT NOT NULL REFERENCES posts(id),
  parent_id   TEXT,                     -- NULL = top-level, else nested reply
  author_id   TEXT NOT NULL,
  author_name TEXT NOT NULL,
  body        TEXT NOT NULL,
  base_score  INTEGER NOT NULL DEFAULT 0,
  removed_at  INTEGER,                     -- soft delete (spam only)
  removed_reason TEXT,                     -- always 'spam'
  created_at  INTEGER NOT NULL
);

-- Moderator announcement shown to everyone on the home page (latest wins;
-- an empty text clears it).
CREATE TABLE IF NOT EXISTS announcements (
  id          TEXT PRIMARY KEY,
  text        TEXT NOT NULL,
  author_id   TEXT NOT NULL,
  author_name TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);

-- Public, append-only log of every moderator action.
CREATE TABLE IF NOT EXISTS moderation_log (
  id             TEXT PRIMARY KEY,
  action         TEXT NOT NULL,  -- remove_spam | pin | unpin | announcement | announcement_clear
  target_type    TEXT NOT NULL,  -- post | comment | announcement
  target_id      TEXT,
  reason         TEXT,           -- 'spam' for removals, else NULL
  moderator_id   TEXT NOT NULL,
  moderator_name TEXT NOT NULL,
  created_at     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS votes (
  user_id     TEXT NOT NULL,
  target_type TEXT NOT NULL,            -- post | comment
  target_id   TEXT NOT NULL,
  dir         INTEGER NOT NULL,         -- 1 or -1
  PRIMARY KEY (user_id, target_type, target_id)
);

CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, created_at);
CREATE INDEX IF NOT EXISTS idx_votes_target  ON votes(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_modlog_created ON moderation_log(created_at DESC);

-- Existing database from before moderation? Run these once instead
-- (SQLite has no ADD COLUMN IF NOT EXISTS, so run each exactly once):
--   ALTER TABLE posts ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
--   ALTER TABLE posts ADD COLUMN removed_at INTEGER;
--   ALTER TABLE posts ADD COLUMN removed_reason TEXT;
--   ALTER TABLE comments ADD COLUMN removed_at INTEGER;
--   ALTER TABLE comments ADD COLUMN removed_reason TEXT;
-- then re-run this file to create announcements + moderation_log.

-- Seed threads (same welcome threads as the local demo). Safe to re-run.
INSERT OR IGNORE INTO posts (id, cat, title, body, author_id, author_name, base_score, created_at) VALUES
('seed1', 'Questions', 'What exactly is coordination, and why does it come first?',
 'Welcome! The idea: first everyone connects, with no payment. When 100% are connected (it is not absolute), the work begins. Every project activates only when those who agree cover its cost — no majority rule and no veto. Ask anything here.',
 'seed', 'Collective Coordination', 12, (strftime('%s','now') - 172800) * 1000),
('seed2', 'Doubts', 'What if people never coordinate?',
 'The most honest doubt. Nobody has to take a risk: you commit only if everyone commits. The counter is visible, so every new person who joins unlocks the next one — participation thresholds, like language, money, Wikipedia and Linux. Post your doubt here, it is welcome.',
 'seed', 'Collective Coordination', 9, (strftime('%s','now') - 86400) * 1000),
('seed3', 'Ideas', 'What would the first project in your neighbourhood be?',
 '100 people × €1 = €100 with one trusted guardian. What would you do first where you live? Food for families? A clean-up? Something else?',
 'seed', 'Collective Coordination', 7, (strftime('%s','now') - 43200) * 1000),
('seed4', 'News', 'The global platform is open (AGPL-3.0)',
 'Global platform: https://hymario.github.io/collective-coordination-global/ · Code: https://github.com/hymario/collective-coordination-global — open forever, nobody can close it.',
 'seed', 'Collective Coordination', 4, (strftime('%s','now') - 3600) * 1000);

INSERT OR IGNORE INTO comments (id, post_id, parent_id, author_id, author_name, body, base_score, created_at) VALUES
('seed1c1', 'seed1', NULL, 'seed', 'Collective Coordination',
 'Think of it this way: we don''t lack money, we lack "everyone together, at the same moment".',
 5, (strftime('%s','now') - 169200) * 1000);
