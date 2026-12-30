// Hongarije: schrijft site/data-hu.json. Live meldingen van Útinform (wegbeheerder Magyar Közút) via het nationale toegangspunt napportal.kozut.hu:
// dataset "Útinform datex" (DATEX II v2.3): ongevallen, afsluitingen, werk, obstakels en gewichtslimieten in heel Hongarije.
// Gratis met een account; opslaan, bewerken en publiceren mag (algemene voorwaarden 1-3-2024, punt 13 en 32).
//
// DE LINK STAAT NIET IN GITHUB: elk abonnement heeft een eigen link, die zonder wachtwoord werkt. Hij staat in een apart bestand op de server
// (alleen leesbaar voor root en de gebruiker files), makkelijkst met deploy/hongarije.sh:   /etc/files-vrachtwagens/napportal-hu.env   (ander pad: zet NAPPORTAL_HU_ENV)
//   HU_URL=...
// Zonder link komt er een bestand met static: true en toont de site alleen het rijverbod, de regels en de parkeerplaatsen.
//
// Het bestand is bijna 4 MB en wordt hooguit elke 5 minuten vernieuwd; tussendoor rekenen we met de kopie in cache/hu.json (hooguit 3 uur).
// Het rijverbod rekenen we zelf uit (convert.js), ook als de bron niet werkt. De vrachtwagenparkings staan vast in site/parkings-hu.json (maak-parkings.py).
const fs = require("fs");
const path = require("path");
const { banHU } = require("./convert.js");
const { situationsHU, buildHU } = require("./meldingen.js");
const ROOT = path.join(__dirname, "..", "..");
const DEST = process.env.HU_DEST || path.join(ROOT, "site", "data-hu.json"), CACHE = process.env.HU_CACHE || path.join(ROOT, "cache", "hu.json");
const MIN = 60e3, EVERY = 5 * MIN, KEEP = 180 * MIN, OLD = 24 * 60 * MIN;
// alleen voor de test: een ander adres dan het portaal
const BASE = process.env.NAPPORTAL_HU_BASE || "https://napphub.kozut.hu/";

function link() {
  let s = "";
  try { s = fs.readFileSync(process.env.NAPPORTAL_HU_ENV || "/etc/files-vrachtwagens/napportal-hu.env", "utf8"); } catch (e) { if (e.code !== "ENOENT") throw new Error("bestand met de link niet te lezen (" + e.code + ")"); }
  const u = (s.match(/^[ \t]*HU_URL[ \t]*=[ \t]*["']?([^"'\s#]+)/m) || [])[1] || "";
  if (u && !(u.startsWith(BASE) && /^[\w:/.-]+$/.test(u))) throw new Error("HU_URL is geen link van napphub.kozut.hu");
  return u;
}
function write(f, d) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + ".tmp", JSON.stringify(d));
  fs.renameSync(f + ".tmp", f);
}
const iso = t => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");

async function get(u) {
  const fail = (msg, wait) => Object.assign(new Error(msg), { wait });
  let r, t;
  try {
    // geen redirect volgen: de link mag nooit naar een andere site
    r = await fetch(u, { redirect: "error", headers: { "User-Agent": "files-vrachtwagens" }, signal: AbortSignal.timeout(60000) });
    t = await r.text();
  } catch (e) { throw fail((e.cause && (e.cause.code || e.cause.message)) || e.message); }
  if (r.status === 429) throw fail("HTTP 429 (te vaak opgehaald)", 60 * MIN);
  if ([401, 403, 404].includes(r.status)) throw fail(`HTTP ${r.status} (link klopt niet of het abonnement is weg)`, 30 * MIN);
  if (!r.ok) throw fail("HTTP " + r.status, 10 * MIN);
  return t;
}

async function run() {
  const now = Date.now(), ban = banHU(now), base = { files: [], inc: [], parkings: [], ban }, banTxt = `rijverbod geldt nu${ban.now.length ? "" : " niet"}`;
  let u = "", error = "";
  try { u = link(); } catch (e) { error = e.message; }
  if (!u) {
    fs.rmSync(CACHE, { force: true });
    write(DEST, { gen: iso(now), static: true, ...base });
    if (error) throw new Error(error);
    return `geen link (napportal-hu.env), alleen regels en parkeerplaatsen; ${banTxt}`;
  }
  let c = {};
  try { c = JSON.parse(fs.readFileSync(CACHE, "utf8")) || {}; } catch (e) {}
  if (!(now < c.next)) {
    // een halve minuut speling, anders schuift het ophalen elke keer een ronde op
    c.next = now + EVERY - 30e3;
    try { const s = situationsHU(await get(u)); c.at = Math.min(Date.parse(s.at) || now, now); c.d = s.list; c.ok = now; }
    catch (e) { c.next = now + (e.wait || 5 * MIN); error = "Útinform: " + String(e.message).replaceAll(u, "***"); }
    write(CACHE, c);
  }
  // De getoonde tijd is die van de bron zelf. Die liep op 30-12-2026 niet elke 5 minuten mee, dus een oude tijd bij een gelukte ronde
  // is geen storing: pas na een dag zonder nieuws van de bron, of 3 uur zonder gelukte ronde, halen we de meldingen weg.
  const live = !!c.ok && now - c.ok < KEEP && now - c.at < OLD;
  if (!live) { write(DEST, { gen: iso(now), static: true, ...base }); throw new Error((error || "Útinform: gegevens zijn ouder dan een dag") + ", geen live meldingen op de site"); }
  const b = buildHU(c.d, require("./plaatsen.json"), now), unknown = [...new Set(b.stats.unknown)];
  write(DEST, { gen: iso(c.at), static: false, ...base, files: b.files, inc: b.inc, stats: { ...b.stats, unknown: unknown.slice(0, 20) } });
  const txt = [`${b.files.length} files en ${b.inc.length} meldingen`, banTxt, ...(unknown.length ? ["onbekend: " + unknown.slice(0, 4).join(" | ")] : [])].join(", ");
  if (error) throw new Error(error + ", op de site: " + txt);
  return txt;
}

if (require.main === module) run().then(m => console.log("HU klaar: " + m)).catch(e => { console.error("HU: " + e.message); process.exit(1); });
module.exports = { run };
