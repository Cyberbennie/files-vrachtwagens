// Estland: schrijft site/data-ee.json. Bron: Transpordiamet (de Estse wegbeheerder) via de DATEX II-poort van Smart Road / Tark Tee:
//   uitleg https://tarktee.ee/#/en/datex   aanmelden https://tarktee.ee/#/en/datex-registration   voorwaarden https://tarktee.ee/#/en/terms
// Gratis. Een medewerker keurt de aanvraag goed; daarna werkt één sleutel voor alle lijsten. Een link naar de dienst en Transpordiamet is verplicht.
//
// DE SLEUTEL STAAT NIET IN GITHUB, en delen mag niet van de voorwaarden. Hij staat in een apart bestand op de server
// (alleen leesbaar voor root en de gebruiker files), makkelijkst met deploy/estland.sh:   /etc/files-vrachtwagens/tarktee-ee.env   (ander pad: zet TARKTEE_EE_ENV)
//   EE_KEY=...
// Zonder sleutel komt er een leeg bestand met static: true en toont de site alleen de regels en de parkeerplaatsen.
//
// Zuinig ophalen: er staat geen limiet in de voorwaarden, wel dat onredelijk gebruik geweigerd kan worden. Daarom elke lijst om de 5 of 10 minuten,
// en tussendoor rekenen we met de kopie in cache/ee.json. Een kopie gebruiken we hooguit 3 uur.
// De vrachtwagenparkings staan vast in site/parkings-ee.json (gemaakt met maak-parkings.py); met een sleutel komen nieuwe parkings van de lijst van
// Transpordiamet er vanzelf bij (één keer per dag opgehaald).
const fs = require("fs");
const path = require("path");
const { situationsEE, srtiEE, parkingsEE, buildEE } = require("./convert.js");
const ROOT = path.join(__dirname, "..", "..");
const DEST = process.env.EE_DEST || path.join(ROOT, "site", "data-ee.json"), CACHE = process.env.EE_CACHE || path.join(ROOT, "cache", "ee.json");
const API = process.env.TARKTEE_EE_API || "https://tarktee.ee/api/v1/datex/";
const MIN = 60e3, H = 60 * MIN, KEEP = 3 * H;
const srti = { every: 5 * MIN, read: t => srtiEE(JSON.parse(t)) };
const FEEDS = {
  restrictions: { every: 10 * MIN, name: "beperkingen", read: situationsEE },
  "srti/unprotectedAccident": { ...srti, name: "ongevallen" },
  "srti/unmanagedBlockage": { ...srti, name: "blokkades" },
  "srti/animalObstacle": { ...srti, name: "obstakels" },
  "srti/temporarySlipperyRoad": { ...srti, every: 10 * MIN, name: "gladheid" },
  "srti/reducedVisibility": { ...srti, every: 10 * MIN, name: "slecht zicht" },
  "srti/exceptionalWeather": { ...srti, every: 10 * MIN, name: "extreem weer" },
  truckParkingSites: { every: 24 * H, keep: 7 * 24 * H, name: "parkings", read: parkingsEE }
};
// zonder deze lijst weten we niet of er iets aan de hand is op de weg
const MAIN = "restrictions", PARKING = "truckParkingSites";
// alleen parkings die nog niet in de vaste lijst staan
const near = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540) < 700;
const newParkings = l => { const fixed = JSON.parse(fs.readFileSync(path.join(ROOT, "site", "parkings-ee.json"), "utf8")).p; return l.filter(k => !fixed.some(f => near(f, k.p))); };

function key() {
  let s = "";
  try { s = fs.readFileSync(process.env.TARKTEE_EE_ENV || "/etc/files-vrachtwagens/tarktee-ee.env", "utf8"); } catch (e) { if (e.code !== "ENOENT") throw new Error("sleutelbestand niet te lezen (" + e.code + ")"); }
  const k = (s.match(/^[ \t]*EE_KEY[ \t]*=[ \t]*["']?([^"'\s#]+)/m) || [])[1] || "";
  if (k && !/^[\w.~+/=-]+$/.test(k)) throw new Error("EE_KEY ziet er niet uit als een sleutel");
  return k;
}
function write(f, d) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + ".tmp", JSON.stringify(d));
  fs.renameSync(f + ".tmp", f);
}
const iso = t => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");

async function get(id, k) {
  const fail = (msg, wait) => Object.assign(new Error(msg), { wait });
  let r, t;
  try {
    // geen redirect volgen: de sleutel mag nooit naar een andere site
    r = await fetch(API + id, { redirect: "error", headers: { "X-DATEX-API-KEY": k, "User-Agent": "files-vrachtwagens" }, signal: AbortSignal.timeout(40000) });
    t = await r.text();
  } catch (e) { throw fail((e.cause && (e.cause.code || e.cause.message)) || e.message); }
  if (r.status === 429) throw fail("HTTP 429 (te vaak opgehaald)", H);
  if (r.status === 401 || r.status === 403) throw fail(`HTTP ${r.status} (sleutel klopt niet of is nog niet goedgekeurd)`, 30 * MIN);
  if (!r.ok) throw fail("HTTP " + r.status, 20 * MIN);
  return r.status === 204 ? "" : t;
}

async function run() {
  const now = Date.now(), k = key(), notes = [], errors = [];
  if (!k) {
    fs.rmSync(CACHE, { force: true });
    write(DEST, { gen: iso(now), static: true, files: [], inc: [], parkings: [] });
    return "geen sleutel (tarktee-ee.env), alleen regels en parkeerplaatsen";
  }
  let c = {};
  try { c = JSON.parse(fs.readFileSync(CACHE, "utf8")) || {}; } catch (e) {}
  for (const id in c) if (!FEEDS[id]) delete c[id];
  const ids = Object.keys(FEEDS);
  await Promise.all(ids.filter(id => !c[id] || now >= c[id].next).map(async id => {
    const f = FEEDS[id], o = c[id] = c[id] || { at: 0, d: [] };
    // een halve minuut speling, anders schuift het ophalen elke keer een ronde op
    o.next = now + f.every - 30e3;
    try { const t = await get(id, k); o.d = t.trim() ? f.read(t) : []; o.at = now; }
    catch (e) { o.next = now + (e.wait || 5 * MIN); errors.push(`${f.name} (${id}): ` + String(e.message).replaceAll(k, "***")); }
  }));
  write(CACHE, c);
  const live = ids.filter(id => c[id].at && now - c[id].at < (FEEDS[id].keep || KEEP)), main = live.includes(MAIN);
  const b = buildEE(live.filter(id => id !== PARKING).flatMap(id => c[id].d), require("./plaatsen.json"), now), unknown = [...new Set(b.stats.unknown)];
  // de getoonde tijd is die van de lijst met beperkingen; zonder die lijst zijn er geen live meldingen te beloven
  write(DEST, { gen: iso(main ? c[MAIN].at : now), static: !main, files: [], inc: main ? b.inc : [], parkings: live.includes(PARKING) ? newParkings(c[PARKING].d) : [], stats: { ...b.stats, unknown: unknown.slice(0, 20) } });
  if (unknown.length) notes.push("onbekend: " + unknown.slice(0, 4).join(" | "));
  if (errors.length) throw new Error([...errors, `op de site: ${main ? b.inc.length : 0} meldingen`, ...notes].join(", "));
  return [`${b.inc.length} meldingen uit ${live.length} lijsten`, ...notes].join(", ");
}

if (require.main === module) run().then(m => console.log("EE klaar: " + m)).catch(e => { console.error("EE: " + e.message); process.exit(1); });
module.exports = { run };
