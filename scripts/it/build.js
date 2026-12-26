// Italië: schrijft site/data-it.json. Bron: CCISS (ministerie van Infrastructuur en Transport), het nationale toegangspunt.
// - meldingen: de open nieuwsfeed https://www.cciss.it/rss (geen account), elke ronde. De feed geeft alleen de nieuwste 100
//   berichten, daarom houden we de stand bij in cache/it-meldingen.json (zie mergeIT in convert.js).
// - vrachtwagenparkings: de Excel-lijst van CCISS (EU-verordening 885/2013), 1x per maand opgehaald.
//   Komt er een nieuwe lijst, pas dan PARK_URL aan (link staat op https://www.cciss.it/web/cciss/-/test-avviso).
// - rijverbod > 7,5 t: uit het jaarlijkse besluit (BAN_DAYS in convert.js), daarvoor wordt niets opgehaald.
// - plaatsen: geo.json (OpenStreetMap via Overture Maps, gemaakt met maak-geo.py).
const fs = require("fs");
const path = require("path");
const { parseIT, mergeIT, makeGeoIT, eventsIT, parkingsIT, banIT } = require("./convert.js");
const { xlsxSheets } = require("../xlsx.js");
const { metCodes } = require("../codes.js");
const ROOT = path.join(__dirname, "..", "..");
const DEST = path.join(ROOT, "site", "data-it.json");
const CACHE = path.join(ROOT, "cache");
const RSS = "https://www.cciss.it/rss";
const PARK_URL = "https://www.cciss.it/documents/20926/25539/PARCHEGGI+SICURI+XLSX+24.05.2024/f2c9db48-0918-4bbc-9607-ff4e2978d7ef";
const DAY = 24 * 3600e3;

const why = e => (e.cause && (e.cause.code || e.cause.message)) || e.message;
const age = f => { try { return Date.now() - fs.statSync(path.join(CACHE, f)).mtimeMs; } catch (e) { return Infinity; } };
const load = f => { try { return JSON.parse(fs.readFileSync(path.join(CACHE, f), "utf8")); } catch (e) { return null; } };
const save = (f, d) => { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(path.join(CACHE, f + ".tmp"), JSON.stringify(d)); fs.renameSync(path.join(CACHE, f + ".tmp"), path.join(CACHE, f)); };
async function download(url) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { if (i === 3) throw e; await new Promise(res => setTimeout(res, 2000 * i)); }
  }
}

const xlsxRows = b => xlsxSheets(b)[0] || [];   // alleen het eerste werkblad

async function run() {
  const now = Date.now(), notes = [];
  const geo = makeGeoIT(JSON.parse(fs.readFileSync(path.join(__dirname, "geo.json"), "utf8")));
  const out = { gen: isoNow(now), static: true, files: [], inc: [], parkings: [], ban: banIT(now), stats: {} };
  let fout = "";
  try {
    const items = parseIT((await download(RSS)).toString("utf8"));
    if (!items.length) throw new Error("geen berichten in de feed");
    if (now - Math.max(...items.map(i => i.pub)) > 3 * 3600e3) throw new Error("feed staat al meer dan 3 uur stil");
    const st = mergeIT(load("it-meldingen.json"), items, now);
    save("it-meldingen.json", st);
    const r = eventsIT(st, geo, now);
    Object.assign(out, { static: false, files: r.files, inc: r.inc, stats: r.stats });
    notes.push(`${r.files.length} files`, `${r.inc.length} meldingen (${st.length} berichten, ${r.stats.noLocation} zonder plaats)`);
  } catch (e) { fout = "CCISS: " + why(e); }

  if (age("it-parkings.json") > 30 * DAY && age("it-parkings.fout") > DAY / 4) {
    try {
      const p = parkingsIT(xlsxRows(await download(PARK_URL)), geo);
      if (p.list.length < 50) throw new Error("te weinig (" + p.list.length + ")");
      save("it-parkings.json", p.list);
    } catch (e) { save("it-parkings.fout", 1); notes.push("parkings: " + why(e)); }
  }
  out.parkings = load("it-parkings.json") || [];
  notes.push(out.parkings.length + " parkings");
  if (Date.parse(out.ban.last) - now < 14 * DAY) notes.push("LET OP: rijverbod-kalender loopt bijna af, BAN_DAYS in scripts/it/convert.js bijwerken");
  // live mislukt: vorige files en meldingen laten staan met hun oude tijd (de site toont dan dat ze oud zijn)
  if (fout) {
    let old = null;
    try { old = JSON.parse(fs.readFileSync(DEST, "utf8")); } catch (e) {}
    if (old && !old.static) Object.assign(out, { gen: old.gen, static: false, files: old.files, inc: old.inc, stats: old.stats });
  }
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(metCodes(out)));
  fs.renameSync(DEST + ".tmp", DEST);
  if (fout) throw new Error([fout, ...notes].join(", "));
  return notes.join(", ");
}
const isoNow = t => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");

if (require.main === module) run().then(m => console.log("IT klaar: " + m)).catch(e => { console.error("IT: " + e.message); process.exit(1); });
module.exports = { run, xlsxRows };
