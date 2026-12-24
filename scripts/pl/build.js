// Polen: schrijft site/data-pl.json. Bron: Krajowy Punkt Dostępowy (KPD) GDDKiA, het nationale toegangspunt van de Poolse rijkswegenbeheerder.
// We gebruiken de open JSON-bestanden achter de verkeerskaart https://kpd.gddkia.gov.pl/index.php/en/situations-map (geen account).
// Voorwaarden (https://kpd.gddkia.gov.pl/index.php/en/data-reuse-conditions): bron met volledige naam noemen, datum en tijd van ophalen,
// vermelden dat de gegevens bewerkt zijn en dat GDDKiA daar niet verantwoordelijk voor is. Dat staat in site/i18n.js (pl) en site/app.js.
// Let op: de adressen van deze bestanden staan niet officieel beschreven. Verdwijnen ze, dan is dezelfde informatie na registratie te krijgen
// als DATEX II 3.4: https://kpd.gddkia.gov.pl/index.php/en/technical-specifications
// - vrachtwagenparkings (MOP): 1x per dag naar site/parkings-pl.json; rijverbod > 12 t: uitgerekend in convert.js; plaatsnamen: geo.json (maak-geo.py)
// Mislukt het ophalen, dan blijft de laatste stand staan met zijn oude tijd (de site toont dan dat hij oud is).
const fs = require("fs");
const path = require("path");
const { makeGeoPL, eventsPL, parkingsPL, banPL } = require("./convert.js");
const SITE = path.join(__dirname, "..", "..", "site");
const DEST = path.join(SITE, "data-pl.json"), DEST_PARK = path.join(SITE, "parkings-pl.json");
const BASE = "https://kpd.gddkia.gov.pl/amp/api/waypoints/";
const PARK_MS = 24 * 3600e3;

async function get(name) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(BASE + name + ".json", { signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      if (!Array.isArray(j.response)) throw new Error("onverwacht antwoord");
      return j.response;
    } catch (e) { if (i === 2) throw new Error(name + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(res => setTimeout(res, 2000)); }
  }
}
const iso = t => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");
const write = (f, d) => { fs.writeFileSync(f + ".tmp", JSON.stringify(d)); fs.renameSync(f + ".tmp", f); };

async function updateParkings(now) {
  try { if (now - fs.statSync(DEST_PARK).mtimeMs < PARK_MS) return ""; } catch (e) {}
  const list = parkingsPL(await get("mops"));
  if (list.length < 200) return `parkings: te weinig (${list.length}), oude lijst blijft`;
  write(DEST_PARK, { gen: iso(now), cc: "PL", p: list });
  return list.length + " parkings bijgewerkt";
}

async function run() {
  const now = Date.now(), notes = [];
  const out = { gen: iso(now), static: true, files: [], inc: [], parkings: [], ban: banPL(now), stats: {} };
  let fout = "";
  try {
    const [items, winter] = await Promise.all([get("situations"), get("winterSituations").catch(e => { notes.push(e.message); return []; })]);
    // er staan altijd honderden werkzaamheden in; bijna niets betekent dat er bij de bron iets mis is
    if (items.length < 20) throw new Error("te weinig meldingen (" + items.length + ")");
    const r = eventsPL([...items, ...winter], makeGeoPL(JSON.parse(fs.readFileSync(path.join(__dirname, "geo.json"), "utf8"))), now);
    Object.assign(out, { static: false, files: r.files, inc: r.inc, stats: r.stats });
    notes.unshift(`${r.files.length} files, ${r.inc.length} meldingen`);
    const newest = Math.max(...items.map(x => x.create_date || 0));
    if (now - newest > 3 * 24 * 3600e3) notes.push("LET OP: nieuwste melding is " + Math.round((now - newest) / 864e5) + " dagen oud");
    if (r.stats.unknown.length) notes.push("onbekend soort: " + r.stats.unknown.slice(0, 3).join(" | "));
  } catch (e) { fout = e.message; }
  try { notes.push(await updateParkings(now)); } catch (e) { notes.push("parkings FOUT: " + e.message); }
  if (fout) {
    let old = null;
    try { old = JSON.parse(fs.readFileSync(DEST, "utf8")); } catch (e) {}
    if (old && !old.static) Object.assign(out, { gen: old.gen, static: false, files: old.files, inc: old.inc, stats: old.stats });
  }
  write(DEST, out);
  const msg = notes.filter(Boolean).join(", ");
  if (fout) throw new Error([fout, msg].filter(Boolean).join(", "));
  return msg;
}

if (require.main === module) run().then(m => console.log("PL klaar: " + m)).catch(e => { console.error("PL: " + e.message); process.exit(1); });
module.exports = { run };
