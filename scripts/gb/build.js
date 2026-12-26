// Engeland: schrijft site/data-gb.json. Bron: National Highways (snelwegen en grote A-wegen), "Powered by National Highways' Transport Data Feeds".
//
// HET OPHALEN STAAT STANDAARD UIT. Het begint pas als in /etc/files-vrachtwagens/nationalhighways.env (ander pad: zet NATIONALHIGHWAYS_ENV)
// allebei deze regels staan:
//   NATIONAL_HIGHWAYS_KEY=...    sleutel uit https://developer.data.nationalhighways.co.uk/ (DE SLEUTEL HOORT NIET IN GITHUB)
//   NATIONAL_HIGHWAYS_AAN=ja
// Makkelijkst met deploy/engeland.sh. Uit of zonder sleutel: static: true, de site toont dan alleen de regels en de parkeerplaatsen.
//
// Zuinig ophalen: de bron staat 10 aanvragen per minuut toe, en elke pagina is er een. We halen daarom per ronde hooguit één lijst op
// (hooguit 8 pagina's) en bewaren het resultaat in cache/gb.json. Tussendoor rekenen we met die kopie.
// Valt de bron uit, dan blijft de laatste stand staan met zijn oude tijd, hooguit 3 uur.
const fs = require("fs");
const path = require("path");
const { closuresGB, signsGB, buildGB } = require("./convert.js");
const ROOT = path.join(__dirname, "..", "..");
const DEST = process.env.GB_DEST || path.join(ROOT, "site", "data-gb.json"), CACHE = process.env.GB_CACHE || path.join(ROOT, "cache", "gb.json");
const API = process.env.NATIONALHIGHWAYS_API || "https://api.data.nationalhighways.co.uk";
const MIN = 60e3, H = 60 * MIN, MAX_PAGES = 8, BUDGET = 60e3, KEEP = 3 * H;
// de bron wil tijden in UTC zonder Z erachter
const stamp = t => new Date(t).toISOString().slice(0, 19);
const FEEDS = {
  unplanned: { every: 5 * MIN, path: "/roads/v2.0/closures", ask: now => ({ closureType: "unplanned", startDateTime: stamp(now - 24 * H), endDateTime: stamp(now + H) }), read: closuresGB, root: "situation" },
  signs: { every: 9 * MIN, path: "/dvms/v1.0/vms", ask: () => ({ bBox: "49.8,-6.5,55.9,1.9" }), read: signsGB, root: "vmsControllerStatus" },
  planned: { every: 30 * MIN, path: "/roads/v2.0/closures", ask: now => ({ closureType: "planned", startDateTime: stamp(now - H), endDateTime: stamp(now + H) }), read: closuresGB, root: "situation" }
};

function settings() {
  let s = "";
  try { s = fs.readFileSync(process.env.NATIONALHIGHWAYS_ENV || "/etc/files-vrachtwagens/nationalhighways.env", "utf8"); } catch (e) { if (e.code !== "ENOENT") throw new Error("sleutelbestand niet te lezen (" + e.code + ")"); }
  const get = n => (s.match(new RegExp("^\\s*" + n + "\\s*=\\s*[\"']?([^\"'\\s#]+)", "m")) || [])[1] || "";
  const key = get("NATIONAL_HIGHWAYS_KEY");
  if (key && !/^[\w-]+$/.test(key)) throw new Error("NATIONAL_HIGHWAYS_KEY ziet er niet uit als een sleutel");
  return { key, on: /^(?:ja|1|aan)$/i.test(get("NATIONAL_HIGHWAYS_AAN")) };
}
function write(f, d) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + ".tmp", JSON.stringify(d));
  fs.renameSync(f + ".tmp", f);
}
const fail = (msg, wait) => Object.assign(new Error(msg), { wait });

// alle pagina's van een lijst; het adres van de volgende staat in de header x-next
async function pages(key, feed, now) {
  const out = [], end = Date.now() + BUDGET;
  let url = new URL(API + feed.path + "?" + new URLSearchParams(feed.ask(now)));
  while (url && out.length < MAX_PAGES && Date.now() < end) {
    let r, text;
    try {
      // geen redirect volgen: de sleutel mag nooit naar een andere site
      r = await fetch(url, { headers: { "Ocp-Apim-Subscription-Key": key, "X-Response-MediaType": "application/json", Accept: "application/json", "User-Agent": "files-vrachtwagens" }, redirect: "error", signal: AbortSignal.timeout(20000) });
      text = await r.text();
    } catch (e) { throw fail((e.cause && (e.cause.code || e.cause.message)) || e.message); }
    if (r.status === 401 || r.status === 403) throw fail(`HTTP ${r.status} (sleutel klopt niet, of dit onderdeel zit niet in het abonnement)`, 30 * MIN);
    if (r.status === 429) throw fail("HTTP 429 (te veel aanvragen)", 10 * MIN);
    if (!r.ok) throw fail("HTTP " + r.status);
    if (text.trim()) { try { out.push(JSON.parse(text)); } catch (e) { throw fail("antwoord is geen JSON"); } }
    const next = (r.headers.get("x-next") || "").trim(), was = url.href;
    if (!next) return { out, all: true };
    if (/^https?:|^\//.test(next)) url = new URL(next, API); else { url = new URL(url); url.searchParams.set("pageCursor", next); }
    if (url.origin !== new URL(API).origin || url.href === was) break;
  }
  return { out, all: false };
}

async function run() {
  const now = Date.now(), { key, on } = settings();
  if (!key || !on) {
    fs.rmSync(CACHE, { force: true });               // uitgezet: dan ook geen oude gegevens meer gebruiken
    write(DEST, { gen: stamp(now) + "Z", static: true, files: [], inc: [], parkings: [] });
    return (key ? "ophalen staat uit (NATIONAL_HIGHWAYS_AAN)" : "geen sleutel (nationalhighways.env)") + ", alleen regels en parkeerplaatsen";
  }
  let c = {};
  try { c = JSON.parse(fs.readFileSync(CACHE, "utf8")); } catch (e) {}
  const notes = [];
  let error = null;
  // de lijst die het langst over tijd is; een lijst die nog nooit is opgehaald gaat voor
  const late = n => c[n] ? (now - c[n].tried) / FEEDS[n].every : Infinity;
  const pick = Object.keys(FEEDS).filter(n => !c[n] || now >= c[n].next).sort((a, b) => late(b) === late(a) ? 0 : late(b) - late(a))[0];
  if (pick && now - (c.last || 0) >= MIN && now >= (c.hold || 0)) {
    const f = FEEDS[pick], o = c[pick] || { at: 0, d: [] };
    c.last = now; o.tried = now; o.next = now + f.every - 30e3;
    try {
      const { out, all } = await pages(key, f, now);
      if (!out.some(p => Array.isArray((p.D2Payload || p)[f.root]))) throw fail("leeg of onbekend antwoord");
      o.d = f.read(out); o.at = now;
      notes.push(`${pick}: ${out.length} pagina's` + (all ? "" : " (niet alles opgehaald)"));
    } catch (e) {
      error = new Error(pick + ": " + String(e.message).replaceAll(key, "***"));
      o.next = now + (e.wait || 4 * MIN);
      if (/429/.test(e.message)) c.hold = o.next;    // de grens geldt per sleutel, dus voor alle lijsten
    }
    c[pick] = o;
    write(CACHE, c);
  }
  const live = n => c[n] && now - c[n].at < KEEP ? c[n].d : [];
  // de getoonde tijd is die van de oudste live lijst
  const times = ["unplanned", "signs"].filter(n => c[n] && now - c[n].at < KEEP).map(n => c[n].at);
  const b = buildGB([...live("unplanned"), ...live("planned")], live("signs"), require("./geo.json"), now);
  write(DEST, { gen: stamp(times.length ? Math.min(...times) : now) + "Z", static: !times.length, files: b.files, inc: b.inc, parkings: [], stats: { ...b.stats, noPlace: b.stats.noPlace.slice(0, 20) } });
  if (error) throw error;
  return [`${b.files.length} files, ${b.inc.length} meldingen`, ...notes, b.stats.noPlace.length && "afrit onbekend: " + b.stats.noPlace.slice(0, 3).join(" | ")].filter(Boolean).join(", ");
}

if (require.main === module) run().then(m => console.log("GB klaar: " + m)).catch(e => { console.error("GB: " + e.message); process.exit(1); });
module.exports = { run };
