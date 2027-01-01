// Roemenië: schrijft site/data-ro.json. Nog geen live files of meldingen (static: true): het nationale toegangspunt pna.cestrin.ro heeft ze wel
// als dienst, maar de gegevens over de staat van de wegen waren op 1-1-2027 van 2022 (zie README).
// Alleen de rijverboden per weg, uitgerekend uit de regels (convert.js); er wordt niets opgehaald.
// De vrachtwagenparkings staan vast in site/parkings-ro.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const { banRO } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-ro.json");

async function run() {
  const now = Date.now(), ban = banRO(now);
  const out = { gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: true, files: [], inc: [], parkings: [], ban };
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
  return `rijverbod bijgewerkt (${ban.now.length ? "geldt nu op " + ban.now.map(p => p.r).join(", ") : "geldt nu niet, behalve soms op de DN1"}), nog geen live bron`;
}

if (require.main === module) run().then(m => console.log("RO klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
