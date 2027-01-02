// Griekenland: schrijft site/data-gr.json. Bronnen staan op het nationale toegangspunt data.nap.gov.gr, geen account nodig:
// - Attiki Odos (ring van Athene, A6/A62/A65): snelheid per meetpunt, elke minuut (ODbL 1.0); daar komen de files uit
// - Hellastron: teksten op de borden boven de A1, A3 (E65) en A5, ongeveer elk kwartier (CC BY 4.0)
// Mislukt een van de twee of is hij te oud, dan blijft de laatste stand staan met zijn oude tijd (de site toont dan dat hij oud is).
// Het rijverbod rekenen we zelf uit (convert.js) en wordt dan wel bijgewerkt. Parkings (site/parkings-gr.json) en punten.json zijn vast: zie maak-vast.py.
const fs = require("fs");
const path = require("path");
const { trafficGR, messagesGR, banGR } = require("./convert.js");
const punten = require("./punten.json");
const DEST = path.join(__dirname, "..", "..", "site", "data-gr.json");

async function get(url, name) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "files-vrachtwagens" }, signal: AbortSignal.timeout(40000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.text();
    } catch (e) { if (i === 2) throw new Error(name + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(ok => setTimeout(ok, 2000)); }
  }
}
function save(o) { fs.writeFileSync(DEST + ".tmp", JSON.stringify(o)); fs.renameSync(DEST + ".tmp", DEST); }

async function run() {
  try {
    const [xml, csv] = await Promise.all([get("https://nap.imet.gr/attiki-odos/attiki-odos.xml", "Attiki Odos"), get("https://hellastron.imet.gr/vms/latest.csv", "borden")]);
    const now = Date.now(), t = trafficGR(xml, punten, now), m = messagesGR(csv, punten.a3, now);
    if (!t.stats.newest) throw new Error("Attiki Odos: geen meting van het laatste kwartier, oude stand blijft");
    if (!m.stats.newest) throw new Error("borden: niets van de laatste anderhalf uur, oude stand blijft");
    save({ gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: false, files: t.files, inc: m.inc, parkings: [], ban: banGR(now), stats: { sites: t.stats.sites, used: t.stats.used, signs: m.stats.signs, unknown: m.stats.unknown.slice(0, 20) } });
    return `${t.files.length} files (${t.stats.used} metingen bij Athene), ${m.inc.length} meldingen van ${m.stats.signs} borden` + (m.stats.unknown.length ? ", onbekende tekst: " + m.stats.unknown.slice(0, 3).join(" | ") : "");
  } catch (e) {
    if (fs.existsSync(DEST)) { try { save({ ...JSON.parse(fs.readFileSync(DEST, "utf8")), ban: banGR(Date.now()) }); } catch { /* kapot bestand: de volgende goede ronde vervangt het */ } }
    throw e;
  }
}

if (require.main === module) run().then(m => console.log("GR klaar: " + m)).catch(e => { console.error("GR: " + e.message); process.exit(1); });
module.exports = { run };
