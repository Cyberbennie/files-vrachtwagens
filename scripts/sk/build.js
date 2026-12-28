// Slowakije: schrijft site/data-sk.json. Nog geen live files of meldingen (static: true): die geeft de wegbeheerder Slovenská správa ciest (SSC) gratis
// in DATEX II, maar pas na een ondertekende aanvraag en met een eigen certificaat (zie README).
// Alleen het rijverbod, uitgerekend uit de wet (convert.js); er wordt niets opgehaald.
// De vrachtwagenparkings staan vast in site/parkings-sk.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const { banSK } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-sk.json");

async function run() {
  const now = Date.now(), ban = banSK(now);
  const out = { gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: true, files: [], inc: [], parkings: [], ban };
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
  return `rijverbod bijgewerkt (${ban.now.length ? "geldt nu" : "geldt nu niet"}), nog geen live bron`;
}

if (require.main === module) run().then(m => console.log("SK klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
