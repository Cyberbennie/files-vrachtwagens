// Tsjechië: schrijft site/data-cz.json. Nog geen live files of meldingen (static: true): die geeft de wegbeheerder ŘSD (NDIC) gratis,
// maar pas na registratie en een ondertekende overeenkomst: https://registr.dopravniinfo.cz/cs/providers/cz-ndic/ (zie README).
// Alleen het rijverbod, uitgerekend uit de wet (convert.js); er wordt niets opgehaald.
// De vrachtwagenparkings staan vast in site/parkings-cz.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const { banCZ } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-cz.json");

async function run() {
  const now = Date.now(), ban = banCZ(now);
  const out = { gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: true, files: [], inc: [], parkings: [], ban };
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
  return `rijverbod bijgewerkt (${ban.now.length ? "geldt nu" : "geldt nu niet"}), nog geen live bron`;
}

if (require.main === module) run().then(m => console.log("CZ klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
