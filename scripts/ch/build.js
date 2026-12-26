// Zwitserland: schrijft site/data-ch.json. Bron: ASTRA, Verkehrsdaten-Plattform (VDP), via opentransportdata.swiss.
// - Altijd, zonder sleutel: rijverbod (uit de wet, convert.js) en de vrachtwagenparkings (open bestand, 1x per maand opgehaald).
// - Live, als de sleutels op de server staan: meldingen en de snelheid per meetpunt (elke ronde), waaruit we de files berekenen.
//   De plaatscodes in die gegevens komen uit de open RDS-TMC-tabel (1x per maand opgehaald, zie tmc.js).
//
// DE SLEUTELS (API-tokens) STAAN NIET IN GITHUB. Ze staan in een apart bestand op de server (alleen leesbaar voor root en de gebruiker files):
//   /etc/files-vrachtwagens/astra.env   (ander pad: zet ASTRA_ENV)
// met per regel NAAM=token:
//   ASTRA_SITUATIONS=...   API "Traffic situations" (Verkehrsmeldungen)
//   ASTRA_COUNTERS=...     API "Traffic counters" (Verkehrszähler)
// Per API is er maar één token; trek het niet in (een nieuw token kan alleen via opendata@sbb.ch). De toegang geldt 6 maanden en is te verlengen.
// Voorwaarden (opentransportdata.swiss/tac-fedro): bron vermelden, en de ruwe gegevens niet doorgeven. Daarom staan de opgehaalde
// bestanden alleen in cache/ en komt op de site alleen het bewerkte resultaat. Limiet: 5 verzoeken per minuut per API.
const fs = require("fs");
const path = require("path");
const { parseTMC } = require("./tmc.js");
const { situationsCH, eventsCH, sitesCH, filesCH, dedupeCH, parkingsCH, banCH } = require("./convert.js");
const { metCodes } = require("../codes.js");
const ROOT = path.join(__dirname, "..", "..");
const DEST = path.join(ROOT, "site", "data-ch.json");
const CACHE = path.join(ROOT, "cache");
const API = process.env.ASTRA_API || "https://api.opentransportdata.swiss/TDP/Soap_Datex2";
const ACT = "http://opentransportdata.swiss/TDP/Soap_Datex2/Pull/v1/";
const OPEN = process.env.ASTRA_OPEN || "https://data.opentransportdata.swiss/dataset/";
// Komt er een nieuwe jaargang? Dan hier de nieuwe downloadlink zetten (datasets rds-tmc en truck-parkings).
const TMC_URL = OPEN + "70c603be-92c8-4581-bab7-d97ab06bb490/resource/92268dac-e915-48e6-9b4e-8b7ca61192b6/download/tmc_location_codes_v7-6.zip";
const PARK_URL = OPEN + "6fe034fa-7f88-4fc1-962c-ab9dbd53966e/resource/86788020-e2b6-477e-8968-699031836ffd/download/exportparkingch_20260831.xml";
const DAY = 24 * 3600 * 1000, FULL_MS = 3600 * 1000;

function keys() {
  const k = {};
  try {
    for (const line of fs.readFileSync(process.env.ASTRA_ENV || "/etc/files-vrachtwagens/astra.env", "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*(ASTRA_(?:SITUATIONS|COUNTERS))\s*=\s*["']?(?:Bearer\s+)?([^"'\s#]+)/);
      if (m) k[m[1]] = m[2];
    }
  } catch (e) {}
  for (const n of ["ASTRA_SITUATIONS", "ASTRA_COUNTERS"]) {
    if (process.env[n]) k[n] = process.env[n].trim();
    // vreemde tekens eruit houden: fetch zou de hele sleutel in de foutmelding (en dus in het logboek) zetten
    if (k[n] && !/^[\w.~+/=-]+$/.test(k[n])) { console.error("[CH] " + n + " ziet er niet uit als een sleutel"); delete k[n]; }
  }
  return k;
}
const age = f => { try { return Date.now() - fs.statSync(path.join(CACHE, f)).mtimeMs; } catch (e) { return Infinity; } };
const load = f => { try { return JSON.parse(fs.readFileSync(path.join(CACHE, f), "utf8")); } catch (e) { return null; } };
const save = (f, d) => { fs.mkdirSync(CACHE, { recursive: true }); const p = path.join(CACHE, f); fs.writeFileSync(p + ".tmp", JSON.stringify(d)); fs.renameSync(p + ".tmp", p); };
const why = e => (e.cause && (e.cause.code || e.cause.message)) || e.message;

async function download(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(45000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return Buffer.from(await r.arrayBuffer());
}
// bestand dat zelden verandert: uit de cache, en na maxMs opnieuw ophalen. Lukt dat niet, dan blijft het oude staan (en na een uur nog eens proberen).
async function cached(file, maxMs, make, notes, label) {
  const old = load(file);
  if (old && age(file) < maxMs) return old;
  if (old && age(file + ".fout") < 3600 * 1000) return old;
  try { const d = await make(); save(file, d); return d; }
  catch (e) { notes.push(label + ": " + why(e)); save(file + ".fout", 1); return old; }
}

// SOAP-verzoek zoals in de documentatie van opentransportdata.swiss
async function soap(url, action, token, since) {
  const body = '<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>' +
    '<d2LogicalModel xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" modelBaseVersion="2" xmlns="http://datex2.eu/schema/2/2_0"><exchange>' +
    "<supplierIdentification><country>ch</country><nationalIdentifier>FEDRO</nationalIdentifier></supplierIdentification>" +
    "<subscription><operatingMode>operatingMode1</operatingMode><subscriptionStartTime>" + new Date().toISOString() + "</subscriptionStartTime><subscriptionState>active</subscriptionState>" +
    "<updateMethod>singleElementUpdate</updateMethod><target><address></address><protocol>http</protocol></target></subscription></exchange></d2LogicalModel></soap:Body></soap:Envelope>";
  const headers = { Authorization: "Bearer " + token, SOAPAction: ACT + action, "Content-Type": "text/xml; charset=utf-8", "User-Agent": "files-vrachtwagens" };
  if (since) headers["If-Modified-Since"] = new Date(since).toUTCString();
  const r = await fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(45000) });
  if (r.status === 304) return "";
  if (r.status === 401 || r.status === 403) throw new Error("HTTP " + r.status + " (sleutel klopt niet of de toegang van 6 maanden is verlopen)");
  if (r.status === 429) throw new Error("HTTP 429 (te veel verzoeken)");
  if (!r.ok) throw new Error("HTTP " + r.status);
  const t = await r.text();
  if (!/d2LogicalModel/.test(t)) throw new Error("geen DATEX II");
  return t;
}

// Meldingen: één keer per uur alles, daartussen alleen wat er sinds de vorige keer veranderd is (zoals ASTRA vraagt).
async function situations(token) {
  const url = API + "/TrafficSituations/Pull", old = load("ch-meldingen.json");
  const full = !old || Date.now() - Date.parse(old.full) > FULL_MS;
  // een minuut overlap, zodat er niets tussen twee rondes wegvalt
  const xml = await soap(url, "pullTrafficMessages", token, full ? 0 : Date.parse(old.t) - 60000);
  if (full && !/<[\w:-]*situation\s/.test(xml)) throw new Error("volledig overzicht is leeg");
  const n = situationsCH(xml), t = n.t || new Date().toISOString();
  const by = new Map(full ? [] : old.list.map(s => [s.id, s]));
  for (const s of n.list) by.set(s.id, s);
  const st = { full: full ? t : old.full, t: n.t || (old && old.t) || t, list: [...by.values()] };
  save("ch-meldingen.json", st);
  return st.list;
}

async function run() {
  const now = Date.now(), notes = [], k = keys();
  const out = { gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: true, files: [], inc: [], parkings: [], ban: banCH(now), stats: {} };
  const parks = cached("ch-parkings.json", 30 * DAY, async () => {
    const p = parkingsCH((await download(PARK_URL)).toString("utf8"));
    if (p.length < 50) throw new Error("te weinig (" + p.length + ")");
    return p;
  }, notes, "parkings");
  let fout = "";
  if (k.ASTRA_SITUATIONS || k.ASTRA_COUNTERS) {
    const tmc = await cached("ch-tmc-2.json", 30 * DAY, async () => {
      const d = parseTMC(await download(TMC_URL));
      if (Object.keys(d.pts).length < 1000) throw new Error("te weinig plaatscodes");
      return d;
    }, notes, "plaatscodes");
    if (!tmc) fout = "geen plaatscodes";
    else {
      const [ev, fl] = await Promise.allSettled([
        k.ASTRA_SITUATIONS ? situations(k.ASTRA_SITUATIONS).then(l => eventsCH(l, tmc, now)) : Promise.resolve(null),
        k.ASTRA_COUNTERS ? (async () => {
          const pull = API + "/Pull";
          const sites = await cached("ch-meetpunten.json", 7 * DAY, async () => {
            const s = sitesCH(await soap(pull, "pullMeasurementSiteTable", k.ASTRA_COUNTERS));
            if (Object.keys(s).length < 500) throw new Error("te weinig meetpunten");
            return s;
          }, notes, "meetpuntentabel");
          if (!sites) throw new Error("geen meetpuntentabel");
          return filesCH(await soap(pull, "pullMeasuredData", k.ASTRA_COUNTERS), sites, tmc, now);
        })() : Promise.resolve(null)
      ]);
      const e = ev.status === "fulfilled" ? ev.value : null, f = fl.status === "fulfilled" ? fl.value : null;
      if (ev.status === "rejected") notes.push("meldingen: " + why(ev.reason));
      if (fl.status === "rejected") notes.push("meetpunten: " + why(fl.reason));
      if (e) { out.files.push(...e.files); out.inc = e.inc; out.stats.events = e.stats; notes.unshift(`${e.inc.length} meldingen`); }
      if (f) { out.files.push(...dedupeCH(e ? e.files : [], f.files)); out.stats.detectors = f.stats; }
      if (e || f) {
        out.static = false;
        notes.unshift(`${out.files.length} files` + (f ? ` (${f.stats.stations} meetpunten)` : " (zonder meetpunten)"));
        out.files.sort((a, b) => b.delay - a.delay);
        for (const x of out.files) delete x.dir;
      } else fout = "geen live gegevens";
    }
  } else notes.push("geen ASTRA-sleutels: alleen rijverbod en parkings");
  out.parkings = (await parks) || [];
  notes.push(out.parkings.length + " parkings");
  // live mislukt: de vorige files en meldingen blijven staan met hun oude tijd (de site toont dan zelf dat ze oud zijn),
  // maar het rijverbod en de parkings werken we wel bij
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

if (require.main === module) run().then(m => console.log("CH klaar: " + m)).catch(e => { console.error("CH: " + e.message); process.exit(1); });
module.exports = { run };
