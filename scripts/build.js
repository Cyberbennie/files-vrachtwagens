// Haalt de NDW-bestanden op, rekent files en meldingen uit en schrijft site/data.json
const zlib = require("zlib");
const fs = require("fs");
const path = require("path");
const { compute } = require("./compute.js");
const BASE = "https://opendata.ndw.nu/";
const FILES = { meas: "reistijden_meetgegevens.xml.gz", conf: "reistijden_configuratie_meetlocaties.xml.gz", actueel: "actueel_beeld.xml.gz", afsl: "tijdelijke_verkeersmaatregelen_afsluitingen.xml.gz" };
async function get(name) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(BASE + name);
      if (!r.ok) throw new Error(name + " HTTP " + r.status);
      return zlib.gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8");
    } catch (e) { if (i === 3) throw e; await new Promise(res => setTimeout(res, 5000 * i)); }
  }
}
// Duitsland (Autobahn API) draait los mee: een storing daar mag Nederland niet tegenhouden, en andersom.
const de = require("./build-de.js").run().then(m => console.log("Duitsland: " + m)).catch(e => console.error("Duitsland mislukt:", e.message || e));
(async () => {
  const T = {};
  await Promise.all(Object.entries(FILES).map(async ([k, f]) => { T[k] = await get(f); }));
  const out = compute(T);
  if (out.stats.meas < 1000) throw new Error("te weinig reistijden (" + out.stats.meas + "), NDW-bestand lijkt kapot");
  const dest = path.join(__dirname, "..", "site", "data.json");
  fs.writeFileSync(dest + ".tmp", JSON.stringify(out));
  fs.renameSync(dest + ".tmp", dest);
  console.log(`klaar: ${out.files.length} files, ${out.inc.length} meldingen, stand ${out.gen}`);
})().catch(async e => { console.error(e); await de; process.exit(1); });
