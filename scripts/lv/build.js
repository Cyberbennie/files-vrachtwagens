// Letland: schrijft site/data-lv.json. Bron: VSIA Latvijas Valsts ceļi (LVC, de Letse wegbeheerder) via het Letse nationale toegangspunt
// https://www.transportdata.gov.lv/ (licentie CC0). Daar is een gratis account voor nodig (soort: data recipient, alleen e-mailadres en wachtwoord).
// Per dataset klik je op Subscribe; elke dataset krijgt een EIGEN sleutel (later terug te vinden onder My subscriptions).
//
// DE SLEUTELS STAAN NIET IN GITHUB. Ze staan in een apart bestand op de server (alleen leesbaar voor root en de gebruiker files),
// makkelijkst met deploy/letland.sh:   /etc/files-vrachtwagens/transportdata-lv.env   (ander pad: zet TRANSPORTDATA_LV_ENV)
//   LV_KEY_7300=...   (de nummers staan hieronder bij FEEDS)
// Wat er is, gebruiken we; zonder sleutels komt er een leeg bestand met static: true en toont de site alleen de regels en de parkeerplaatsen.
//
// Zuinig ophalen: per dataset geldt een downloadlimiet waarvan de hoogte nergens staat. We halen elke lijst om de 10 minuten op (beperkingen elk uur)
// en rekenen tussendoor met de kopie in cache/lv.json. Bij "limiet bereikt" wachten we een uur. Een kopie gebruiken we hooguit 3 uur.
// De vrachtwagenparkings staan vast in site/parkings-lv.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const { situationsLV, restrictionsLV, buildLV } = require("./convert.js");
const ROOT = path.join(__dirname, "..", "..");
const DEST = process.env.LV_DEST || path.join(ROOT, "site", "data-lv.json"), CACHE = process.env.LV_CACHE || path.join(ROOT, "cache", "lv.json");
const API = process.env.TRANSPORTDATA_LV_API || "https://www.transportdata.gov.lv/api/v1/get/file/download-file";
const MIN = 60e3, H = 60 * MIN, KEEP = 3 * H;
const xml = { every: 10 * MIN, read: t => situationsLV(t) };
const FEEDS = {
  7300: { ...xml, name: "afsluitingen" },
  126: { ...xml, name: "ongevallen" },
  20: { ...xml, name: "blokkades" },
  7301: { ...xml, name: "rijstroken dicht" },
  7299: { ...xml, name: "obstakels" },
  17977: { ...xml, name: "werk" },
  44751: { every: H, name: "beperkingen", format: "geojson", read: (t, notes) => { const r = restrictionsLV(JSON.parse(t)); if (r.unknown.length) notes.push("onbekende beperking: " + [...new Set(r.unknown)].slice(0, 4).join(" | ")); return r.list; } }
};
// zonder deze lijsten weten we niet of er iets aan de hand is op de weg
const MAIN = ["7300", "126", "20"];

function keys() {
  let s = "";
  try { s = fs.readFileSync(process.env.TRANSPORTDATA_LV_ENV || "/etc/files-vrachtwagens/transportdata-lv.env", "utf8"); } catch (e) { if (e.code !== "ENOENT") throw new Error("sleutelbestand niet te lezen (" + e.code + ")"); }
  const out = {};
  for (const id in FEEDS) {
    const k = (s.match(new RegExp("^[ \\t]*LV_KEY_" + id + "[ \\t]*=[ \\t]*[\"']?([^\"'\\s#]+)", "m")) || [])[1];
    if (k && !/^[\w.~+/=-]+$/.test(k)) throw new Error("LV_KEY_" + id + " ziet er niet uit als een sleutel");
    if (k) out[id] = k;
  }
  return out;
}
function write(f, d) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + ".tmp", JSON.stringify(d));
  fs.renameSync(f + ".tmp", f);
}
const iso = t => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");

async function get(id, key) {
  const fail = (msg, wait) => Object.assign(new Error(msg), { wait });
  let r, t;
  try {
    // geen redirect volgen: de sleutel mag nooit naar een andere site
    r = await fetch(API, { method: "POST", redirect: "error", headers: { "x-api-key": key, "Content-Type": "application/json", "User-Agent": "files-vrachtwagens" }, body: JSON.stringify({ file_id: +id, ...(FEEDS[id].format ? { format: FEEDS[id].format } : {}) }), signal: AbortSignal.timeout(40000) });
    t = await r.text();
  } catch (e) { throw fail((e.cause && (e.cause.code || e.cause.message)) || e.message); }
  if (r.status === 429) throw fail("HTTP 429 (downloadlimiet bereikt)", H);
  if (r.status === 401 || r.status === 403) throw fail(`HTTP ${r.status} (sleutel klopt niet of het abonnement is verlopen)`, 30 * MIN);
  if (!r.ok) throw fail("HTTP " + r.status + (/api.?key/i.test(t) ? " (sleutel klopt niet)" : ""), 20 * MIN);
  return r.status === 204 ? "" : t;
}

async function run() {
  const now = Date.now(), k = keys(), ids = Object.keys(k), notes = [], errors = [];
  if (!ids.length) {
    fs.rmSync(CACHE, { force: true });
    write(DEST, { gen: iso(now), static: true, files: [], inc: [], parkings: [] });
    return "geen sleutels (transportdata-lv.env), alleen regels en parkeerplaatsen";
  }
  let c = {};
  try { c = JSON.parse(fs.readFileSync(CACHE, "utf8")) || {}; } catch (e) {}
  for (const id in c) if (!k[id]) delete c[id];
  await Promise.all(ids.filter(id => !c[id] || now >= c[id].next).map(async id => {
    const f = FEEDS[id], o = c[id] = c[id] || { at: 0, d: [] };
    // een halve minuut speling, anders schuift het ophalen elke keer een ronde op
    o.next = now + f.every - 30e3;
    try { const t = await get(id, k[id]); o.d = t.trim() ? f.read(t, notes) : []; o.at = now; }
    catch (e) { o.next = now + (e.wait || 5 * MIN); errors.push(`${f.name} (${id}): ` + String(e.message).replaceAll(k[id], "***")); }
  }));
  write(CACHE, c);
  const live = ids.filter(id => c[id].at && now - c[id].at < KEEP), main = live.filter(id => MAIN.includes(id));
  const b = buildLV(live.flatMap(id => c[id].d), require("./km.json"), require("./plaatsen.json"), now);
  // de getoonde tijd is die van de oudste hoofdlijst; zonder hoofdlijst zijn er geen live meldingen te beloven
  write(DEST, { gen: iso(main.length ? Math.min(...main.map(id => c[id].at)) : now), static: !main.length, files: [], inc: main.length ? b.inc : [], parkings: [], stats: { ...b.stats, unknown: b.stats.unknown.slice(0, 20) } });
  const missing = MAIN.filter(id => !k[id]);
  if (missing.length) notes.push("geen sleutel voor " + missing.map(id => FEEDS[id].name).join(", "));
  if (b.stats.unknown.length) notes.push("onbekend soort: " + [...new Set(b.stats.unknown)].slice(0, 3).join(" | "));
  if (errors.length) throw new Error([...errors, `op de site: ${main.length ? b.inc.length : 0} meldingen`, ...notes].join(", "));
  return [`${main.length ? b.inc.length : 0} meldingen uit ${live.length} lijsten`, ...notes].join(", ");
}

if (require.main === module) run().then(m => console.log("LV klaar: " + m)).catch(e => { console.error("LV: " + e.message); process.exit(1); });
module.exports = { run };
