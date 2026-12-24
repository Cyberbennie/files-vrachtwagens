// Haalt files en afsluitingen op bij de Autobahn API (Die Autobahn GmbH des Bundes) en schrijft site/data-de.json.
// Los te draaien (node scripts/de/build.js) en wordt ook vanuit scripts/build.js aangeroepen.
const fs = require("fs");
const path = require("path");
const { computeDE } = require("./convert.js");
const { metCodes } = require("../codes.js");
const BASE = "https://verkehr.autobahn.de/o/autobahn/";
const DEST = path.join(__dirname, "..", "..", "site", "data-de.json");
const MIN_AGE_MS = 3.5 * 60 * 1000; // niet vaker dan ongeveer elke 4 minuten ophalen

async function getJSON(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { headers: { "accept": "application/json" }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(url + " HTTP " + r.status);
      return await r.json();
    } catch (e) { if (i === 3) throw new Error(url + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(res => setTimeout(res, 2000 * i)); }
  }
}

async function run({ force = false } = {}) {
  if (!force) {
    try { if (Date.now() - fs.statSync(DEST).mtimeMs < MIN_AGE_MS) return "overgeslagen (data-de.json is nog vers)"; } catch (e) {}
  }
  const { roads } = await getJSON(BASE);
  if (!Array.isArray(roads) || roads.length < 50) throw new Error("Autobahn API: te weinig wegen (" + (roads && roads.length) + ")");
  const R = { warning: [], closure: [] };
  const jobs = [];
  for (const road of roads) for (const kind of Object.keys(R)) jobs.push([road, kind]);
  let failed = 0;
  // 6 tegelijk, zodat we de API niet overbelasten
  const worker = async () => {
    while (jobs.length) {
      const [road, kind] = jobs.shift();
      try { const j = await getJSON(BASE + encodeURIComponent(road) + "/services/" + kind); for (const it of j[kind] || []) { it._road = road; R[kind].push(it); } }
      catch (e) { failed++; }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (failed > roads.length / 2) throw new Error("Autobahn API: " + failed + " verzoeken mislukt");
  const out = computeDE(R);
  out.stats.failed = failed;
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(metCodes(out)));
  fs.renameSync(DEST + ".tmp", DEST);
  return `${out.files.length} files, ${out.inc.length} meldingen (${failed} verzoeken mislukt)`;
}

if (require.main === module) {
  run({ force: true }).then(m => console.log("DE klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
}
module.exports = { run };
