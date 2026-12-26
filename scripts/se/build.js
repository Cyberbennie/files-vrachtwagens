// Zweden: schrijft site/data-se.json. Bron: Trafikverket (de Zweedse wegbeheerder), het open API voor verkeersinformatie (CC0, gratis).
// Voor dat API is een sleutel nodig (gratis account op https://data.trafikverket.se/). Elke ronde halen we op:
// - Situation: ongevallen, afsluitingen, werk, beperkingen en gemelde files
// - TravelTimeRoute: gemeten reistijd per traject, waaruit we de files met vertraging halen. Lukt dat niet, dan staan de meldingen er gewoon.
//
// DE SLEUTEL STAAT NIET IN GITHUB. Hij staat in een apart bestand op de server (alleen leesbaar voor root en de gebruiker files):
//   /etc/files-vrachtwagens/trafikverket.env   (ander pad: zet TRAFIKVERKET_ENV)   met de regel   TRAFIKVERKET_KEY=...
// Zonder sleutel komt er een leeg bestand met static: true: de site toont dan alleen de regels en de parkeerplaatsen.
// Mislukt het ophalen, dan blijft de laatste stand staan met zijn oude tijd (de site toont dan dat hij oud is).
// De vrachtwagenparkings staan vast in site/parkings-se.json (gemaakt met maak-parkings.py).
const fs = require("fs");
const path = require("path");
const { situationsSE, routesSE, mergeSE } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-se.json");
const API = process.env.TRAFIKVERKET_API || "https://api.trafikinfo.trafikverket.se/v2/data.json";

function key() {
  let k = process.env.TRAFIKVERKET_KEY || "";
  if (!k) try { k = (fs.readFileSync(process.env.TRAFIKVERKET_ENV || "/etc/files-vrachtwagens/trafikverket.env", "utf8").match(/^\s*TRAFIKVERKET_KEY\s*=\s*["']?([^"'\s#]+)/m) || [])[1] || ""; } catch (e) { if (e.code !== "ENOENT") throw new Error("sleutelbestand niet te lezen (" + e.code + ")"); }
  if (k && !/^[\w-]+$/.test(k)) throw new Error("TRAFIKVERKET_KEY ziet er niet uit als een sleutel");
  return k;
}

async function query(k, type, attrs, body) {
  const xml = `<REQUEST><LOGIN authenticationkey="${k}"/><QUERY objecttype="${type}" ${attrs}>${body}</QUERY></REQUEST>`;
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "text/xml", "User-Agent": "files-vrachtwagens" }, body: xml, signal: AbortSignal.timeout(30000) });
      if (r.status === 401 || r.status === 403) throw Object.assign(new Error("HTTP " + r.status + " (sleutel klopt niet)"), { stop: true });
      const j = await r.json().catch(() => null), res = j && j.RESPONSE && j.RESPONSE.RESULT && j.RESPONSE.RESULT[0];
      if (res && res.ERROR) throw Object.assign(new Error(String(res.ERROR.MESSAGE || "fout van het API").replaceAll(k, "***").slice(0, 200)), { stop: true });
      if (!r.ok || !res) throw new Error("HTTP " + r.status);
      return res[type] || [];
    } catch (e) { if (i === 2 || e.stop) throw new Error(type + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(ok => setTimeout(ok, 2000)); }
  }
}

function write(d) {
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(d));
  fs.renameSync(DEST + ".tmp", DEST);
}

async function run() {
  const now = Date.now(), gen = new Date(now).toISOString().replace(/\.\d+Z$/, "Z"), k = key();
  if (!k) { write({ gen, static: true, files: [], inc: [], parkings: [] }); return "geen sleutel (trafikverket.env), alleen regels en parkeerplaatsen"; }
  const [sit, routes] = await Promise.allSettled([
    query(k, "Situation", 'schemaversion="1.6" namespace="Road.TrafficInfo"', '<FILTER><OR><GT name="Deviation.EndTime" value="$now"/><EQ name="Deviation.ValidUntilFurtherNotice" value="true"/></OR></FILTER>'),
    query(k, "TravelTimeRoute", 'schemaversion="1.5" namespace="Road.TrafficInfo"', '<FILTER><IN name="TrafficStatus" value="heavy,congested,impossible"/></FILTER>')
  ]);
  if (sit.status === "rejected") throw sit.reason;
  // nul meldingen in heel Zweden kan niet: dan is er iets mis met de bron en blijft de vorige stand staan
  if (!sit.value.length) throw new Error("Situation: leeg antwoord");
  const s = situationsSE(sit.value, now), measured = routes.status === "fulfilled" ? routesSE(routes.value, now) : [];
  const files = mergeSE(s.files, measured);
  write({ gen, static: false, files, inc: s.inc, parkings: [], stats: { ...s.stats, unknown: s.stats.unknown.slice(0, 20) } });
  return [`${files.length} files (${measured.length} gemeten), ${s.inc.length} meldingen`, routes.status === "rejected" && routes.reason.message, s.stats.unknown.length && "onbekend soort: " + [...new Set(s.stats.unknown)].slice(0, 3).join(" | ")].filter(Boolean).join(", ");
}

if (require.main === module) run().then(m => console.log("SE klaar: " + m)).catch(e => { console.error("SE: " + e.message); process.exit(1); });
module.exports = { run };
