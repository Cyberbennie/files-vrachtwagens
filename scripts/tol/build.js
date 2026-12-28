// Schrijft site/data-tol.json voor de routeplanner (planner.js). Er wordt niets opgehaald; het bestand verandert alleen als de gegevens veranderen.
const fs = require("fs"), path = require("path");
const { maakPlanner } = require("./planner.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-tol.json");

async function run() {
  const nieuw = maakPlanner();
  try {
    const oud = JSON.parse(fs.readFileSync(DEST, "utf8"));
    if (JSON.stringify({ ...oud, gen: nieuw.gen }) === JSON.stringify(nieuw)) return "niets veranderd";
  } catch (e) {} // bestaat nog niet of is onleesbaar: opnieuw schrijven
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(nieuw));
  fs.renameSync(DEST + ".tmp", DEST);
  return "data-tol.json bijgewerkt";
}

if (require.main === module) run().then(m => console.log("tol: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
