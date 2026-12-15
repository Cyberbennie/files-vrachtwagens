// Oostenrijk: schrijft site/data-at.json. Haalt niets op: het rijverbod volgt uit de wet en de doseerdagen staan in convert.js.
// Los te draaien (node scripts/at/build.js) en wordt ook vanuit scripts/build.js aangeroepen (elke ronde, kost niets).
// Live files en afsluitingen zitten hier NIET in: ASFINAG en EVIS.AT geven die alleen na aanmelding.
const fs = require("fs");
const path = require("path");
const { computeAT } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-at.json");

async function run() {
  const out = computeAT();
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
  const b = out.ban;
  let msg = b.now.length ? `rijverbod NU tot ${b.now[0].en}` : `volgende rijverbod ${b.next && b.next.st}`;
  msg += out.dose ? `, volgende doseerdag ${out.dose.st.slice(0, 10)}` : ", GEEN doseerdagen meer bekend (kalender Land Tirol bijwerken in scripts/at/convert.js)";
  // waarschuwing als de doseerkalender bijna op is
  if (Date.parse(out.stats.lastDose) - Date.now() < 30 * 864e5) msg += " | LET OP: doseerkalender loopt af, bijwerken";
  return msg;
}

if (require.main === module) run().then(m => console.log("AT klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
