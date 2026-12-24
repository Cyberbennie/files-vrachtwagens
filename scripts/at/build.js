// Oostenrijk: schrijft site/data-at.json.
// - Altijd: rijverbod (uit de wet) en doseerdagen Kufstein (lijst in convert.js); daarvoor wordt niets opgehaald.
// - Live, als de sleutels van ASFINAG op de server staan: files, ongevallen en afsluitingen op de snelwegen (elke ronde),
//   wegwerkzaamheden met afsluitingen (bestand van ~12 MB, hooguit elke 10 minuten opgehaald) en vrachtwagenparkings (1x per dag).
//
// DE SLEUTELS STAAN NIET IN GITHUB. Ze staan in een apart bestand op de server (alleen leesbaar voor root en de gebruiker files):
//   /etc/files-vrachtwagens/asfinag.env   (ander pad: zet ASFINAG_ENV)
// met per regel NAAM=sleutel (of de hele URL uit het portaal):
//   ASFINAG_UNPLANNED=...   Verkehrsmeldungen zu ungeplanten und sicherheitsrelevanten Ereignissen
//   ASFINAG_PLANNED=...     Verkehrsmeldungen zu geplanten Ereignissen
//   ASFINAG_PARKING=...     Rest-, Commuting and Truck Parking Areas (tabblad static)
//   ASFINAG_PARKING_DYN=... zelfde dataset, tabblad dynamic (live bezetting, elke ronde opgehaald, ~60 kB)
// Ontbreekt het bestand, dan toont de site voor Oostenrijk alleen de rijverboden.
const fs = require("fs");
const path = require("path");
const { computeAT } = require("./convert.js");
const { computeLive, parkingsAT, parkingStatusAT } = require("./live.js");
const { metCodes } = require("../codes.js");
const ROOT = path.join(__dirname, "..", "..");
const DEST = path.join(ROOT, "site", "data-at.json");
const CACHE = path.join(ROOT, "cache");
const PLANNED = path.join(CACHE, "at-gepland.xml");
const PARKS = path.join(CACHE, "at-parkings.json");
const PLANNED_MS = 10 * 60 * 1000, PARK_MS = 24 * 3600 * 1000;
const BASE = "https://content.asfinag.at/services/resource/";

function keys() {
  const f = process.env.ASFINAG_ENV || "/etc/files-vrachtwagens/asfinag.env";
  const k = {};
  try {
    for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*(ASFINAG_\w+)\s*=\s*["']?([^"'\s#]+)/);
      if (m) k[m[1]] = m[2];
    }
  } catch (e) {}
  for (const n of ["ASFINAG_UNPLANNED", "ASFINAG_PLANNED", "ASFINAG_PARKING", "ASFINAG_PARKING_DYN"]) if (process.env[n]) k[n] = process.env[n];
  // een sleutel of de hele URL uit het portaal
  for (const n in k) if (!/^https?:/.test(k[n])) k[n] = BASE + k[n];
  return k;
}
// in foutmeldingen nooit de sleutel laten zien
const hide = s => String(s).replace(/resource\/[0-9a-f]{8,}/gi, "resource/***");

async function get(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const t = await r.text();
      if (!/d2LogicalModel/.test(t)) throw new Error("geen DATEX II (" + t.slice(0, 60).replace(/\s+/g, " ") + ")");
      return t;
    } catch (e) { if (i === 3) throw new Error(hide(url) + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(res => setTimeout(res, 3000 * i)); }
  }
}
const age = f => { try { return Date.now() - fs.statSync(f).mtimeMs; } catch (e) { return Infinity; } };
const save = (f, s) => { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(f + ".tmp", s); fs.renameSync(f + ".tmp", f); };

async function run() {
  const out = computeAT();
  const k = keys();
  const notes = [];
  if (k.ASFINAG_UNPLANNED) {
    const xu = await get(k.ASFINAG_UNPLANNED);
    let xp = "";
    if (k.ASFINAG_PLANNED) {
      if (age(PLANNED) > PLANNED_MS) {
        try { save(PLANNED, await get(k.ASFINAG_PLANNED)); } catch (e) { notes.push("werken: " + e.message); }
      }
      try { xp = fs.readFileSync(PLANNED, "utf8"); } catch (e) {}
    }
    const live = computeLive(xu, xp);
    out.static = false;
    out.files = live.files;
    out.inc = out.inc.concat(live.inc);
    out.stats.live = live.stats;
    notes.unshift(`${live.files.length} files, ${live.inc.length} meldingen` + (xp ? "" : " (zonder werken)"));
  } else notes.push("geen ASFINAG-sleutels: alleen rijverboden");
  if (k.ASFINAG_PARKING) {
    if (age(PARKS) > PARK_MS) {
      try { const p = parkingsAT(await get(k.ASFINAG_PARKING)); if (p.length > 50) save(PARKS, JSON.stringify(p)); else notes.push("parkings: te weinig (" + p.length + ")"); }
      catch (e) { notes.push("parkings: " + e.message); }
    }
    try { out.parkings = JSON.parse(fs.readFileSync(PARKS, "utf8")); notes.push(out.parkings.length + " parkings"); } catch (e) {}
    // live bezetting erbij (mislukt dit, dan blijven de parkings zonder bezetting staan)
    if (k.ASFINAG_PARKING_DYN && out.parkings) {
      try {
        const st = parkingStatusAT(await get(k.ASFINAG_PARKING_DYN));
        let n = 0, vol = 0;
        for (const pk of out.parkings) {
          const s = st[pk.id];
          // oude meting (> 2 uur) niet tonen
          if (!s || !s.t || Date.now() - Date.parse(s.t) > 2 * 3600e3) continue;
          pk.live = { free: s.free, full: s.full, closed: s.closed, t: s.t };
          n++; if (s.full) vol++;
        }
        notes.push(`bezetting ${n} parkings (${vol} vol)`);
      } catch (e) { notes.push("bezetting: " + e.message); }
    }
  }
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(metCodes(out)));
  fs.renameSync(DEST + ".tmp", DEST);
  if (out.dose) notes.push("volgende doseerdag " + out.dose.st.slice(0, 10));
  else notes.push("GEEN doseerdagen meer bekend (kalender Land Tirol bijwerken in scripts/at/convert.js)");
  if (Date.parse(out.stats.lastDose) - Date.now() < 30 * 864e5) notes.push("LET OP: doseerkalender loopt af, bijwerken");
  return notes.join(", ");
}

if (require.main === module) run().then(m => console.log("AT klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
