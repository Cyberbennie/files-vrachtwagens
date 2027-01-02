// Ierland: schrijft site/data-ie.json. Geen live files of meldingen (static: true). De open bestanden van wegbeheerder TII (data.tii.ie) staan stil sinds 30-1-2021,
// en de voorwaarden van de live kaart traffic.tii.ie verbieden overnemen en scrapen zonder toestemming (gelezen 2-1-2027, zie README). Haal die kaart dus niet automatisch op.
// Er is geen algemeen rijverbod, dus er valt ook niets uit te rekenen; de regels staan als tekst in site/i18n.js. Er wordt niets opgehaald.
// De vrachtwagenparkings staan vast in site/parkings-ie.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const DEST = path.join(__dirname, "..", "..", "site", "data-ie.json");

async function run() {
  const out = { gen: new Date().toISOString().replace(/\.\d+Z$/, "Z"), static: true, files: [], inc: [], parkings: [] };
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
  return "alleen vaste regels en parkings, geen live bron";
}

if (require.main === module) run().then(m => console.log("IE klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
