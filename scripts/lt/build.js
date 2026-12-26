// Litouwen: schrijft site/data-lt.json. Bron: AB Via Lietuva (de Litouwse wegbeheerder, eismoinfo.lt), open gegevens, geen account nodig.
// - restrictions.eismoinfo.lt: werk, afsluitingen, zwakke bruggen en beperkingen
// - traffic-intensity-service: snelheid per telpunt, daar komen de files uit
// Uitleg van de bron: https://eismoinfo.lt/eismoinfo-backend-v2/content?id=5939
// Mislukt een van de twee, dan blijft de laatste stand staan met zijn oude tijd (de site toont dan dat hij oud is):
// zonder tellers zou "0 files" lijken alsof het overal rijdt.
// De vrachtwagenparkings (site/parkings-lt.json) zijn vast: zie maak-parkings.py.
const fs = require("fs");
const path = require("path");
const { restrictionsLT, trafficLT } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-lt.json");

async function get(url, name) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "files-vrachtwagens", Accept: "application/json" }, signal: AbortSignal.timeout(40000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      // een lege lijst kan niet: dan is er iets mis met de bron
      if (!Array.isArray(j) || !j.length) throw new Error("onverwacht of leeg antwoord");
      return j;
    } catch (e) { if (i === 2) throw new Error(name + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(ok => setTimeout(ok, 2000)); }
  }
}

async function run() {
  const [list, sites] = await Promise.all([get("https://restrictions.eismoinfo.lt/", "beperkingen"), get("https://eismoinfo.lt/traffic-intensity-service", "tellers")]);
  const now = Date.now(), m = restrictionsLT(list, sites, now), t = trafficLT(sites, list, now), files = t.files.concat(m.files);
  if (!t.stats.newest) throw new Error("tellers: geen enkele meting van het laatste drie kwartier, oude stand blijft");
  fs.writeFileSync(DEST + ".tmp", JSON.stringify({ gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: false, files, inc: m.inc, parkings: [], stats: { ...m.stats, unknown: m.stats.unknown.slice(0, 20), sites: t.stats.sites, used: t.stats.used } }));
  fs.renameSync(DEST + ".tmp", DEST);
  return `${files.length} files (${t.stats.used} metingen op de A-wegen), ${m.inc.length} meldingen` + (m.stats.unknown.length ? ", onbekend soort: " + [...new Set(m.stats.unknown)].slice(0, 3).join(" | ") : "");
}

if (require.main === module) run().then(m => console.log("LT klaar: " + m)).catch(e => { console.error("LT: " + e.message); process.exit(1); });
module.exports = { run };
