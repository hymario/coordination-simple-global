/* Collective Coordination — common free server.
 *
 * Cloudflare Worker + D1 (both free tier). Serves:
 *   GET  /health                     -> { ok, authMode }
 *   GET  /counter                    -> { total, connected, byCountry, connectedSelf }
 *   POST /counter/connect            { country }            (auth)
 *   POST /counter/disconnect         {}                     (auth)
 *   GET  /forum/posts                -> { posts: [...] }   (nested comments)
 *   POST /forum/posts                { cat, title, body }   (auth)
 *   POST /forum/posts/:id/comments   { body, parentId }     (auth)
 *   POST /forum/vote                 { targetType, targetId, dir } (auth)
 *   GET  /announcement               -> { announcement }   (moderator's, public)
 *   GET  /moderation/log             -> { moderationLog }  (public, append-only)
 *   POST /moderation/remove          { targetType, targetId, reason:"spam" } (moderator)
 *   POST /moderation/pin             { postId, pinned }     (moderator)
 *   POST /moderation/announcement    { text }               (moderator; "" clears)
 *
 * Moderator (limited powers ONLY): remove spam (soft delete, stays visible
 * as "removed by moderator — spam"), pin/unpin an announcement thread, and
 * post the home announcement. No editing other people's text, no deleting
 * ideas/disagreement, no changing the counter or votes — there are simply
 * no such endpoints. Every moderator action is written to the public
 * moderation_log. Who is a moderator: env.MODERATOR_EMAILS (comma-separated
 * Google emails, verified from the Google ID token). In demo mode only,
 * env.DEMO_MODERATOR_NAME matches the demo name (local testing; anyone can
 * claim a demo name, so set GOOGLE_CLIENT_ID + MODERATOR_EMAILS in public).
 *
 * Auth:
 *   - If env.GOOGLE_CLIENT_ID is set, writes need a Google ID token:
 *     Authorization: Bearer <id_token>. The token is verified with Google's
 *     tokeninfo endpoint and its audience must equal GOOGLE_CLIENT_ID.
 *     (Simple and correct for this scale; for heavy production traffic,
 *     verify the JWT signature locally against Google's JWKS instead.)
 *   - If GOOGLE_CLIENT_ID is empty, demo fallback: header
 *     X-Demo-Name: <url-encoded name>. Anyone can claim any name in demo
 *     mode — use it only for testing, then set GOOGLE_CLIENT_ID.
 *
 * Money never touches this server. It only counts connections and hosts
 * the forum. Licence: AGPL-3.0.
 */
const WORLD_POP = 8100000000;
const CATEGORIES = ["Questions", "Ideas", "Doubts", "News"];

/* ---------- CORS / JSON ---------- */
export function corsHeaders(env) {
  return {
    "Access-Control-Allow-Origin": (env && env.ALLOWED_ORIGIN) || "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Demo-Name",
    "Access-Control-Max-Age": "86400"
  };
}
function json(env, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: Object.assign({ "Content-Type": "application/json" }, corsHeaders(env))
  });
}

/* ---------- Simple rate limit (per isolate, best effort) ---------- */
const buckets = new Map();
export function checkRateLimit(key, limit, windowMs, now = Date.now()) {
  const b = buckets.get(key);
  if (!b || now - b.start >= windowMs) { buckets.set(key, { start: now, count: 1 }); return true; }
  b.count += 1;
  return b.count <= limit;
}

/* ---------- Auth ---------- */
async function verifyGoogleToken(token, env) {
  const res = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(token));
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  if (!data || data.aud !== env.GOOGLE_CLIENT_ID) return null;
  if (Number(data.exp) * 1000 < Date.now()) return null;
  if (data.iss !== "accounts.google.com" && data.iss !== "https://accounts.google.com") return null;
  return { id: "google:" + data.sub, name: data.name || data.email || "Citizen",
           email: (data.email || "").toLowerCase(), provider: "google" };
}
export async function authenticate(request, env) {
  if (env.GOOGLE_CLIENT_ID) {
    const auth = request.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return null;
    return verifyGoogleToken(auth.slice(7), env);
  }
  const demo = request.headers.get("X-Demo-Name");
  if (demo) {
    let name = demo;
    try { name = decodeURIComponent(demo); } catch (e) { /* keep raw */ }
    name = name.trim().slice(0, 60);
    if (name) return { id: "demo:" + name.toLowerCase(), name, email: "", provider: "demo" };
  }
  return null;
}

/* ---------- Moderator (limited powers) ---------- */
export function moderatorEmails(env) {
  return String((env && env.MODERATOR_EMAILS) || "")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}
export function isModerator(user, env) {
  if (!user) return false;
  if (env.GOOGLE_CLIENT_ID)
    return user.provider === "google" && !!user.email &&
           moderatorEmails(env).includes(user.email.toLowerCase());
  const demoName = String(env.DEMO_MODERATOR_NAME || "").trim().toLowerCase();
  return !!demoName && user.provider === "demo" &&
         user.name.trim().toLowerCase() === demoName;
}
async function logModeration(env, user, action, targetType, targetId, reason) {
  await env.DB.prepare(
    "INSERT INTO moderation_log (id, action, target_type, target_id, reason, moderator_id, moderator_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(crypto.randomUUID(), action, targetType, targetId || null, reason || null,
         user.id, user.name, Date.now()).run();
}
async function moderationLogPayload(env) {
  const rows = (await env.DB.prepare(
    "SELECT * FROM moderation_log ORDER BY created_at DESC LIMIT 100"
  ).all()).results || [];
  return rows.map((r) => ({ id: r.id, action: r.action, targetType: r.target_type,
    targetId: r.target_id, reason: r.reason, moderator: r.moderator_name, ts: r.created_at }));
}
async function announcementPayload(env) {
  const row = await env.DB.prepare(
    "SELECT * FROM announcements ORDER BY created_at DESC LIMIT 1"
  ).first();
  if (!row || !row.text) return null;
  return { text: row.text, author: row.author_name, ts: row.created_at };
}

/* ---------- Counter ---------- */
async function counterPayload(env, user) {
  const { results } = await env.DB.prepare(
    "SELECT country, COUNT(*) AS n FROM connections GROUP BY country"
  ).all();
  const byCountry = {};
  let connected = 0;
  for (const r of results || []) { byCountry[r.country] = r.n; connected += r.n; }
  let connectedSelf = false;
  if (user) {
    const row = await env.DB.prepare(
      "SELECT user_id FROM connections WHERE user_id = ?"
    ).bind(user.id).first();
    connectedSelf = !!row;
  }
  return { total: WORLD_POP, connected, byCountry, connectedSelf };
}

/* ---------- Forum ---------- */
export function buildCommentTree(comments, scoreOf, myVoteOf) {
  const byId = new Map();
  for (const c of comments) {
    byId.set(c.id, {
      id: c.id, author: c.author_name,
      body: c.removed_at ? "[Removed by moderator — spam]" : c.body,
      removed: !!c.removed_at, removedReason: c.removed_reason || null,
      ts: c.created_at,
      score: (c.base_score || 0) + scoreOf("comment", c.id),
      myVote: myVoteOf("comment", c.id), replies: []
    });
  }
  const rootsByPost = new Map();
  for (const c of comments) {
    const node = byId.get(c.id);
    const parent = c.parent_id ? byId.get(c.parent_id) : null;
    if (parent) parent.replies.push(node);
    else {
      if (!rootsByPost.has(c.post_id)) rootsByPost.set(c.post_id, []);
      rootsByPost.get(c.post_id).push(node);
    }
  }
  return rootsByPost;
}
async function forumPayload(env, user) {
  const posts = (await env.DB.prepare(
    "SELECT * FROM posts ORDER BY created_at DESC LIMIT 200"
  ).all()).results || [];
  const comments = (await env.DB.prepare(
    "SELECT * FROM comments ORDER BY created_at ASC LIMIT 2000"
  ).all()).results || [];
  const sums = (await env.DB.prepare(
    "SELECT target_type, target_id, SUM(dir) AS s FROM votes GROUP BY target_type, target_id"
  ).all()).results || [];
  const sumMap = new Map(sums.map((r) => [r.target_type + ":" + r.target_id, r.s || 0]));
  let myMap = new Map();
  if (user) {
    const mine = (await env.DB.prepare(
      "SELECT target_type, target_id, dir FROM votes WHERE user_id = ?"
    ).bind(user.id).all()).results || [];
    myMap = new Map(mine.map((r) => [r.target_type + ":" + r.target_id, r.dir]));
  }
  const scoreOf = (t, id) => sumMap.get(t + ":" + id) || 0;
  const myVoteOf = (t, id) => myMap.get(t + ":" + id) || 0;
  const roots = buildCommentTree(comments, scoreOf, myVoteOf);
  return {
    posts: posts.map((p) => ({
      id: p.id, cat: p.cat,
      title: p.removed_at ? "[Removed by moderator — spam]" : p.title,
      body: p.removed_at ? "[Removed by moderator — spam]" : p.body,
      author: p.author_name, pinned: !!p.pinned,
      removed: !!p.removed_at, removedReason: p.removed_reason || null,
      ts: p.created_at, score: (p.base_score || 0) + scoreOf("post", p.id),
      myVote: myVoteOf("post", p.id), comments: roots.get(p.id) || []
    })),
    announcement: await announcementPayload(env),
    moderationLog: await moderationLogPayload(env),
    isModerator: isModerator(user, env)
  };
}

/* ---------- Worker ---------- */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: corsHeaders(env) });

    const ip = request.headers.get("CF-Connecting-IP") ||
               request.headers.get("X-Forwarded-For") || "unknown";
    const isWrite = request.method !== "GET";
    if (!checkRateLimit(ip + (isWrite ? ":w" : ":r"), isWrite ? 30 : 120, 60000))
      return json(env, { error: "Too many requests, slow down." }, 429);

    try {
      if (path === "/health" && request.method === "GET")
        return json(env, { ok: true, authMode: env.GOOGLE_CLIENT_ID ? "google" : "demo" });

      if (path === "/counter" && request.method === "GET") {
        const user = await authenticate(request, env).catch(() => null);
        return json(env, await counterPayload(env, user));
      }
      if (path === "/forum/posts" && request.method === "GET") {
        const user = await authenticate(request, env).catch(() => null);
        return json(env, await forumPayload(env, user));
      }
      if (path === "/announcement" && request.method === "GET")
        return json(env, { announcement: await announcementPayload(env) });
      if (path === "/moderation/log" && request.method === "GET")
        return json(env, { moderationLog: await moderationLogPayload(env) });

      if (!isWrite) return json(env, { error: "Not found." }, 404);
      const user = await authenticate(request, env);
      if (!user)
        return json(env, { error: env.GOOGLE_CLIENT_ID
          ? "Sign in with Google first." : "Sign in first (demo name)." }, 401);
      const body = await request.json().catch(() => ({}));

      if (path === "/counter/connect") {
        const country = String(body.country || "Other / not listed").slice(0, 60);
        await env.DB.prepare(
          "INSERT OR IGNORE INTO connections (user_id, name, country, created_at) VALUES (?, ?, ?, ?)"
        ).bind(user.id, user.name, country, Date.now()).run();
        return json(env, await counterPayload(env, user));
      }
      if (path === "/counter/disconnect") {
        await env.DB.prepare("DELETE FROM connections WHERE user_id = ?").bind(user.id).run();
        return json(env, await counterPayload(env, user));
      }
      if (path === "/forum/posts") {
        const cat = CATEGORIES.includes(body.cat) ? body.cat : "Questions";
        const title = String(body.title || "").trim().slice(0, 160);
        const text = String(body.body || "").trim().slice(0, 5000);
        if (!title || !text) return json(env, { error: "Write a title and a text." }, 400);
        const id = crypto.randomUUID(), now = Date.now();
        await env.DB.prepare(
          "INSERT INTO posts (id, cat, title, body, author_id, author_name, base_score, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)"
        ).bind(id, cat, title, text, user.id, user.name, now).run();
        await env.DB.prepare(
          "INSERT INTO votes (user_id, target_type, target_id, dir) VALUES (?, 'post', ?, 1)"
        ).bind(user.id, id).run();
        return json(env, { post: { id, cat, title, body: text, author: user.name, ts: now, score: 1, myVote: 1, comments: [] } }, 201);
      }
      const commentMatch = path.match(/^\/forum\/posts\/([^/]+)\/comments$/);
      if (commentMatch) {
        const postId = decodeURIComponent(commentMatch[1]);
        const text = String(body.body || "").trim().slice(0, 5000);
        if (!text) return json(env, { error: "Write a comment." }, 400);
        const post = await env.DB.prepare("SELECT id, removed_at FROM posts WHERE id = ?").bind(postId).first();
        if (!post) return json(env, { error: "Thread not found." }, 404);
        if (post.removed_at) return json(env, { error: "This thread was removed as spam." }, 403);
        let parentId = body.parentId ? String(body.parentId) : null;
        if (parentId) {
          const parent = await env.DB.prepare(
            "SELECT id FROM comments WHERE id = ? AND post_id = ?"
          ).bind(parentId, postId).first();
          if (!parent) parentId = null;
        }
        const id = crypto.randomUUID(), now = Date.now();
        await env.DB.prepare(
          "INSERT INTO comments (id, post_id, parent_id, author_id, author_name, body, base_score, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)"
        ).bind(id, postId, parentId, user.id, user.name, text, now).run();
        await env.DB.prepare(
          "INSERT INTO votes (user_id, target_type, target_id, dir) VALUES (?, 'comment', ?, 1)"
        ).bind(user.id, id).run();
        return json(env, { comment: { id, author: user.name, body: text, ts: now, score: 1, myVote: 1, replies: [] } }, 201);
      }
      if (path === "/forum/vote") {
        const targetType = body.targetType === "comment" ? "comment" : "post";
        const targetId = String(body.targetId || "");
        const dir = body.dir === -1 ? -1 : 1;
        const table = targetType === "comment" ? "comments" : "posts";
        const target = await env.DB.prepare(
          `SELECT id, base_score, removed_at FROM ${table} WHERE id = ?`
        ).bind(targetId).first();
        if (!target) return json(env, { error: "Not found." }, 404);
        if (target.removed_at) return json(env, { error: "Removed as spam; votes are closed." }, 403);
        const prev = await env.DB.prepare(
          "SELECT dir FROM votes WHERE user_id = ? AND target_type = ? AND target_id = ?"
        ).bind(user.id, targetType, targetId).first();
        const prevDir = prev ? prev.dir : 0;
        const nextDir = prevDir === dir ? 0 : dir;   // same direction again = undo
        if (nextDir === 0) {
          await env.DB.prepare(
            "DELETE FROM votes WHERE user_id = ? AND target_type = ? AND target_id = ?"
          ).bind(user.id, targetType, targetId).run();
        } else {
          await env.DB.prepare(
            "INSERT INTO votes (user_id, target_type, target_id, dir) VALUES (?, ?, ?, ?) " +
            "ON CONFLICT(user_id, target_type, target_id) DO UPDATE SET dir = excluded.dir"
          ).bind(user.id, targetType, targetId, nextDir).run();
        }
        const sum = await env.DB.prepare(
          "SELECT COALESCE(SUM(dir), 0) AS s FROM votes WHERE target_type = ? AND target_id = ?"
        ).bind(targetType, targetId).first();
        return json(env, { score: (target.base_score || 0) + (sum ? sum.s : 0), myVote: nextDir });
      }
      if (path.startsWith("/moderation/")) {
        if (!isModerator(user, env))
          return json(env, { error: "Only the moderator can do that." }, 403);
        if (path === "/moderation/remove") {
          // Spam is the ONLY allowed reason: ideas and disagreement stay.
          if (body.reason && body.reason !== "spam")
            return json(env, { error: "Moderators may only remove spam." }, 400);
          const targetType = body.targetType === "comment" ? "comment" : "post";
          const targetId = String(body.targetId || "");
          const table = targetType === "comment" ? "comments" : "posts";
          const target = await env.DB.prepare(
            `SELECT id, removed_at FROM ${table} WHERE id = ?`
          ).bind(targetId).first();
          if (!target) return json(env, { error: "Not found." }, 404);
          if (!target.removed_at) {
            await env.DB.prepare(
              `UPDATE ${table} SET removed_at = ?, removed_reason = 'spam' WHERE id = ?`
            ).bind(Date.now(), targetId).run();
            await logModeration(env, user, "remove_spam", targetType, targetId, "spam");
          }
          return json(env, { ok: true, removed: true, reason: "spam" });
        }
        if (path === "/moderation/pin") {
          const postId = String(body.postId || "");
          const pinned = body.pinned ? 1 : 0;
          const post = await env.DB.prepare(
            "SELECT id, removed_at FROM posts WHERE id = ?"
          ).bind(postId).first();
          if (!post) return json(env, { error: "Thread not found." }, 404);
          if (post.removed_at) return json(env, { error: "A removed thread cannot be pinned." }, 403);
          await env.DB.prepare("UPDATE posts SET pinned = ? WHERE id = ?")
            .bind(pinned, postId).run();
          await logModeration(env, user, pinned ? "pin" : "unpin", "post", postId, null);
          return json(env, { ok: true, pinned: !!pinned });
        }
        if (path === "/moderation/announcement") {
          const text = String(body.text || "").trim().slice(0, 1000);
          await env.DB.prepare(
            "INSERT INTO announcements (id, text, author_id, author_name, created_at) VALUES (?, ?, ?, ?, ?)"
          ).bind(crypto.randomUUID(), text, user.id, user.name, Date.now()).run();
          await logModeration(env, user, text ? "announcement" : "announcement_clear",
                              "announcement", null, null);
          return json(env, { ok: true, announcement: await announcementPayload(env) });
        }
        return json(env, { error: "Not found." }, 404);
      }
      return json(env, { error: "Not found." }, 404);
    } catch (e) {
      return json(env, { error: "Server error." }, 500);
    }
  }
};
