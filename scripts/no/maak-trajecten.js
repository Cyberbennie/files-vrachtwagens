// Maakt scripts/no/trajecten.json: het wegnummer bij elk traject met een gemeten reistijd (de bron zelf noemt alleen namen van plaatsen).
// Bron: Statens vegvesen, trajecten uit DATEX (WFS) en wegnummers uit het wegenregister NVDB (NLOD 2.0, geen account).
// Alleen nodig als er trajecten bij komen: node scripts/no/maak-trajecten.js   (een minuut)
const fs = require("fs");
const path = require("path");
const WFS = "https://ogckart-sn1.atlas.vegvesen.no/datex_3_1/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=datex_3_1:TravelTimeSimple_v2&outputFormat=application/json&srsName=EPSG:4326";
const POS = "https://nvdbapiles.atlas.vegvesen.no/vegnett/api/v4/posisjon";
const NAAM = { E: "E", R: "Rv. ", F: "Fv. " };

async function road([lon, lat]) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${POS}?lat=${lat}&lon=${lon}&srid=4326&maks_avstand=30&maks_antall=5`, { headers: { "X-Client": "files-vrachtwagens" } });
    if (r.status === 404) return "";
    if (r.ok) {
      const v = (await r.json()).map(x => x.vegsystemreferanse && x.vegsystemreferanse.vegsystem).find(v => v && NAAM[v.vegkategori]);
      return v ? NAAM[v.vegkategori] + v.nummer : "";
    }
    await new Promise(ok => setTimeout(ok, 2000));
  }
  throw new Error("NVDB antwoordt niet");
}

(async () => {
  const list = (await (await fetch(WFS)).json()).features, out = {};
  for (const f of list) {
    const c = f.geometry.type === "LineString" ? f.geometry.coordinates : f.geometry.coordinates.flat(), n = {};
    // vijf punten langs het traject; het nummer dat het vaakst voorkomt wint
    for (const w of await Promise.all([0.1, 0.3, 0.5, 0.7, 0.9].map(q => road(c[Math.floor(q * (c.length - 1))])))) if (w) n[w] = (n[w] || 0) + 1;
    const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= 2) out[f.properties.REFERENCE_ID] = best[0];
  }
  fs.writeFileSync(path.join(__dirname, "trajecten.json"), JSON.stringify(out));
  console.log(Object.keys(out).length, "van", list.length, "trajecten met wegnummer");
})().catch(e => { console.error(e.message); process.exit(1); });
