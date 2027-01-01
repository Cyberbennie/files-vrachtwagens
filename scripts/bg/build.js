// Bulgarije: schrijft site/data-bg.json. Nog geen live files of meldingen (static: true): traffic.api.bg van wegbeheerder API heeft ze wel,
// maar is nog niet aangesloten (zie README).
// Alleen de bekendgemaakte rijverboden (convert.js); er wordt niets opgehaald.
// De vrachtwagenparkings staan vast in site/parkings-bg.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const { banBG } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-bg.json");

async function run() {
  const now = Date.now(), ban = banBG(now);
  const out = { gen: new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), static: true, files: [], inc: [], parkings: [], ban };
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
  return `rijverbod bijgewerkt (${ban.now.length ? "geldt nu" : ban.next ? "volgende: " + ban.next.st : "geen bekende periode meer: vul PERIODES aan"}), nog geen live bron`;
}

if (require.main === module) run().then(m => console.log("BG klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
