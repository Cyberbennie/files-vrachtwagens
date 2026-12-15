// Wegnummers voor Vlaanderen uit de open data van het Agentschap Wegen en Verkeer (AWV):
// "Referentiepunten langs de genummerde wegen" = de kilometerpaaltjes (om de ~100 m) langs alle
// snelwegen (A), ringwegen (R) en gewestwegen (N), elk met hun wegnummer (Ident8, bv. N0010001).
// Eén keer per week opgehaald en bewaard in cache/be-refpunten.json (niet in git).
const fs = require("fs");
const path = require("path");
const WFS = "https://opendata.apps.mow.vlaanderen.be/opendata-geoserver/awv/wfs?service=WFS&version=2.0.0&request=GetFeature" +
  "&typeNames=awv:Referentiepunten&outputFormat=application/json&srsName=EPSG:4326&propertyName=Wegnummer,geometry";
const CACHE = path.join(__dirname, "..", "..", "cache", "be-refpunten.json");
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const PAGE = 10000;

// Belgen noemen de snelwegen meestal bij hun E-nummer
const E = { A1: "E19", A2: "E314", A3: "E40", A4: "E411", A8: "E429", A10: "E40", A13: "E313", A14: "E17", A17: "E403", A18: "E40", A21: "E34" };
// "A0120001" -> "A12", "N0010002" -> "N1", "R0000001" -> "R0"; "A0100001" -> "E40"
function label(ident8) {
  const m = String(ident8 || "").match(/^([ANRT])(\d{3})/);
  if (!m) return "";
  const r = m[1] + parseInt(m[2], 10);
  return E[r] || r;
}

async function get(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(180000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { if (i === 3) throw new Error("AWV referentiepunten: " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(res => setTimeout(res, 5000 * i)); }
  }
}

async function download() {
  const out = [];
  const add = j => { for (const f of j.features || []) {
    const c = f.geometry && f.geometry.coordinates, ref = label(f.properties && f.properties.Wegnummer);
    if (c && ref && isFinite(c[0]) && isFinite(c[1])) out.push([Math.round(c[1] * 1e5) / 1e5, Math.round(c[0] * 1e5) / 1e5, ref]);
  } };
  // eerst alles in één keer; geeft de server minder dan er zijn, dan per blok (gesorteerd, zodat blokken niet overlappen)
  const j = await get(WFS + "&count=200000");
  add(j);
  if (j.numberMatched && (j.features || []).length < j.numberMatched) {
    out.length = 0;
    for (let start = 0; start < j.numberMatched; start += PAGE) add(await get(WFS + "&count=" + PAGE + "&startIndex=" + start + "&sortBy=Wegnummer"));
  }
  if (out.length < 50000) throw new Error("AWV referentiepunten: te weinig punten (" + out.length + ")");
  return out;
}

// Geeft een index (raster van 0,01 graad) terug, of null als er niets is. Mislukt het ophalen, dan
// wordt de oude cache gebruikt; is die er ook niet, dan valt convert.js terug op geo.json.
async function loadIndex(log = () => {}) {
  let pts = null, age = Infinity;
  try { age = Date.now() - fs.statSync(CACHE).mtimeMs; pts = JSON.parse(fs.readFileSync(CACHE, "utf8")); } catch (e) {}
  if (!pts || age > MAX_AGE_MS) {
    try {
      pts = await download();
      fs.mkdirSync(path.dirname(CACHE), { recursive: true });
      fs.writeFileSync(CACHE + ".tmp", JSON.stringify(pts));
      fs.renameSync(CACHE + ".tmp", CACHE);
      log("referentiepunten opgehaald: " + pts.length);
    } catch (e) { log((pts ? "oude referentiepunten gebruikt; " : "geen referentiepunten; ") + e.message); }
  }
  if (!pts) return null;
  const idx = new Map();
  for (const p of pts) { const k = Math.floor(p[0] * 100) * 100000 + Math.floor(p[1] * 100); (idx.get(k) || idx.set(k, []).get(k)).push(p); }
  idx.count = pts.length;
  return idx;
}

if (require.main === module) loadIndex(console.log).then(i => console.log(i ? i.count + " punten" : "geen index"));
module.exports = { loadIndex, label };
