// Hongarije: schrijft site/data-hu.json. Nog geen live files of meldingen (static: true): die geeft het nationale toegangspunt napportal.kozut.hu gratis,
// maar pas met een account (zie README).
// Alleen het rijverbod, uitgerekend uit de regels (convert.js); er wordt niets opgehaald.
// De vrachtwagenparkings staan vast in site/parkings-hu.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const { banHU } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-hu.json");

async function run() {
  const now = Date.now(), ban = banHU(now);
  const out = { gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: true, files: [], inc: [], parkings: [], ban };
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
  return `rijverbod bijgewerkt (${ban.now.length ? "geldt nu" : "geldt nu niet"}), nog geen live bron`;
}

if (require.main === module) run().then(m => console.log("HU klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
