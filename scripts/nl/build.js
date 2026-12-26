// Nederland: haalt de NDW-bestanden op, rekent files en meldingen uit en schrijft site/data-nl.json
const zlib = require("zlib");
const fs = require("fs");
const path = require("path");
const { compute } = require("./compute.js");
const { metCodes } = require("../codes.js");
const BASE = "https://opendata.ndw.nu/";
const FILES = { meas: "reistijden_meetgegevens.xml.gz", conf: "reistijden_configuratie_meetlocaties.xml.gz", actueel: "actueel_beeld.xml.gz", afsl: "tijdelijke_verkeersmaatregelen_afsluitingen.xml.gz" };
const DEST = path.join(__dirname, "..", "..", "site", "data-nl.json");

async function get(name) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(BASE + name);
      if (!r.ok) throw new Error(name + " HTTP " + r.status);
      return zlib.gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8");
    } catch (e) { if (i === 3) throw new Error(BASE + name + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(res => setTimeout(res, 5000 * i)); }
  }
}

async function run() {
  const T = {};
  await Promise.all(Object.entries(FILES).map(async ([k, f]) => { T[k] = await get(f); }));
  const out = compute(T);
  if (out.stats.meas < 1000) throw new Error("te weinig reistijden (" + out.stats.meas + "), NDW-bestand lijkt kapot");
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(metCodes(out)));
  fs.renameSync(DEST + ".tmp", DEST);
  return `${out.files.length} files, ${out.inc.length} meldingen, stand ${out.gen}`;
}

if (require.main === module) run().then(m => console.log("NL klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run };
