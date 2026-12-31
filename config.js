// Site configuration.
//
// 1) Google sign-in: put your Google OAuth Client ID here
//    (instructions in README.md).
//    Example: window.GOOGLE_CLIENT_ID = "1234567890-abcdef.apps.googleusercontent.com";
//    Without a Client ID, sign-in works in demo local form with a name.
window.GOOGLE_CLIENT_ID = "";
//
// 2) Common free server: after deploying server/ to Cloudflare Workers
//    (free tier, steps in README.md), put its URL here.
//    Example: window.SERVER_URL = "https://coordination-simple-server.<your-subdomain>.workers.dev";
//    When SERVER_URL is set, the counter and the forum are COMMON for
//    everyone. When it is empty, everything stays local on this device.
window.SERVER_URL = "";

//
// 3) Moderator (limited powers only): Mario's Google account.
//    A moderator can ONLY remove spam (soft delete), pin/unpin an
//    announcement thread, and post the home announcement. No editing other
//    people's text, no deleting ideas/disagreement, no touching the
//    counter or votes. Every action is written to a public moderation log.
//    The same list must be set on the server (MODERATOR_EMAILS in
//    server/wrangler.toml) — the server is what actually enforces it.
window.MODERATOR_EMAILS = ["hazizimarios98@gmail.com"];
//
// 4) Demo moderator name, for LOCAL testing only (demo sign-in, no Google
//    Client ID / no server Google mode): sign in with exactly this name to
//    try the moderator buttons on this device. Anyone can claim a demo
//    name, so never rely on it in public — use Google + MODERATOR_EMAILS.
window.DEMO_MODERATOR_NAME = "mario";
