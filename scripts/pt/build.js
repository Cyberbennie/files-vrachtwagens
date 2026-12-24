// Portugal: schrijft site/data-pt.json. Er is geen open bron met live files of meldingen (zie README), daarom static: true.
// Alleen de rijverboden, uitgerekend uit de wet (convert.js); er wordt niets opgehaald.
// De vrachtwagenparkings staan vast in site/parkings-pt.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const { banPT } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-pt.json");

async function run() {
  const now = Date.now(), ban = banPT(now);
  const out = { gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: true, files: [], inc: [], parkings: [], ban };
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
  return `rijverboden bijgewerkt (VCI Porto ${ban.vci.now.length ? "nu dicht voor vrachtwagens" : "nu open"}), geen live bron`;
}

if (require.main === module) run().then(m => console.log("PT klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
