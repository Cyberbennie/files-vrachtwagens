// Finland: schrijft site/data-fi.json. Bron: Fintraffic (de Finse verkeersleiding), dienst Digitraffic, CC BY 4.0, geen account of sleutel nodig.
// - traffic-message v2: ongevallen, afsluitingen, werk, gewichtsbeperkingen en zwaar transport
// - tms v1: snelheid bij ruim 500 meetpunten, daar komen de files uit (vaste gegevens van de meetpunten: telpunten.json, zie maak-telpunten.js)
// Uitleg van de bron: https://www.digitraffic.fi/en/road-traffic/   voorwaarden: https://www.digitraffic.fi/en/terms-of-service/
// De bron vraagt om de header Digitraffic-User (naam van de toepassing, geen persoonsgegevens) en om gzip (fetch in Node doet dat vanzelf).
// De bron ververst zelf ongeveer elke minuut; met die header is de limiet ruim boven onze 5 aanvragen per 2 minuten.
// Mislukt er een, dan blijft de laatste stand staan met zijn oude tijd: zonder meetpunten zou "0 files" lijken alsof het overal rijdt.
// De vrachtwagenparkings (site/parkings-fi.json) zijn vast: zie maak-parkings.py.
const fs = require("fs");
const path = require("path");
const { messagesFI, trafficFI } = require("./convert.js");
const POINTS = require("./telpunten.json");
const DEST = path.join(__dirname, "..", "..", "site", "data-fi.json"), API = "https://tie.digitraffic.fi/api/";
const LISTS = ["traffic-announcements", "roadworks", "weight-restrictions", "exempted-transports"];

async function get(url, name, list) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(API + url, { headers: { "Digitraffic-User": "files-vrachtwagens", "User-Agent": "files-vrachtwagens", Accept: "application/json" }, signal: AbortSignal.timeout(40000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      // een lijst met meldingen mag leeg zijn, maar moet er wel zijn
      if (!Array.isArray(j[list])) throw new Error("onverwacht antwoord");
      return j;
    } catch (e) { if (i === 2) throw new Error(name + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(ok => setTimeout(ok, 2000)); }
  }
}

async function run() {
  const [data, ...lists] = await Promise.all([get("tms/v1/stations/data", "meetpunten", "stations"), ...LISTS.map(l => get("traffic-message/v2/" + l, l, "features"))]);
  const now = Date.now(), m = messagesFI(lists, now), t = trafficFI(data, POINTS, now, lists);
  if (!t.stats.newest) throw new Error("meetpunten: geen enkele meting van de laatste 10 minuten, oude stand blijft");
  fs.writeFileSync(DEST + ".tmp", JSON.stringify({ gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: false, files: t.files, inc: m.inc, parkings: [], stats: { ...m.stats, unknown: m.stats.unknown.slice(0, 20), used: t.stats.used } }));
  fs.renameSync(DEST + ".tmp", DEST);
  return `${t.files.length} files (${t.stats.used} metingen), ${m.inc.length} meldingen` + (m.stats.unknown.length ? ", onbekend soort: " + [...new Set(m.stats.unknown)].slice(0, 3).join(" | ") : "");
}

if (require.main === module) run().then(m => console.log("FI klaar: " + m)).catch(e => { console.error("FI: " + e.message); process.exit(1); });
module.exports = { run };
