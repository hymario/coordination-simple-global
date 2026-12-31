"use strict";
/* Collective Coordination — simple global PWA: counter, world map, info, forum.
   Purpose: convince people that humans can coordinate.
   All data stays local on the device (localStorage) until a common
   sync server is connected. */
const WORLD_POP = 8100000000;    // Earth population (UN estimate ~8.1 billion)
const LS_KEY = "coord_simple_global_v1";
// Continents: [name, population estimate ~2024-2026]
const CONTINENTS = [
  ["Asia", 4780000000], ["Africa", 1490000000], ["Europe", 745000000],
  ["North America", 600000000], ["South America", 435000000],
  ["Oceania", 46000000], ["Antarctica", 0]
];
// Countries: [name, population estimate ~2024, lat, lon, continent]
const COUNTRIES = [
  ["India",1450000000,21.1,78.9,"Asia"],["China",1418000000,35.9,104.2,"Asia"],
  ["United States",340000000,39.8,-98.6,"North America"],["Indonesia",283000000,-2.2,118.0,"Asia"],
  ["Pakistan",251000000,29.9,69.3,"Asia"],["Nigeria",232000000,9.1,8.7,"Africa"],
  ["Brazil",216000000,-10.8,-52.9,"South America"],["Bangladesh",173000000,23.7,90.4,"Asia"],
  ["Russia",144000000,60.0,90.0,"Europe"],["Mexico",130000000,23.9,-102.6,"North America"],
  ["Ethiopia",129000000,9.1,40.5,"Africa"],["Japan",124000000,36.2,138.3,"Asia"],
  ["Egypt",116000000,26.8,30.8,"Africa"],["Philippines",115000000,12.9,121.8,"Asia"],
  ["DR Congo",105000000,-2.9,23.3,"Africa"],["Vietnam",101000000,14.1,108.3,"Asia"],
  ["Iran",91000000,32.4,53.7,"Asia"],["Turkey",87000000,39.0,35.2,"Asia"],
  ["Germany",84000000,51.1,10.4,"Europe"],["Thailand",71000000,15.9,101.0,"Asia"],
  ["United Kingdom",68000000,54.0,-2.5,"Europe"],["Tanzania",67000000,-6.4,34.9,"Africa"],
  ["France",66000000,46.6,2.5,"Europe"],["South Africa",63000000,-29.0,25.0,"Africa"],
  ["Italy",59000000,42.8,12.8,"Europe"],["Kenya",56000000,0.5,37.9,"Africa"],
  ["Myanmar",54000000,21.9,96.0,"Asia"],["Colombia",52000000,3.4,-73.1,"South America"],
  ["Sudan",50000000,15.6,30.0,"Africa"],["Spain",48000000,40.2,-3.6,"Europe"],
  ["Argentina",46000000,-38.4,-63.6,"South America"],["Algeria",46000000,28.0,2.0,"Africa"],
  ["Iraq",45000000,33.2,43.7,"Asia"],["Afghanistan",42000000,33.9,67.7,"Asia"],
  ["Canada",41000000,57.0,-102.0,"North America"],["Ukraine",38000000,48.4,31.2,"Europe"],
  ["Morocco",38000000,31.8,-6.0,"Africa"],["Poland",37000000,51.9,19.1,"Europe"],
  ["Saudi Arabia",34000000,24.6,45.1,"Asia"],["Peru",34000000,-9.2,-75.0,"South America"],
  ["Malaysia",34000000,4.2,102.0,"Asia"],["Australia",26000000,-25.0,134.0,"Oceania"],
  ["Chile",19000000,-33.5,-70.7,"South America"],["Netherlands",18000000,52.2,5.3,"Europe"],
  ["Sweden",11000000,62.0,15.0,"Europe"],["Greece",10400000,39.1,22.0,"Europe"],
  ["Portugal",10400000,39.6,-8.0,"Europe"],
  ["Other / not listed",1327200000,0,0,"Other"]
];
const CATEGORIES = ["Questions", "Ideas", "Doubts", "News"];

function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
function timeAgo(ts) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60); if (m < 60) return m + (m === 1 ? " minute ago" : " minutes ago");
  const h = Math.floor(m / 60); if (h < 24) return h + (h === 1 ? " hour ago" : " hours ago");
  const d = Math.floor(h / 24); return d + (d === 1 ? " day ago" : " days ago");
}

function seedPosts() {
  const now = Date.now();
  return [
    { id: "seed1", cat: "Questions", title: "What exactly is coordination, and why does it come first?",
      body: "Welcome! The idea: first everyone connects, with no payment. When 100% are connected (it is not absolute), the work begins. Every project activates only when those who agree cover its cost — no majority rule and no veto. Ask anything here.",
      author: "Collective Coordination", ts: now - 86400000 * 2, score: 12, votes: {}, comments: [
        { id: "seed1c1", author: "Collective Coordination", body: "Think of it this way: we don't lack money, we lack \"everyone together, at the same moment\".", ts: now - 86400000 * 2 + 3600000, score: 5, votes: {}, replies: [] }
      ] },
    { id: "seed2", cat: "Doubts", title: "What if people never coordinate?",
      body: "The most honest doubt. Nobody has to take a risk: you commit only if everyone commits. The counter is visible, so every new person who joins unlocks the next one — participation thresholds, like language, money, Wikipedia and Linux. Post your doubt here, it is welcome.",
      author: "Collective Coordination", ts: now - 86400000, score: 9, votes: {}, comments: [] },
    { id: "seed3", cat: "Ideas", title: "What would the first project in your neighbourhood be?",
      body: "100 people × €1 = €100 with one trusted guardian. What would you do first where you live? Food for families? A clean-up? Something else?",
      author: "Collective Coordination", ts: now - 43200000, score: 7, votes: {}, comments: [] },
    { id: "seed4", cat: "News", title: "The global platform is open (AGPL-3.0)",
      body: "Global platform: https://hymario.github.io/collective-coordination-global/ · Code: https://github.com/hymario/collective-coordination-global — open forever, nobody can close it.",
      author: "Collective Coordination", ts: now - 3600000, score: 4, votes: {}, comments: [] }
  ];
}

function seedState() {
  return {
    user: null,            // {name, email?, picture?, provider:"google"|"demo"}
    connected: false,      // pressed "Connect to the counter"
    country: "Greece",
    localConnected: {},    // country -> local connections (demo, this device only)
    posts: seedPosts(),
    sim: { people: WORLD_POP, euros: 1, agree: 100 }
  };
}
function sanitize(raw) {
  const s = seedState();
  if (!raw || typeof raw !== "object") return s;
  if (raw.user && typeof raw.user.name === "string") s.user = raw.user;
  s.connected = !!raw.connected;
  if (typeof raw.country === "string" && COUNTRIES.some((c) => c[0] === raw.country)) s.country = raw.country;
  if (raw.localConnected && typeof raw.localConnected === "object") s.localConnected = raw.localConnected;
  if (Array.isArray(raw.posts) && raw.posts.length) s.posts = raw.posts.filter((p) => p && p.id && p.title);
  if (raw.sim && typeof raw.sim === "object") s.sim = Object.assign(s.sim, raw.sim);
  return s;
}
let S;
try { S = sanitize(JSON.parse(localStorage.getItem(LS_KEY) || "null")); }
catch (e) { S = seedState(); }
function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) {} }

let ui = { sort: "hot", cat: "All", query: "", openPost: null, showNew: false };
let toastTimer = null;
function toast(msg) {
  let el = document.querySelector(".toast");
  if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.appendChild(el); }
  el.textContent = msg; el.style.display = "block";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.style.display = "none"; }, 3400);
}

/* ---------- Counter ---------- */
function counterData() {
  const total = WORLD_POP;
  const local = Object.values(S.localConnected).reduce((a, b) => a + (Number(b) || 0), 0);
  const connected = S.connected ? Math.max(1, local) : local;
  return { total, connected, pct: total ? (connected / total) * 100 : 0, remaining: total - connected, guardians: Math.ceil(total / 100) };
}
function connectCounter() {
  if (S.connected) { toast("You are already connected to the counter."); return; }
  S.connected = true;
  S.localConnected[S.country] = (S.localConnected[S.country] || 0) + 1;
  save(); render();
  toast("Connected! No payment — coordination first.");
  document.getElementById("counter").scrollIntoView({ behavior: "smooth" });
}

/* ---------- World map ---------- */
function mapSvg() {
  // Simple lat/lon -> x/y projection over a world frame.
  const lonMin = -180, lonMax = 180, latMin = -60, latMax = 85, W = 720, H = 400;
  const x = (lon) => ((lon - lonMin) / (lonMax - lonMin)) * W;
  const y = (lat) => H - ((lat - latMin) / (latMax - latMin)) * H;
  const dots = COUNTRIES.filter(([name]) => name !== "Other / not listed").map(([name, pop, lat, lon]) => {
    const local = S.localConnected[name] || 0;
    const pct = pop ? (local / pop) * 100 : 0;
    const r = Math.max(3, Math.min(14, Math.sqrt(pop) / 3200));
    const fill = local > 0 ? "#1d9e75" : "#0e7c86";
    return `<circle cx="${x(lon).toFixed(1)}" cy="${y(lat).toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" fill-opacity="${local > 0 ? 0.95 : 0.45}" stroke="#fff" stroke-width="1"><title>${esc(name)} — ${fmt(pop)} people · connected here: ${local} (${pct.toFixed(6)}%)</title></circle>`;
  }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="World map with countries">${dots}</svg>`;
}
function continentRows() {
  return CONTINENTS.map(([name, pop]) => {
    const local = COUNTRIES.filter((c) => c[4] === name)
      .reduce((a, c) => a + (S.localConnected[c[0]] || 0), 0);
    const pct = pop ? (local / pop) * 100 : 0;
    return `<div class="muni-row"><span>${esc(name)}</span><span class="muted">${local} / ${fmt(pop)}</span><b>${pct.toFixed(6)}%</b></div>`;
  }).join("");
}
function countryRows() {
  return COUNTRIES.slice().sort((a, b) => b[1] - a[1]).map(([name, pop]) => {
    const local = S.localConnected[name] || 0;
    const pct = pop ? (local / pop) * 100 : 0;
    return `<div class="muni-row"><span>${esc(name)}</span><span class="muted">${local} / ${fmt(pop)}</span><b>${pct.toFixed(6)}%</b></div>`;
  }).join("");
}

/* ---------- Simulator ---------- */
function simCalc(people, euros, agree) {
  const agreeing = people * (agree / 100);
  const monthly = agreeing * euros;
  return { agreeing, monthly, yearly: monthly * 12, guardians: Math.ceil(monthly / 100) };
}
function hungerPerPerson() {
  // World: ~645M people, a €0.70 meal/day -> cost per person per month at 8.1bn.
  return (645000000 * 0.7 * 365 / 12) / WORLD_POP;
}

/* ---------- Forum ---------- */
function hotScore(p) {
  const ageH = Math.max(1, (Date.now() - p.ts) / 3600000);
  return (p.score + (p.comments ? p.comments.length * 2 : 0)) / Math.pow(ageH + 2, 1.4);
}
function sortedPosts() {
  let list = S.posts.slice();
  if (ui.cat !== "All") list = list.filter((p) => p.cat === ui.cat);
  if (ui.query) {
    const q = ui.query.toLowerCase();
    list = list.filter((p) => (p.title + " " + p.body).toLowerCase().includes(q));
  }
  if (ui.sort === "new") list.sort((a, b) => b.ts - a.ts);
  else if (ui.sort === "top") list.sort((a, b) => b.score - a.score);
  else list.sort((a, b) => hotScore(b) - hotScore(a));
  return list;
}
function voterKey() { return S.user ? (S.user.email || S.user.name) : null; }
function requireUser(action) {
  if (S.user) return true;
  toast("Sign in first (top right) to " + action + ".");
  window.scrollTo({ top: 0, behavior: "smooth" });
  return false;
}
function votePost(id, dir) {
  if (!requireUser("vote")) return;
  const p = S.posts.find((x) => x.id === id); if (!p) return;
  p.votes = p.votes || {};
  const k = voterKey(), prev = p.votes[k] || 0;
  const next = prev === dir ? 0 : dir;
  p.score += next - prev;
  if (next === 0) delete p.votes[k]; else p.votes[k] = next;
  save(); renderForum();
}
function voteComment(postId, commentId, dir) {
  if (!requireUser("vote")) return;
  const p = S.posts.find((x) => x.id === postId); if (!p) return;
  const find = (list) => { for (const c of list || []) { if (c.id === commentId) return c; const r = find(c.replies); if (r) return r; } return null; };
  const c = find(p.comments); if (!c) return;
  c.votes = c.votes || {};
  const k = voterKey(), prev = c.votes[k] || 0;
  const next = prev === dir ? 0 : dir;
  c.score = (c.score || 0) + next - prev;
  if (next === 0) delete c.votes[k]; else c.votes[k] = next;
  save(); renderForum();
}
function addPost(ev) {
  ev.preventDefault();
  if (!requireUser("start a thread")) return;
  const title = document.getElementById("newTitle").value.trim();
  const body = document.getElementById("newBody").value.trim();
  const cat = document.getElementById("newCat").value;
  if (!title || !body) { toast("Write a title and a text."); return; }
  S.posts.unshift({ id: uid(), cat, title, body, author: S.user.name, ts: Date.now(), score: 1, votes: { [voterKey()]: 1 }, comments: [] });
  ui.showNew = false; ui.sort = "new"; ui.cat = "All";
  save(); renderForum(); toast("Thread published (locally on this device).");
}
function addComment(ev, postId, parentId) {
  ev.preventDefault();
  if (!requireUser("comment")) return;
  const input = ev.target.querySelector("textarea");
  const body = input.value.trim();
  if (!body) { toast("Write a comment."); return; }
  const p = S.posts.find((x) => x.id === postId); if (!p) return;
  const comment = { id: uid(), author: S.user.name, body, ts: Date.now(), score: 1, votes: { [voterKey()]: 1 }, replies: [] };
  if (parentId) {
    const find = (list) => { for (const c of list || []) { if (c.id === parentId) return c; const r = find(c.replies); if (r) return r; } return null; };
    const parent = find(p.comments);
    if (parent) { parent.replies = parent.replies || []; parent.replies.push(comment); }
    else p.comments.push(comment);
  } else p.comments.push(comment);
  save(); renderForum();
}
function countComments(list) { return (list || []).reduce((a, c) => a + 1 + countComments(c.replies), 0); }

/* ---------- Google / demo sign-in ---------- */
function decodeJwt(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(decodeURIComponent(escape(atob(part))));
  } catch (e) { return null; }
}
function onGoogleCredential(resp) {
  const data = resp && resp.credential ? decodeJwt(resp.credential) : null;
  if (!data) { toast("Google sign-in did not complete."); return; }
  S.user = { name: data.name || data.email || "Citizen", email: data.email || "", picture: data.picture || "", provider: "google" };
  save(); render(); toast("Welcome, " + S.user.name + "!");
}
function demoLogin(ev) {
  ev.preventDefault();
  const name = document.getElementById("demoName").value.trim();
  if (!name) { toast("Write your name."); return; }
  S.user = { name, email: "", picture: "", provider: "demo" };
  save(); render(); toast("Signed in (demo) as " + name + ".");
}
function logout() {
  S.user = null; save(); render(); toast("Signed out.");
}
function initGoogle() {
  const box = document.getElementById("googleBtn");
  if (!box) return;
  const clientId = (window.GOOGLE_CLIENT_ID || "").trim();
  if (!clientId) return; // demo form, no Client ID
  const tryInit = () => {
    if (window.google && google.accounts && google.accounts.id) {
      google.accounts.id.initialize({ client_id: clientId, callback: onGoogleCredential });
      google.accounts.id.renderButton(box, { theme: "outline", size: "large", text: "signin_with", locale: "en" });
      return true;
    }
    return false;
  };
  if (!tryInit()) {
    let n = 0;
    const t = setInterval(() => { if (tryInit() || ++n > 40) clearInterval(t); }, 250);
  }
}
function authHtml() {
  if (S.user) {
    const av = S.user.picture
      ? `<img src="${esc(S.user.picture)}" alt="">`
      : `<span class="avatar">${esc((S.user.name || "?").trim().charAt(0).toUpperCase())}</span>`;
    return `<span class="user-chip">${av}${esc(S.user.name)}</span>
      <button class="btn secondary small" onclick="logout()">Sign out</button>`;
  }
  const hasGoogle = !!(window.GOOGLE_CLIENT_ID || "").trim();
  return `${hasGoogle ? `<span id="googleBtn"></span>` : ""}
    <form onsubmit="demoLogin(event)" style="display:flex;gap:6px;align-items:center">
      <input id="demoName" placeholder="Your name" autocomplete="name" style="width:130px;padding:9px 11px" aria-label="Your name">
      <button class="btn small" type="submit">Sign in</button>
    </form>
    ${hasGoogle ? "" : `<span class="small" title="Put GOOGLE_CLIENT_ID in config.js for real Google sign-in">demo</span>`}`;
}

/* ---------- Render ---------- */
function counterHtml() {
  const c = counterData();
  return `<section id="counter"><div class="card hero">
    <div class="eyebrow">We don't lack money · we lack coordination</div>
    <h1>Humans can coordinate</h1>
    <p>First everyone connects, with no payment. Then we agree, goal by goal.</p>
    <div class="counter-num">${fmt(c.connected)}</div>
    <div class="counter-of">of ${fmt(c.total)} people on Earth · ${c.pct.toFixed(6)}%</div>
    <div class="bar"><i style="width:${Math.max(0.4, Math.min(100, c.pct))}%"></i></div>
    <div class="stats">
      <div class="stat"><b>${fmt(c.remaining)}</b><span>remaining to 100%</span></div>
      <div class="stat"><b>${fmt(c.guardians)}</b><span>guardians (1 per 100)</span></div>
      <div class="stat"><b>€1</b><span>from each of us is enough</span></div>
    </div>
    <p style="margin-top:18px">
      ${S.connected
        ? `<button class="btn" disabled>✓ You are connected</button>`
        : `<button class="btn" onclick="connectCounter()">Connect to the counter</button>`}
    </p>
    <p class="small" style="color:#fff;opacity:.85">No payment, no obligation. This counter shows this device's connections until a common sync server connects everyone.</p>
  </div></section>`;
}

function mapHtml() {
  const opts = COUNTRIES.map(([name]) =>
    `<option value="${esc(name)}" ${S.country === name ? "selected" : ""}>${esc(name)}</option>`).join("");
  return `<section id="map"><div class="card">
    <h2>🗺️ World map</h2>
    <p class="muted">Every country sees its own road to 100%. Guardians are shared out by population: 1 per 100 people, up to €100 each.</p>
    <div class="map-wrap">${mapSvg()}</div>
    <label for="countrySel">Your country</label>
    <select id="countrySel" onchange="setCountry(this.value)">${opts}</select>
    <h3>Continents and connection %</h3>
    <div class="muni-list">${continentRows()}</div>
    <h3>Countries and connection %</h3>
    <div class="muni-list">${countryRows()}</div>
    <p class="small">Denominators are rounded population estimates. Percentages are local to this device until the common sync server.</p>
  </div></section>`;
}
function setCountry(name) { S.country = name; save(); render(); }

function infoHtml() {
  const sim = simCalc(S.sim.people, S.sim.euros, S.sim.agree);
  return `<section id="info">
  <div class="card">
    <h2>What is this?</h2>
    <p>A citizen <b>collective coordination</b> platform (Collective Coordination — Open Agora v2). It starts from the basics of survival, first ending hunger, and can serve other social issues too.</p>
    <div class="grid">
      <div class="rule"><span class="ico">🤝</span><b>Coordination first</b>We don't gather whoever we can for payments. The work starts when 100% are connected — and 100% is not absolute. The more we grow, the easier it is for the rest to connect.</div>
      <div class="rule"><span class="ico">🪙</span><b>€1 from each of us</b>Equal contribution for everyone in each project. The project sets the amount and frequency, with no upper limit.</div>
      <div class="rule"><span class="ico">🛡️</span><b>Guardians, up to €100</b>Money stays with trusted guardians, 1 per 100 people, up to €100 each. For larger amounts, more guardians are appointed. A guardian can also be a physical centre for elderly people.</div>
      <div class="rule"><span class="ico">🧭</span><b>Coordinators without power</b>They emerge before each project through a pyramid of groups of 10, up to the final 10–20. They only coordinate, they never touch money.</div>
      <div class="rule"><span class="ico">🚫</span><b>No veto</b>Every project has an agree button and activates when those who agree cover its cost. Whoever disagrees doesn't pay and doesn't block.</div>
      <div class="rule"><span class="ico">🔓</span><b>Open forever</b>Code under the AGPL-3.0 licence. Nobody can close it. Citizens, not a legal organisation.</div>
    </div>
    <p>
      <a class="btn secondary small" href="https://hymario.github.io/collective-coordination-global/" target="_blank" rel="noopener">Global platform</a>
      <a class="btn secondary small" href="https://github.com/hymario/collective-coordination-global" target="_blank" rel="noopener">GitHub (Global)</a>
    </p>
  </div>

  <div class="card">
    <h2>Why we believe humans can coordinate</h2>
    <p>The question is not whether you like an app. It is whether humans can coordinate. The evidence says they already do, every day, when the rule is simple:</p>
    <div class="grid">
      <div class="rule"><span class="ico">🗣️</span><b>Language</b>Nobody ordered billions of people to speak shared languages. They coordinated because it served each of them.</div>
      <div class="rule"><span class="ico">💶</span><b>Money</b>A piece of paper has value because we all agree it does. Pure coordination, with no physical value.</div>
      <div class="rule"><span class="ico">📚</span><b>Wikipedia</b>Millions of volunteers, with no boss, built the largest encyclopedia in history.</div>
      <div class="rule"><span class="ico">🐧</span><b>Linux &amp; the internet</b>Almost the whole internet runs on open code that was coordinated voluntarily.</div>
    </div>
    <h3>Participation thresholds</h3>
    <p>Every person has a threshold: someone joins first, someone at 10%, someone at 50%, someone only at 99%. If the counter is visible and the risk is zero, every new person who joins unlocks the next one. You don't need to convince 8 billion people — you need to convince the next one, again and again. And when the cost of joining falls to zero, the curve doesn't rise slowly: it explodes, like smartphones did.</p>
  </div>

  <div class="card">
    <h2>🎛️ Simple simulator: cost ÷ people</h2>
    <p class="muted">Every global problem becomes a division. Move the sliders:</p>
    <label>People connected: <span id="simPeopleLabel">${fmt(S.sim.people)}</span></label>
    <input type="range" id="simPeople" min="100" max="${WORLD_POP}" step="100000" value="${S.sim.people}" oninput="simUpdate()">
    <label>Euros per person per month: <span id="simEurosLabel">€${S.sim.euros}</span></label>
    <input type="range" id="simEuros" min="0" max="20" step="0.5" value="${S.sim.euros}" oninput="simUpdate()">
    <label>Share who agree: <span id="simAgreeLabel">${S.sim.agree}%</span></label>
    <input type="range" id="simAgree" min="0" max="100" step="1" value="${S.sim.agree}" oninput="simUpdate()">
    <div class="sim-out" id="simOut">${simOutHtml(sim)}</div>
    <p class="small">Example: hunger (~645M people, a €0.70 meal/day) costs about <b>€${hungerPerPerson().toFixed(2)} per person per month</b> if 8.1 billion people take part. Estimates, not official budgets; the real obstacles are distribution and trust, not money.</p>
  </div>

  <div class="card">
    <h2>Frequently asked questions</h2>
    <details><summary>Do I have to pay to connect?</summary><p>No. Connecting to the counter is free and creates no obligation. You only pay into a project you agree with, when its cost is covered.</p></details>
    <details><summary>Who holds the money?</summary><p>Trusted guardians, 1 per 100 people, up to €100 each. Even if someone steals, the amount is small and their credibility falls in public. Coordinators never touch money.</p></details>
    <details><summary>What if I disagree with a project?</summary><p>You don't pay, and you don't block those who agree. No veto at any level — not even the final coordinators can cancel a project that was covered.</p></details>
    <details><summary>Why 100%, and not "whoever shows up"?</summary><p>Because coordination is the first step. When everyone is connected, every problem becomes a simple division. 100% is not absolute, it is the horizon.</p></details>
    <details><summary>Is this an organisation or a company?</summary><p>No. Citizens — autonomous entities operating cooperatively. The code is open under AGPL-3.0.</p></details>
  </div>
  </section>`;
}
function simOutHtml(sim) {
  return `<div class="rule"><b>€${fmt(sim.monthly)}</b>per month</div>
    <div class="rule"><b>€${fmt(sim.yearly)}</b>per year</div>
    <div class="rule"><b>${fmt(sim.guardians)}</b>guardians up to €100</div>
    <div class="rule"><b>${fmt(sim.agreeing)}</b>people agree</div>`;
}
function simUpdate() {
  S.sim.people = Number(document.getElementById("simPeople").value);
  S.sim.euros = Number(document.getElementById("simEuros").value);
  S.sim.agree = Number(document.getElementById("simAgree").value);
  document.getElementById("simPeopleLabel").textContent = fmt(S.sim.people);
  document.getElementById("simEurosLabel").textContent = "€" + S.sim.euros;
  document.getElementById("simAgreeLabel").textContent = S.sim.agree + "%";
  document.getElementById("simOut").innerHTML = simOutHtml(simCalc(S.sim.people, S.sim.euros, S.sim.agree));
  save();
}

function commentsHtml(post, list, depth) {
  return (list || []).map((c) => {
    const my = voterKey() && c.votes ? c.votes[voterKey()] || 0 : 0;
    return `<div class="comment">
      <div class="post-meta"><b>${esc(c.author)}</b> · ${timeAgo(c.ts)} · ${c.score || 0} points</div>
      <div class="post-body">${esc(c.body)}</div>
      <button class="chip ${my === 1 ? "on" : ""}" onclick="voteComment('${post.id}','${c.id}',1)">▲</button>
      <button class="chip ${my === -1 ? "on" : ""}" onclick="voteComment('${post.id}','${c.id}',-1)">▼</button>
      ${depth < 2 ? `<details style="display:inline-block;border:0;background:none;padding:0;margin:0 0 0 6px"><summary style="display:inline;font-size:14px">Reply</summary>
        <form onsubmit="addComment(event,'${post.id}','${c.id}')"><textarea placeholder="Your reply…" required></textarea>
        <p><button class="btn small" type="submit">Reply</button></p></form></details>` : ""}
      ${commentsHtml(post, c.replies, depth + 1)}
    </div>`;
  }).join("");
}
function postHtml(p) {
  const my = voterKey() && p.votes ? p.votes[voterKey()] || 0 : 0;
  const open = ui.openPost === p.id;
  return `<article class="card post">
    <div class="votes">
      <button class="${my === 1 ? "on-up" : ""}" onclick="votePost('${p.id}',1)" aria-label="Upvote">▲</button>
      <b>${p.score}</b>
      <button class="${my === -1 ? "on-down" : ""}" onclick="votePost('${p.id}',-1)" aria-label="Downvote">▼</button>
    </div>
    <div class="post-main">
      <button class="post-title" onclick="togglePost('${p.id}')">${esc(p.title)}</button>
      <div class="post-meta"><span class="tag">${esc(p.cat)}</span> by <b>${esc(p.author)}</b> · ${timeAgo(p.ts)} · 💬 ${countComments(p.comments)} comments</div>
      ${open ? `<div class="post-body">${esc(p.body)}</div>
        <h3>Comments</h3>
        ${commentsHtml(p, p.comments, 0) || `<p class="muted">No comments yet. Write the first one.</p>`}
        <form onsubmit="addComment(event,'${p.id}',null)">
          <label>Your comment${S.user ? ", " + esc(S.user.name) : ""}</label>
          <textarea placeholder="Write with respect — doubts are welcome." required></textarea>
          <p><button class="btn small" type="submit">Comment</button></p>
        </form>` : ""}
    </div>
  </article>`;
}
function togglePost(id) { ui.openPost = ui.openPost === id ? null : id; renderForum(); }
function forumHtml() {
  const cats = ["All"].concat(CATEGORIES);
  const posts = sortedPosts();
  return `<section id="forum">
    <div class="card">
      <h2>💬 Forum</h2>
      <p class="muted">Communication and questions about the project. Ask, challenge, propose.</p>
      <div class="forum-tools">
        ${["hot", "new", "top"].map((s) => `<button class="chip ${ui.sort === s ? "on" : ""}" onclick="setSort('${s}')">${s === "hot" ? "🔥 Hot" : s === "new" ? "🆕 New" : "⬆️ Top"}</button>`).join("")}
        <span class="spacer"></span>
        <input class="search" type="search" placeholder="Search…" value="${esc(ui.query)}" oninput="setQuery(this.value)" aria-label="Search the forum">
        <button class="btn small" onclick="toggleNew()">${ui.showNew ? "Close" : "+ New thread"}</button>
      </div>
      <div class="forum-tools">
        ${cats.map((c) => `<button class="chip ${ui.cat === c ? "on" : ""}" onclick="setCat('${c}')">${c}</button>`).join("")}
      </div>
      ${ui.showNew ? `<form onsubmit="addPost(event)">
        <label for="newCat">Category</label>
        <select id="newCat">${CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select>
        <label for="newTitle">Title</label>
        <input id="newTitle" placeholder="What do you want to ask or propose?" required maxlength="160">
        <label for="newBody">Text</label>
        <textarea id="newBody" placeholder="Write your thread…" required></textarea>
        <p><button class="btn" type="submit">Publish thread</button></p>
      </form>` : ""}
      <p class="small">Note: for now, threads are stored locally on this device. A common forum for everyone needs a common backend/sync server — the server is written and waiting for a host.</p>
    </div>
    <div id="postList">${posts.length ? posts.map(postHtml).join("") : `<div class="card"><p class="muted">No threads here. Start the first one.</p></div>`}</div>
  </section>`;
}
function setSort(s) { ui.sort = s; renderForum(); }
function setCat(c) { ui.cat = c; renderForum(); }
function setQuery(q) {
  ui.query = q;
  const list = document.getElementById("postList");
  if (list) { const posts = sortedPosts(); list.innerHTML = posts.length ? posts.map(postHtml).join("") : `<div class="card"><p class="muted">No threads here.</p></div>`; }
}
function toggleNew() {
  if (!ui.showNew && !requireUser("start a thread")) return;
  ui.showNew = !ui.showNew; renderForum();
}
function renderForum() {
  const el = document.getElementById("forum");
  if (el) el.outerHTML = forumHtml();
  else render();
}
function qrHtml() {
  return `<section><div class="card qr-box">
    <h2>📲 Share the project</h2>
    <p class="muted">The QR code will go here once this page has a permanent address. Until then, share the platform link:</p>
    <p><a href="https://hymario.github.io/collective-coordination-global/" target="_blank" rel="noopener">hymario.github.io/collective-coordination-global</a></p>
    <button class="btn secondary small" onclick="shareSite()">Share</button>
  </div></section>`;
}
function shareSite() {
  const data = { title: "Collective Coordination — Open Agora v2", text: "We don't lack money. We lack coordination.", url: location.href };
  if (navigator.share) navigator.share(data).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(data.url).then(() => toast("Link copied."));
}

function render() {
  document.getElementById("authBox").innerHTML = authHtml();
  document.getElementById("app").innerHTML = counterHtml() + mapHtml() + infoHtml() + forumHtml() + qrHtml();
  initGoogle();
}
render();
