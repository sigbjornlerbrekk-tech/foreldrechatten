const fs = require("fs");
const CUP_API = "https://norden-cup.se/rest/results_api/call";
const CUP_TID = 76037575, CUP_CAT = 76037774;
const CUP_Q = `Category({categoryId:${CUP_CAT},tournamentId:${CUP_TID}}){stages:[{name:{},divisions:[{matches:[{home:{},away:{},result:{},arena:{}}]}]}]}`;
const first = v => (v && typeof v === "object" ? Object.values(v).find(x => typeof x === "string") || "" : v || "");

function resolveCup(json) {
  const R = json.responses;
  const get = x => { for (let i = 0; x && typeof x === "object" && x.href && i < 10; i++) x = R[x.href]?.entity; return x; };
  const root = get({ href: `Category({categoryId:${CUP_CAT},tournamentId:${CUP_TID}})` });
  const stages = get(root.stages) || [];
  const divs = [];
  for (const sRef of stages) {
    const st = get(sRef); if (!st) continue;
    for (const dRef of get(st.divisions) || []) {
      const d = get(dRef); if (!d) continue;
      const matches = (get(d.matches) || []).map(get).filter(Boolean).map(m => {
        const h = get(m.home) || {}, a = get(m.away) || {}, r = get(m.result) || {}, ar = get(m.arena) || {};
        return {
          id: m.id, start: m.start, live: !!(m.live || r.live), fin: !!(m.finished || r.finished),
          h: first(h.name), a: first(a.name), hid: h.id, aid: a.id,
          hg: r.homeGoals, ag: r.awayGoals, arena: first(ar.completeName),
        };
      }).sort((x, y) => x.start - y.start);
      divs.push({ id: d.id, name: first(d.name), type: d.__typename, matches });
    }
  }
  return divs;
}


const SOLID = "https://solidsport.com/api/play_v1/search/";

// Direktesendingene hos handbollplay.se (Solidsport) har målene før arrangørens resultatsystem
async function fetchLive() {
  const out = new Map();
  for (const [ep, q] of [["past_streams", "Flickor 14 Elit A"], ["past_streams", "Nærbø"], ["upcoming_streams", "Nærbø"]]) {
    try {
      const r = await fetch(`${SOLID}${ep}?query=${encodeURIComponent(q)}&per_page=100`, { headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) continue;
      for (const x of await r.json()) {
        if (!/Norden Cup 2026/.test(x.description || "") || !/Flickor 14 Elit A/.test(x.description || "")) continue;
        const [h, a] = String(x.title).split(" - ");
        if (!h || !a || x.home_score == null) continue;
        out.set(x.ident, { h, a, start: x.start_at * 1000, hg: x.home_score, ag: x.away_score, live: !!x.is_live, fin: !x.is_live && x.start_at * 1000 < Date.now() });
      }
    } catch (e) { console.error("live", q, e.message); }
  }
  return [...out.values()];
}

(async () => {
  fs.mkdirSync("data", { recursive: true });
  const live = await fetchLive();
  const oldLive = fs.existsSync("data/live.json") ? JSON.parse(fs.readFileSync("data/live.json")) : null;
  if (live.length && JSON.stringify(oldLive?.matches) !== JSON.stringify(live)) fs.writeFileSync("data/live.json", JSON.stringify({ at: Date.now(), matches: live }));
  const url = `${CUP_API}?call=${encodeURIComponent(CUP_Q)}&lang=sv&tournamentId=${CUP_TID}`;
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const divs = resolveCup(await r.json());
  const old = fs.existsSync("data/results.json") ? JSON.parse(fs.readFileSync("data/results.json")) : null;
  if (old && JSON.stringify(old.divs) === JSON.stringify(divs)) return;
  fs.writeFileSync("data/results.json", JSON.stringify({ at: Date.now(), divs }));
})().catch(e => { console.error(e); process.exit(1); });
