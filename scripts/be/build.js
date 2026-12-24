// België (Vlaanderen): haalt de DATEX II v3-feed van het Verkeerscentrum Vlaanderen op en schrijft site/data-be.json.
// Los te draaien (node scripts/be/build.js) en wordt ook vanuit scripts/build.js aangeroepen.
// Wallonië zit hier (nog) niet in: die feed vraagt een account bij SPW.
const fs = require("fs");
const path = require("path");
const { computeBE } = require("./convert.js");
const { loadIndex } = require("./wegen-vl.js");
const { metCodes } = require("../codes.js");
const URL = "https://www.verkeerscentrum.be/uitwisseling/datex2v3full";
const DEST = path.join(__dirname, "..", "..", "site", "data-be.json");
const GEO = JSON.parse(fs.readFileSync(path.join(__dirname, "geo.json"), "utf8"));

async function getText(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { headers: { "accept": "application/xml" }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.text();
    } catch (e) { if (i === 3) throw new Error(url + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(res => setTimeout(res, 3000 * i)); }
  }
}

async function run() {
  const xml = await getText(URL);
  if (!/publicationTime/.test(xml) || !/situation/.test(xml)) throw new Error("Verkeerscentrum: onverwacht antwoord (" + xml.slice(0, 80).replace(/\s+/g, " ") + ")");
  let note = "";
  const ref = await loadIndex(m => { note = " (" + m + ")"; });
  const out = computeBE(xml, Object.assign({ ref }, GEO));
  if (!out.stats.situations) throw new Error("Verkeerscentrum: geen meldingen in de feed");
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(metCodes(out)));
  fs.renameSync(DEST + ".tmp", DEST);
  const s = out.stats;
  const metNr = out.files.concat(out.inc).filter(x => x.road).length;
  return `${out.files.length} files, ${out.inc.length} meldingen, ${metNr} met wegnummer${ref ? "" : " (grove kaart)"} (feed: ${s.situations} situaties, ${s.records} records, ${s.noLocation} zonder plaats), stand ${out.gen}${note}`;
}

if (require.main === module) run().then(m => console.log("BE klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
