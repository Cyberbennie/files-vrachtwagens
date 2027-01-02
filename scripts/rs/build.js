// Servië: schrijft site/data-rs.json. Nog geen live files of meldingen (static: true): automobielclub AMSS en wegbeheerder Putevi Srbije tonen ze op hun eigen site,
// maar een open dienst is niet gevonden (zie README).
// Er is geen algemeen rijverbod, dus er valt ook niets uit te rekenen; de regels staan als tekst in site/i18n.js. Er wordt niets opgehaald.
// De vrachtwagenparkings staan vast in site/parkings-rs.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const DEST = path.join(__dirname, "..", "..", "site", "data-rs.json");

async function run() {
  const out = { gen: new Date().toISOString().replace(/\.\d+Z$/, "Z"), static: true, files: [], inc: [], parkings: [] };
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
  return "alleen vaste regels en parkings, nog geen live bron";
}

if (require.main === module) run().then(m => console.log("RS klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
