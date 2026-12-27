// Finland: maakt scripts/fi/telpunten.json, de vaste gegevens van de meetpunten van Fintraffic (plaats, weg, rijrichting, normale snelheid).
// Eén keer draaien, en opnieuw als er meetpunten bijkomen:   node scripts/fi/maak-telpunten.js   (liefst 's nachts, zie hieronder; ruim 500 aanvragen, 1 minuut)
//
// De bron geeft per rijrichting de snelheid bij vrije doorstroming. Op een paar plekken is die veel te hoog (bv. waar de 80 overgaat in 50):
// daar zou altijd een file staan. Rijdt het verkeer 's nachts een heel uur lang langzamer dan driekwart daarvan, dan nemen we die nachtsnelheid.
const fs = require("fs");
const path = require("path");
const API = "https://tie.digitraffic.fi/api/tms/v1/stations", H = { headers: { "Digitraffic-User": "files-vrachtwagens", Accept: "application/json" } };
const get = async u => { for (let i = 0; ; i++) { const r = await fetch(API + u, { ...H, signal: AbortSignal.timeout(40000) }); if (r.ok) return r.json(); if (i === 4) throw new Error(u + " HTTP " + r.status); await new Promise(ok => setTimeout(ok, 15000)); } };

// "vt1_Espoo_Säterinmetsä_2_Hki" in de gemeente Espoo -> "Espoo, Säterinmetsä"
function placeFI(name, town) {
  let s = name.replace(/^(?:vt|kt|st|yt)\d+[_ ]/i, "").replace(/_/g, " ").replace(/ (?:Wavetronix|W|Topo|LML|Flex|Smart|LAM|tl|Hki|HML|Mo|\d+)(?= |$)/g, "").replace(/^(?:Hki|Hlinna|Tre)(?= |$)/, "").trim();
  if ((s + " ").toLowerCase().startsWith(town.toLowerCase() + " ")) s = s.slice(town.length).trim();
  // resten van een code ("E", "kko") zeggen niets
  return [town, s.length > 3 ? s : ""].filter(Boolean).join(", ");
}

(async () => {
  const [list, data] = await Promise.all([get(""), get("/data")]);
  const night = {}, hour = +new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit" });
  if (hour >= 1 && hour < 5) for (const s of data.stations) for (const d of [1, 2]) {
    const v = n => (s.sensorValues.find(x => x.name === `${n}_60MIN_KIINTEA_SUUNTA${d}`) || {}).value;
    if (v("OHITUKSET") >= 8) night[s.id + "/" + d] = v("KESKINOPEUS");
  } else console.log("Het is geen nacht in Finland: normale snelheden worden niet nagekeken.");
  const ids = list.features.map(f => f.id), out = [];
  const work = async () => {
    while (ids.length) {
      const f = await get("/" + ids.shift()), p = f.properties, a = p.roadAddress || {}, [lon, lat] = f.geometry.coordinates;
      // wegnummers vanaf 20000 zijn op- en afritten
      if (p.collectionStatus !== "GATHERING" || !(a.roadNumber < 20000)) continue;
      const free = [1, 2].map(d => {
        const v = p["freeFlowSpeed" + d] || 0, n = night[p.id + "/" + d];
        if (n > 0 && n < v * 0.75) { console.log(`${p.name} richting ${d}: ${v} wordt ${n}`); return n; }
        return v;
      });
      if (!free[0] && !free[1]) continue;
      out.push([p.id, a.roadNumber, a.roadSection * 1e5 + a.distanceFromRoadSectionStart, +lat.toFixed(4), +lon.toFixed(4), placeFI(p.name, lat > 61 && p.municipality === "Helsinki" ? "" : p.municipality || ""), p.direction1Municipality || "", p.direction2Municipality || "", ...free]);
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  out.sort((x, y) => x[1] - y[1] || x[2] - y[2]);
  fs.writeFileSync(path.join(__dirname, "telpunten.json"), "[\n" + out.map(x => JSON.stringify(x)).join(",\n") + "\n]\n");
  console.log(out.length + " meetpunten");
})().catch(e => { console.error(e.message); process.exit(1); });
