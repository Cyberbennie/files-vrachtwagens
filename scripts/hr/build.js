// Kroatië: schrijft site/data-hr.json. Nog geen live files of meldingen (static: true): het nationale toegangspunt promet-info.hr geeft ze gratis,
// maar alleen met een account (zie README).
// Alleen de rijverboden, uitgerekend uit de regels (convert.js); er wordt niets opgehaald.
// De vrachtwagenparkings staan vast in site/parkings-hr.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const { banHR } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-hr.json");

async function run() {
  const now = Date.now(), ban = banHR(now);
  const out = { gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: true, files: [], inc: [], parkings: [], ban };
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
  return `rijverbod bijgewerkt (${ban.now.length ? "geldt nu: " + ban.now.map(p => p.r).join(", ") : "geldt nu niet"}), nog geen live bron`;
}

if (require.main === module) run().then(m => console.log("HR klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
