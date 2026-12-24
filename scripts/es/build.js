// Spanje: schrijft site/data-es.json. Drie open bronnen, geen account nodig (uitleg in convert.js):
// - DGT, elke ronde: https://nap.dgt.es (DATEX II v3.7; heel Spanje behalve Catalonië en Baskenland)
// - SCT Catalonië, elke ~4 minuten: https://www.gencat.cat/transit/opendata/incidenciesGML.xml
// - Baskenland, elke ~4 minuten: https://api.euskadi.eus/traffic/v1.0 (bergpassen 1x per uur)
// Rijverboden > 7,5 t: de maandkalender (Excel) van DGT, 2x per dag gezocht op RESTR; vaste en regionale regels staan in convert.js.
// Valt een bron uit, dan blijft zijn laatste stand hooguit een uur staan; de andere bronnen gaan gewoon door.
const fs = require("fs");
const path = require("path");
const { eventsDGT, eventsSCT, eventsEUS, passesEUS, calendarES, banES } = require("./convert.js");
const { xlsxSheets } = require("../xlsx.js");
const { metCodes } = require("../codes.js");
const ROOT = path.join(__dirname, "..", "..");
const DEST = path.join(ROOT, "site", "data-es.json");
const CACHE = path.join(ROOT, "cache");
const DGT = "https://nap.dgt.es/datex2/v3/dgt/SituationPublication/datex2_v37.xml";
const SCT = "https://www.gencat.cat/transit/opendata/incidenciesGML.xml";
const EUS = "https://api.euskadi.eus/traffic/v1.0/incidences/byDate/";
const RESTR = "https://www.dgt.es/conoce-el-estado-del-trafico/restricciones-a-la-circulacion/";
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

const why = e => (e.cause && (e.cause.code || e.cause.message)) || e.message;
const load = f => { try { return JSON.parse(fs.readFileSync(path.join(CACHE, f), "utf8")); } catch (e) { return null; } };
const save = (f, d) => { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(path.join(CACHE, f + ".tmp"), JSON.stringify(d)); fs.renameSync(path.join(CACHE, f + ".tmp"), path.join(CACHE, f)); };
async function download(url) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { if (i === 2) throw e; await new Promise(res => setTimeout(res, 2000)); }
  }
}
const text = async (url, check) => { const t = (await download(url)).toString("utf8"); if (!check.test(t)) throw new Error("onverwacht antwoord"); return t; };

async function getDGT(now) {
  const xml = await text(DGT, /SituationPublication/);
  const pub = Date.parse((xml.match(/publicationTime>([^<]+)</) || [])[1]);
  if (now - pub > 2 * HOUR) throw new Error("feed staat al meer dan 2 uur stil");
  return eventsDGT(xml, now);
}
const getSCT = async now => eventsSCT(await text(SCT, /FeatureCollection/), now);
// De nieuwste meldingen staan op de eerste pagina's; de bergpassen (1 stand per ochtend) staan verder naar achteren.
async function getEUS(now, old) {
  const day = t => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }).replace(/-/g, "/");
  const page = async (d, n) => { const j = JSON.parse(await text(`${EUS}${d}?_page=${n}`, /^\s*\{/)); return { list: j.incidences || [], total: j.totalPages || 0 }; };
  const today = day(now), first = await page(today, 1), list = [...first.list];
  if (first.total > 1) list.push(...(await page(today, 2)).list);
  if (day(now - 4 * HOUR) !== today) list.push(...(await page(day(now - 4 * HOUR), 1)).list);
  let passes = old && old.passes, passT = old && old.passT;
  if (!passes || now - passT > HOUR) {
    const all = [...list];
    for (let n = 3; n <= Math.min(first.total, 25); n++) all.push(...(await page(today, n)).list);
    passes = passesEUS(all); passT = now;
  }
  const r = eventsEUS(list, now);
  return { ...r, inc: [...r.inc, ...passes], passes, passT };
}
async function calendar(now) {
  const c = load("es-rijverbod.json") || {};
  if (now - (c.t || 0) < 12 * HOUR || now - (c.fout || 0) < HOUR) return { cal: c.cal, note: "" };
  try {
    const html = await text(RESTR, /restric/i);
    // meestal één bestand voor twee maanden, bv. Restricciones_Diciembre-2026_Enero-2027.xlsx
    const urls = [...new Set([...html.matchAll(/href="([^"]*Restricciones_[^"]*\.xlsx)"/gi)].map(m => new URL(m[1].replace(/&amp;/g, "&"), RESTR).href))].slice(0, 4);
    if (!urls.length) throw new Error("geen Excel-kalender op de pagina van DGT");
    const parts = [];
    for (const u of urls) parts.push(calendarES(xlsxSheets(await download(u))));
    const key = p => JSON.stringify(p), uniq = l => [...new Map(l.map(p => [key(p), p])).values()];
    const cal = { roads: uniq(parts.flatMap(p => p.roads)), adr: uniq(parts.flatMap(p => p.adr)), last: Math.max(...parts.map(p => p.last)) };
    if (!cal.last || !cal.adr.length) throw new Error("kalender heeft een andere indeling gekregen");
    save("es-rijverbod.json", { t: now, cal });
    return { cal, note: "" };
  } catch (e) { save("es-rijverbod.json", { ...c, fout: now }); return { cal: c.cal, note: "rijverbod: " + why(e) }; }
}

async function run() {
  const now = Date.now(), notes = [], fouten = [], st = load("es-stand.json") || {};
  const bron = async (naam, ms, fn) => {
    const old = st[naam];
    if (old && now - old.t < ms) return;
    try { st[naam] = { t: now, ...(await fn(now, old)) }; } catch (e) { fouten.push(naam + ": " + why(e)); }
  };
  const [, , , { cal, note }] = await Promise.all([bron("DGT", 0, getDGT), bron("Catalonië", 3.5 * MIN, getSCT), bron("Baskenland", 3.5 * MIN, getEUS), calendar(now)]);
  save("es-stand.json", st);
  const out = { gen: isoNow(now), static: true, files: [], inc: [], parkings: [], ban: banES(cal, now), stats: {} };
  for (const naam of ["DGT", "Catalonië", "Baskenland"]) {
    const s = st[naam];
    if (!s || now - s.t > HOUR) { notes.push(naam + " ontbreekt"); continue; }
    out.files.push(...s.files); out.inc.push(...s.inc); out.stats[naam] = s.stats;
    out.static = false;
    if (naam === "DGT") out.gen = isoNow(s.t);
    notes.push(`${naam} ${s.files.length} files + ${s.inc.length} meldingen`);
  }
  out.files.sort((a, b) => b.delay - a.delay);
  notes.push(`${out.ban.list.length} rijverboden in 14 dagen`);
  if (note) notes.push(note);
  if (!cal || cal.last - now < 5 * DAY) notes.push("LET OP: geen rijverbod-kalender van DGT voor de volgende maand gevonden");
  if (now > Date.UTC(2027, 1, 15)) notes.push("LET OP: controleer of de besluiten voor 2027 van DGT, Catalonië, Baskenland en Navarra in de BOE staan (vaste regels in scripts/es/convert.js) en pas deze datum aan");
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(metCodes(out)));
  fs.renameSync(DEST + ".tmp", DEST);
  if (fouten.length) throw new Error([...fouten, ...notes].join(", "));
  return notes.join(", ");
}
const isoNow = t => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");

if (require.main === module) run().then(m => console.log("ES klaar: " + m)).catch(e => { console.error("ES: " + e.message); process.exit(1); });
module.exports = { run };
