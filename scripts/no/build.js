// Noorwegen: schrijft site/data-no.json. Bron: Statens vegvesen (de Noorse wegbeheerder), NLOD 2.0, geen account nodig.
// - SituationSimple_v2: ongevallen, afsluitingen, werk en beperkingen, elke ronde
// - TravelTimeSimple_v2: gemeten reistijd per traject, daar komen de files uit. LET OP: deze bron verdwijnt in de loop van 2027.
//   Lukt hij niet, dan staan de meldingen er gewoon.
// - wegnummers bij de trajecten: trajecten.json (vast, gemaakt met maak-trajecten.js)
// - vrachtwagenparkings (døgnhvileplasser): 1x per dag uit het wegenregister NVDB naar site/parkings-no.json
// Mislukt het ophalen, dan blijft de laatste stand staan met zijn oude tijd (de site toont dan dat hij oud is).
const fs = require("fs");
const path = require("path");
const { situationsNO, travelNO, mergeNO, parkingsNO } = require("./convert.js");
const SITE = path.join(__dirname, "..", "..", "site");
const DEST = path.join(SITE, "data-no.json"), DEST_PARK = path.join(SITE, "parkings-no.json");
const WFS = "https://ogckart-sn1.atlas.vegvesen.no/datex_3_1/ows?service=WFS&version=1.0.0&request=GetFeature&outputFormat=application/json&srsName=EPSG:4326&typeName=datex_3_1:";
const NVDB = "https://nvdbapiles.atlas.vegvesen.no/vegobjekter/api/v4/vegobjekter/809?inkluder=alle&srid=4326&antall=1000";
const ROADS = require("./trajecten.json");

async function get(url, name) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "files-vrachtwagens", "X-Client": "files-vrachtwagens", Accept: "application/json" }, signal: AbortSignal.timeout(40000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { if (i === 2) throw new Error(name + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(ok => setTimeout(ok, 2000)); }
  }
}
async function layer(name) {
  const j = await get(WFS + name, name);
  if (!Array.isArray(j.features)) throw new Error(name + ": onverwacht antwoord");
  return j.features;
}
function write(dest, d) {
  fs.writeFileSync(dest + ".tmp", JSON.stringify(d));
  fs.renameSync(dest + ".tmp", dest);
}

async function updateParkings(now) {
  try { if (now - fs.statSync(DEST_PARK).mtimeMs < 24 * 3600e3) return ""; } catch (_) {}
  const list = parkingsNO((await get(NVDB, "parkings")).objekter || []);
  if (list.length < 40) throw new Error(`te weinig (${list.length}), oude lijst blijft`);
  write(DEST_PARK, { src: "Statens vegvesen, NVDB (NLOD 2.0)", p: list });
  return list.length + " parkings bijgewerkt";
}

async function run() {
  const now = Date.now();
  const [sit, tt, park] = await Promise.allSettled([layer("SituationSimple_v2"), layer("TravelTimeSimple_v2"), updateParkings(now)]);
  if (sit.status === "rejected") throw sit.reason;
  // nul meldingen in heel Noorwegen kan niet: dan is er iets mis met de bron en blijft de vorige stand staan
  if (!sit.value.length) throw new Error("SituationSimple_v2: leeg antwoord");
  // PUB_ID is het tijdstip (seconden) waarop Statens vegvesen de meldingen publiceerde: staat de bron stil, dan ziet de bezoeker dat
  const pub = Math.max(...sit.value.map(f => +f.properties.PUB_ID || 0)) * 1000, gen = pub > now - 7 * 864e5 && pub <= now ? pub : now;
  const s = situationsNO(sit.value, now), measured = tt.status === "fulfilled" ? travelNO(tt.value, ROADS, now) : [], files = mergeNO(s.files, measured);
  write(DEST, { gen: new Date(gen).toISOString().replace(/\.\d+Z$/, "Z"), static: false, files, inc: s.inc, parkings: [], stats: { ...s.stats, unknown: s.stats.unknown.slice(0, 20) } });
  return [`${files.length} files (${measured.length} gemeten), ${s.inc.length} meldingen`, tt.status === "rejected" ? "reistijden FOUT: " + tt.reason.message : !tt.value.length && "reistijden: leeg antwoord",
    park.status === "rejected" ? "parkings FOUT: " + park.reason.message : park.value, s.stats.unknown.length && "onbekend soort: " + [...new Set(s.stats.unknown)].slice(0, 3).join(" | ")].filter(Boolean).join(", ");
}

if (require.main === module) run().then(m => console.log("NO klaar: " + m)).catch(e => { console.error("NO: " + e.message); process.exit(1); });
module.exports = { run };
