// Werkt de gegevens van alle landen bij. Elk land heeft zijn eigen map (scripts/nl, scripts/de, scripts/be, scripts/wal, scripts/fr, scripts/at, scripts/lu, scripts/ch, scripts/it, scripts/es, scripts/pt, scripts/dk, scripts/pl, scripts/cz, scripts/se, scripts/no, scripts/gb, scripts/lt, scripts/lv, scripts/ee, scripts/fi, scripts/sk, scripts/si, scripts/hu, scripts/ro),
// zijn eigen databestand (site/data-nl.json, site/data-de.json, site/data-be.json, site/data-wal.json, site/data-fr.json, site/data-at.json, site/data-lu.json, site/data-ch.json, site/data-it.json, site/data-es.json, site/data-pt.json, site/data-dk.json, site/data-pl.json, site/data-cz.json, site/data-se.json, site/data-no.json, site/data-gb.json, site/data-lt.json, site/data-lv.json, site/data-ee.json, site/data-fi.json, site/data-sk.json, site/data-si.json, site/data-hu.json, site/data-ro.json) en zijn eigen logboek (logs/nl.log, logs/de.log, logs/be.log, logs/wal.log, logs/fr.log, logs/at.log, logs/lu.log, logs/ch.log, logs/it.log, logs/es.log, logs/pt.log, logs/dk.log, logs/pl.log, logs/cz.log, logs/se.log, logs/no.log, logs/gb.log, logs/lt.log, logs/lv.log, logs/ee.log, logs/fi.log, logs/sk.log, logs/si.log, logs/hu.log, logs/ro.log).
// De landen draaien los van elkaar: gaat er één mis, dan worden de andere gewoon bijgewerkt.
const fs = require("fs");
const path = require("path");
const LANDEN = { nl: require("./nl/build.js"), de: require("./de/build.js"), be: require("./be/build.js"), wal: require("./wal/build.js"), fr: require("./fr/build.js"), at: require("./at/build.js"), lu: require("./lu/build.js"), ch: require("./ch/build.js"), it: require("./it/build.js"), es: require("./es/build.js"), pt: require("./pt/build.js"), dk: require("./dk/build.js"), pl: require("./pl/build.js"), cz: require("./cz/build.js"), se: require("./se/build.js"), no: require("./no/build.js"), gb: require("./gb/build.js"), lt: require("./lt/build.js"), lv: require("./lv/build.js"), ee: require("./ee/build.js"), fi: require("./fi/build.js"), sk: require("./sk/build.js"), si: require("./si/build.js"), hu: require("./hu/build.js"), ro: require("./ro/build.js"), hr: require("./hr/build.js"), bg: require("./bg/build.js"), gr: require("./gr/build.js"), rs: require("./rs/build.js"), ie: require("./ie/build.js"), tol: require("./tol/build.js") }; // tol: geen land, maar site/data-tol.json voor de routeplanner
const LOGS = path.join(__dirname, "..", "logs");
const MAX_REGELS = 500;

function log(land, ok, tekst) {
  const regel = `${new Date().toISOString()} ${ok ? "OK  " : "FOUT"} ${tekst}`;
  (ok ? console.log : console.error)(`[${land.toUpperCase()}] ${regel}`);
  try {
    fs.mkdirSync(LOGS, { recursive: true });
    const f = path.join(LOGS, land + ".log");
    let oud = [];
    try { oud = fs.readFileSync(f, "utf8").split("\n").filter(Boolean); } catch (e) {}
    fs.writeFileSync(f, oud.concat(regel).slice(-MAX_REGELS).join("\n") + "\n");
  } catch (e) { console.error("kon logboek niet schrijven:", e.message); }
}

(async () => {
  const kies = process.argv.slice(2).map(s => s.toLowerCase()).filter(s => LANDEN[s]);
  const landen = kies.length ? kies : Object.keys(LANDEN);
  const res = await Promise.all(landen.map(async land => {
    const t0 = Date.now();
    try { log(land, true, `${await LANDEN[land].run()} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); return true; }
    catch (e) { log(land, false, (e && e.message) || String(e)); return false; }
  }));
  if (res.includes(false)) process.exit(1);
})();
