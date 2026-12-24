// Wallonië: haalt open (vaste) gegevens van SPW op en schrijft site/data-wal.json. Hooguit één keer per 6 uur.
// Los te draaien (node scripts/wal/build.js) en wordt ook vanuit scripts/build.js aangeroepen.
// Live files voor Wallonië zitten hier NIET in: die feed van SPW vraagt een account.
const fs = require("fs");
const path = require("path");
const { computeWAL } = require("./convert.js");
const { metCodes } = require("../codes.js");
const GEO = "https://geoservices.wallonie.be/arcgis/rest/services/MOBILITE/";
const Q = "/query?where=1%3D1&outFields=*&outSR=4326&f=geojson";
const URLS = { aires: GEO + "RES_ROUTIER_REGIONAL_PMQ/MapServer/1" + Q, hiver: GEO + "PLANHIVER_TRONCONS/MapServer/0" + Q };
const DEST = path.join(__dirname, "..", "..", "site", "data-wal.json");
const MIN_AGE_MS = 6 * 3600 * 1000;

async function getJSON(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      if (j.error) throw new Error("ArcGIS: " + JSON.stringify(j.error).slice(0, 120));
      return j;
    } catch (e) { if (i === 3) throw new Error(url.split("?")[0] + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(res => setTimeout(res, 3000 * i)); }
  }
}

async function run({ force = false } = {}) {
  if (!force) {
    try { if (Date.now() - fs.statSync(DEST).mtimeMs < MIN_AGE_MS) return "overgeslagen (data-wal.json is nog vers)"; } catch (e) {}
  }
  const R = {};
  await Promise.all(Object.entries(URLS).map(async ([k, u]) => { R[k] = await getJSON(u); }));
  const out = computeWAL(R);
  if (out.parkings.length < 20) throw new Error("SPW: te weinig snelwegparkings (" + out.parkings.length + ")");
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(metCodes(out)));
  fs.renameSync(DEST + ".tmp", DEST);
  return `${out.parkings.length} parkings, ${out.inc.length} winterwegvakken${out.stats.winter ? "" : " (buiten winterperiode)"}`;
}

if (require.main === module) run({ force: true }).then(m => console.log("WAL klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
