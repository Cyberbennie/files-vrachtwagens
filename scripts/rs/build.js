// Servië: schrijft site/data-rs.json met de meldingen van wegbeheerder Putevi Srbije (werk, afsluitingen, aardverschuivingen, verboden voor vrachtwagens; convert.js).
// Gratis, zonder account; op hun site staat de voorwaarde dat je de bron noemt ("Putevi Srbije" d.o.o.). De bron meldt geen files en geen ongevallen.
// Ze werken het bestand met de hand bij, meestal op werkdagen. We halen het hooguit elke 15 minuten op; tussendoor en bij een storing rekenen we met de kopie
// in cache/rs.json (hooguit een dag). De getoonde tijd is die van de laatste gelukte controle.
// Er is geen algemeen rijverbod gevonden; de regels staan als tekst in site/i18n.js. De vrachtwagenparkings staan vast in site/parkings-rs.json (maak-parkings.py).
// NIET gebruikt: automobielclub AMSS (amss.org.rs); hun voorwaarden staan gebruik alleen voor persoonlijke, niet-commerciële doelen toe.
const fs = require("fs");
const path = require("path");
const { itemsRS, buildRS } = require("./convert.js");
const ROOT = path.join(__dirname, "..", "..");
const DEST = process.env.RS_DEST || path.join(ROOT, "site", "data-rs.json"), CACHE = process.env.RS_CACHE || path.join(ROOT, "cache", "rs.json");
const URL_RS = process.env.RS_URL || "https://www.putevi-srbije.rs/stanje/novamapa/textfile.txt";
const MIN = 60e3, EVERY = 15 * MIN, KEEP = 24 * 60 * MIN;

function write(f, d) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + ".tmp", JSON.stringify(d));
  fs.renameSync(f + ".tmp", f);
}
const iso = t => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");

async function run() {
  const now = Date.now();
  let c = {}, error = "";
  try { c = JSON.parse(fs.readFileSync(CACHE, "utf8")) || {}; } catch (e) {}
  if (!(now < c.next)) {
    // een halve minuut speling, anders schuift het ophalen elke keer een ronde op
    c.next = now + EVERY - 30e3;
    try {
      const r = await fetch(URL_RS, { headers: { "User-Agent": "files-vrachtwagens" }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = itemsRS(await r.text());
      if (!d.length) throw new Error("leeg bestand");
      Object.assign(c, { d, ok: now });
    } catch (e) { error = "Putevi Srbije: " + ((e.cause && (e.cause.code || e.cause.message)) || e.message); }
    write(CACHE, c);
  }
  if (!(c.ok && now - c.ok < KEEP)) {
    write(DEST, { gen: iso(now), static: true, files: [], inc: [], parkings: [] });
    throw new Error((error || "Putevi Srbije: gegevens zijn ouder dan een dag") + ", geen live meldingen op de site");
  }
  const b = buildRS(c.d, require("./wegen.json"), now), txt = `${b.inc.length} meldingen` + (b.stats.unknown.length ? ", onbekend: " + b.stats.unknown.slice(0, 4).join(" | ") : "");
  write(DEST, { gen: iso(c.ok), static: false, files: [], inc: b.inc, parkings: [], stats: b.stats });
  if (error) throw new Error(error + ", op de site: " + txt);
  return txt;
}

if (require.main === module) run().then(m => console.log("RS klaar: " + m)).catch(e => { console.error("RS: " + e.message); process.exit(1); });
module.exports = { run };
