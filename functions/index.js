const { onValueCreated } = require("firebase-functions/v2/database");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");

admin.initializeApp();

const REGION = "europe-west1";
const INSTANCE = "foreldrechatten-default-rtdb";
const ADMIN_EMAIL = "sigbjorn.lerbrekk@lyse.net";
const SITE = "https://sigbjornlerbrekk-tech.github.io/foreldrechatten/";

async function push(uids, title, body, tag) {
  const tokenMap = {};
  for (const uid of uids) {
    const snap = await admin.database().ref(`tokens/${uid}`).get();
    for (const t of Object.keys(snap.val() || {})) tokenMap[t] = uid;
  }
  const tokens = Object.keys(tokenMap);
  if (!tokens.length) return;
  const res = await admin.messaging().sendEachForMulticast({
    tokens,
    notification: { title, body },
    data: { tag },
    webpush: {
      fcmOptions: { link: SITE },
      notification: { icon: SITE + "icon-192.png", tag },
    },
  });
  const dead = [];
  res.responses.forEach((r, i) => {
    const c = r.error && r.error.code;
    if (c === "messaging/registration-token-not-registered" || c === "messaging/invalid-registration-token" || c === "messaging/invalid-argument") dead.push(tokens[i]);
  });
  await Promise.all(dead.map(t => admin.database().ref(`tokens/${tokenMap[t]}/${t}`).remove()));
}

exports.onChatMessage = onValueCreated({ ref: "/chat/{id}", region: REGION, instance: INSTANCE }, async event => {
  const m = event.data.val();
  if (!m) return;
  const members = (await admin.database().ref("members").get()).val() || {};
  const uids = Object.keys(members).filter(u => members[u].status === "approved" && u !== m.uid);
  await push(uids, "Foreldrechatten", `${m.name}: ${String(m.text).slice(0, 140)}`, "chat");
});

exports.onNewMember = onValueCreated({ ref: "/members/{uid}", region: REGION, instance: INSTANCE }, async event => {
  const m = event.data.val();
  if (!m || m.status !== "pending") return;
  const members = (await admin.database().ref("members").get()).val() || {};
  const admins = Object.keys(members).filter(u => String(members[u].email).toLowerCase() === ADMIN_EMAIL);
  await push(admins, "Ny forespørsel", `${m.name} (${m.email}) ber om tilgang`, "member");
});

// ---- Kampvarsler (start og slutt) for gruppene der Nærbø spiller ----
const CUP_API = "https://norden-cup.se/rest/results_api/call";
const CUP_TID = 76037575, CUP_CAT = 76037774, CUP_TEAM_ID = 81287393;
const CUP_TEAM = /n[æe]rb[øo]/i;
const CUP_Q = `Category({categoryId:${CUP_CAT},tournamentId:${CUP_TID}}){stages:[{name:{},divisions:[{matches:[{home:{},away:{},result:{},arena:{}}]}]}]}`;
const first = v => (v && typeof v === "object" ? Object.values(v).find(x => typeof x === "string") || "" : v || "");

function resolveCup(json) {
  const R = json.responses;
  const get = x => { for (let i = 0; x && typeof x === "object" && x.href && i < 10; i++) x = R[x.href]?.entity; return x; };
  const root = get({ href: `Category({categoryId:${CUP_CAT},tournamentId:${CUP_TID}})` });
  const divs = [];
  for (const sRef of get(root.stages) || []) {
    const st = get(sRef); if (!st) continue;
    for (const dRef of get(st.divisions) || []) {
      const d = get(dRef); if (!d) continue;
      const matches = (get(d.matches) || []).map(get).filter(Boolean).map(m => {
        const h = get(m.home) || {}, a = get(m.away) || {}, r = get(m.result) || {}, ar = get(m.arena) || {};
        return { id: m.id, start: m.start, live: !!(m.live || r.live), fin: !!(m.finished || r.finished), h: first(h.name), a: first(a.name), hid: h.id, aid: a.id, hg: r.homeGoals || 0, ag: r.awayGoals || 0, arena: first(ar.completeName) };
      });
      divs.push({ name: first(d.name), matches });
    }
  }
  return divs;
}

const isNb = m => m.hid === CUP_TEAM_ID || m.aid === CUP_TEAM_ID || CUP_TEAM.test(m.h + " " + m.a);

exports.matchAlerts = onSchedule({ schedule: "every 2 minutes", region: REGION, timeZone: "Europe/Oslo" }, async () => {
  const now = Date.now();
  if (now < Date.UTC(2026, 11, 23) || now > Date.UTC(2027, 0, 3)) return;
  const url = `${CUP_API}?call=${encodeURIComponent(CUP_Q)}&lang=sv&tournamentId=${CUP_TID}`;
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const divs = resolveCup(await r.json()).filter(d => d.matches.some(isNb));

  const db = admin.database();
  const state = (await db.ref("notified").get()).val() || {};
  const members = (await db.ref("members").get()).val() || {};
  const prefs = (await db.ref("prefs").get()).val() || {};
  const approved = Object.keys(members).filter(u => members[u].status === "approved");
  const want = (nb) => approved.filter(u => { const p = prefs[u] || "all"; return p === "all" || (p === "nb" && nb); });

  for (const d of divs) for (const m of d.matches) {
    const started = m.live || m.fin || m.hg + m.ag > 0;
    const prev = state[m.id];
    const cur = { s: started, f: m.fin };
    if (!prev) {
      // første gang vi ser kampen: ikke varsle om ting som allerede har skjedd
      await db.ref(`notified/${m.id}`).set(cur);
      continue;
    }
    const nb = isNb(m);
    const where = m.arena ? ` · ${m.arena}` : "";
    if (cur.f && !prev.f) {
      await push(want(nb), "🏁 Kamp ferdig", `${m.h} ${m.hg}–${m.ag} ${m.a} (${d.name})`, `m${m.id}-f`);
    } else if (cur.s && !prev.s && !cur.f) {
      await push(want(nb), "🤾 Kamp startet", `${m.h} – ${m.a} (${d.name})${where}`, `m${m.id}-s`);
    }
    if (cur.s !== prev.s || cur.f !== prev.f) await db.ref(`notified/${m.id}`).set({ s: cur.s || prev.s, f: cur.f || prev.f });
  }
});
