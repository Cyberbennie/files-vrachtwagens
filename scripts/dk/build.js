// Denemarken: schrijft site/data-dk.json. Bron: Vejdirektoratet (Deense rijkswegenbeheerder), de open GeoJSON-lagen achter de
// verkeerskaart trafikinfo.dk. Geen account nodig; elke minuut ververst. De meldingen vallen onder CC BY 4.0 (bron vermelden).
// Let op: de adressen van deze lagen staan nergens officieel beschreven. Verdwijnen ze, dan is dezelfde informatie (DATEX II, dataset
// "OOV2 Trafikmeldinger", nr. 222) na registratie te krijgen bij Dataudveksleren: https://du-portal-ui.dataudveksler.app.vd.dk/
// - wegnummers en plaatsen: geo.json, vrachtwagenparkings: site/parkings-dk.json (allebei vast, gemaakt met maak-geo.py)
// Mislukt het ophalen, dan blijft de laatste stand staan met zijn oude tijd (de site toont dan dat hij oud is).
// Is er nog nooit live informatie geweest, dan komt er een leeg bestand met static: true en zegt de site dat er geen live gegevens zijn.
// Google weigert sommige servers op locatie (HTTP 403, "not available in your location"), bijvoorbeeld als het IP-adres verkeerd is ingedeeld.
// Op onze server (OVH) geldt dat alleen voor IPv6 (26 dec 2026: IPv4 200, IPv6 403); daarom halen we deze bron alleen via IPv4 op.
const fs = require("fs");
const path = require("path");
const https = require("https");
const { eventsDK, makeGeoDK } = require("./convert.js");
const DEST = path.join(__dirname, "..", "..", "site", "data-dk.json");
const BASE = "https://storage.googleapis.com/trafikkort-data/geojson/";
const LAYERS = ["current-queue", "current-other-traffic-announcements", "current-roadblocks", "current-blocking-events", "current-slippery-road", "current-strong-wind-traffic-announcements", "current-blocking-roadwork", "current-roadwork"];
const MAX_OUD = 60 * 60e3;

// fetch kan niet per aanvraag IPv4 kiezen, https.get wel
function get4(url) {
  return new Promise((ok, fail) => {
    https.get(url, { family: 4, signal: AbortSignal.timeout(25000) }, r => {
      const b = [];
      r.on("data", d => b.push(d)).on("error", fail).on("end", () => ok({ status: r.statusCode, headers: r.headers, text: Buffer.concat(b).toString("utf8") }));
    }).on("error", fail);
  });
}

async function get(name) {
  for (let i = 1; ; i++) {
    try {
      const r = await get4(BASE + name + ".json");
      if (r.status !== 200) {
        const loc = r.status === 403 && r.text.includes("not available in your location");
        throw new Error("HTTP " + r.status + (loc ? " (Google weigert de locatie van deze server)" : ""));
      }
      const j = JSON.parse(r.text);
      if (!Array.isArray(j.features)) throw new Error("onverwacht antwoord");
      return { ...j, t: Date.parse(r.headers["last-modified"] || "") || Date.now() };
    } catch (e) { if (i === 2) throw new Error(name + ": " + (e.message || e.code)); await new Promise(res => setTimeout(res, 2000)); }
  }
}

function write(out) {
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(out));
  fs.renameSync(DEST + ".tmp", DEST);
}
const iso = t => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");

async function run() {
  try { return await live(); }
  catch (e) {
    let old = null;
    try { old = JSON.parse(fs.readFileSync(DEST, "utf8")); } catch (_) {}
    if (!old || old.static) write({ gen: iso(Date.now()), static: true, files: [], inc: [], parkings: [], stats: {} });
    throw e;
  }
}

async function live() {
  const now = Date.now();
  // de lijnen zijn extra: lukt dat niet, dan staan de meldingen als punt op de kaart
  const [points, lines] = await Promise.all([Promise.all(LAYERS.map(n => get(n + ".point"))), Promise.allSettled(LAYERS.map(n => get(n + ".line")))]);
  const newest = Math.max(...points.map(p => p.t));
  if (now - newest > MAX_OUD) throw new Error("bron staat al " + Math.round((now - newest) / 60e3) + " minuten stil");
  const layers = Object.fromEntries(LAYERS.map((n, i) => [n, { point: points[i], line: lines[i].status === "fulfilled" ? lines[i].value : null }]));
  const geo = makeGeoDK(JSON.parse(fs.readFileSync(path.join(__dirname, "geo.json"), "utf8")));
  const r = eventsDK(layers, geo, now);
  const out = { gen: iso(now), static: false, files: r.files, inc: r.inc, parkings: [], stats: r.stats };
  write(out);
  const fout = lines.filter(l => l.status === "rejected").length;
  return [`${r.files.length} files, ${r.inc.length} meldingen`, fout && `${fout} lijnlagen mislukt`, r.stats.unknown.length && "onbekend soort: " + r.stats.unknown.slice(0, 3).join(" | ")].filter(Boolean).join(", ");
}

if (require.main === module) run().then(m => console.log("DK klaar: " + m)).catch(e => { console.error("DK: " + e.message); process.exit(1); });
module.exports = { run };
