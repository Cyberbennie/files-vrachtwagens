// Luxemburg: schrijft site/data-lu.json. Alles komt van CITA (Administration des ponts et chaussées) via data.public.lu,
// open data onder CC0, zonder account. Wordt elke ronde (2 min) gedraaid vanuit scripts/build.js.
// - meldingen: situationrecord36 (DATEX II v3.6, ververst elke minuut)
// - files: berekend uit de snelheid per meetpunt (trafficstatus_a1, _a3, _a4, _a6, _a7, _a13, _b40)
// - vrachtwagenparkings: parking_static.xml (1x per dag) + live bezetting parking_dynamic.xml (elke ronde)
// - rijverbod > 7,5 t: uit de wet (convert.js), daarvoor wordt niets opgehaald
// Lukt één onderdeel niet, dan komt de rest toch op de site (behalve als de meldingen én de meetpunten mislukken).
const fs = require("fs");
const path = require("path");
const { eventsLU, filesLU, parkingsLU, parkingStatusLU, banLU } = require("./convert.js");
const { metCodes } = require("../codes.js");
const ROOT = path.join(__dirname, "..", "..");
const DEST = path.join(ROOT, "site", "data-lu.json");
const CACHE = path.join(ROOT, "cache");
const PARKS = path.join(CACHE, "lu-parkings.json");
const PARK_MS = 24 * 3600 * 1000;
const BASE = "https://cita.lu/info_trafic/datex/";
const ROADS = ["a1", "a3", "a4", "a6", "a7", "a13", "b40"];

async function get(url, check) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const t = await r.text();
      if (!check.test(t)) throw new Error("onverwacht antwoord (" + t.slice(0, 60).replace(/\s+/g, " ") + ")");
      return t;
    } catch (e) { if (i === 3) throw new Error(url.replace(BASE, "") + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(res => setTimeout(res, 2000 * i)); }
  }
}
const age = f => { try { return Date.now() - fs.statSync(f).mtimeMs; } catch (e) { return Infinity; } };

async function run() {
  const now = Date.now();
  const notes = [];
  const out = { gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: false, files: [], inc: [], parkings: [], ban: banLU(now), stats: {} };
  const [ev, ...tr] = await Promise.allSettled([get(BASE + "situationrecord36", /SituationPublication/), ...ROADS.map(r => get(BASE + "trafficstatus_" + r, /MeasuredDataPublication/))]);
  if (ev.status === "fulfilled") {
    const e = eventsLU(ev.value, now);
    out.files.push(...e.files); out.inc = e.inc; out.stats.events = e.stats;
    notes.push(`${e.inc.length} meldingen`);
  } else notes.push("meldingen: " + ev.reason.message);
  const ok = tr.filter(x => x.status === "fulfilled").map(x => x.value);
  for (const x of tr) if (x.status === "rejected") notes.push("meetpunten " + x.reason.message);
  if (ok.length) {
    const f = filesLU(ok, now);
    out.files.push(...f.files); out.stats.detectors = f.stats;
    notes.unshift(`${f.files.length} files (${f.stats.used} meetpunten)`);
  }
  if (ev.status !== "fulfilled" && !ok.length) throw new Error(notes.join(", "));
  out.files.sort((a, b) => b.delay - a.delay);

  if (age(PARKS) > PARK_MS) {
    try {
      const p = parkingsLU(await get(BASE + "parking_static.xml", /parkingRecord/));
      if (p.length) { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(PARKS, JSON.stringify(p)); } else notes.push("parkings: geen vrachtwagenparkings gevonden");
    } catch (e) { notes.push("parkings: " + e.message); }
  }
  try { out.parkings = JSON.parse(fs.readFileSync(PARKS, "utf8")); } catch (e) {}
  if (out.parkings.length) {
    try {
      const st = parkingStatusLU(await get(BASE + "parking_dynamic.xml", /parkingRecordStatus/));
      let n = 0;
      for (const pk of out.parkings) {
        const s = st[pk.id];
        if (!s || !s.t || now - Date.parse(s.t) > 2 * 3600e3) continue;
        pk.live = { free: s.free, tot: s.tot, full: s.full, closed: s.closed, t: s.t };
        n++;
      }
      notes.push(`${out.parkings.length} parkings (${n} met bezetting)`);
    } catch (e) { notes.push(`${out.parkings.length} parkings, bezetting: ` + e.message); }
  }
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(metCodes(out)));
  fs.renameSync(DEST + ".tmp", DEST);
  return notes.join(", ");
}

if (require.main === module) run().then(m => console.log("LU klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
