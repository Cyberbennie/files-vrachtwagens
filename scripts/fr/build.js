// Frankrijk: haalt de open meldingen van Bison Futé op (nationale wegen ZONDER tol, door de DIR beheerd) en schrijft
// site/data-fr.json. Daarnaast, hooguit één keer per week, de vaste lijst met vrachtwagenparkings (site/parkings-fr.json).
// Los te draaien (node scripts/fr/build.js) en wordt ook vanuit scripts/build.js aangeroepen.
//
// Hoe de meldingen binnenkomen: Bison Futé zet elk uur een volledig overzicht neer (content.xml, ~3 MB) en daarnaast
// voor elke wijziging een klein bestand (3739498.xml enz.; het nummer van het nieuwste staat in index.txt).
// We bewaren de meldingen in cache/fr-state.json: één keer per uur het volledige overzicht, daartussen alleen de
// nieuwe kleine bestanden. Zo is de kaart bijna live zonder elke 2 minuten 3 MB op te halen.
// Licentie: Licence Ouverte / Open Licence 2.0 (Etalab). Tolsnelwegen zitten er niet in.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { computeFR, splitSituations, isEnded, banFR } = require("./convert.js");
const { metCodes } = require("../codes.js");

const BASE = "http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/";
const PARK = {
  sca: "https://www.bison-fute.gouv.fr/IMG/xlsx/Donnees_statiques_aire_PL_2025_SCA.xlsx", // tolsnelwegen (2025)
  dir: "https://www.bison-fute.gouv.fr/IMG/ods/Aires_PL_2018_ANC_V2.ods"                  // nationale wegen zonder tol (2018)
};
const ROOT = path.join(__dirname, "..", "..");
const DEST = path.join(ROOT, "site", "data-fr.json");
const DEST_PARK = path.join(ROOT, "site", "parkings-fr.json");
const CACHE = path.join(ROOT, "cache");
const STATE = path.join(CACHE, "fr-state.json");
const SNAP_MS = 60 * 60 * 1000;      // volledig overzicht hooguit eens per uur
const PARK_MS = 7 * 24 * 3600 * 1000; // parkings eens per week
const MAX_DELTAS = 400;               // meer achterstand? dan liever het volledige overzicht

async function get(url, as = "text", tries = 3) {
  for (let i = 1; i <= tries; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("HTTP " + r.status);
      return as === "buf" ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) { if (i === tries) throw new Error(url + ": " + ((e.cause && (e.cause.code || e.cause.message)) || e.message)); await new Promise(res => setTimeout(res, 2000 * i)); }
  }
}

function loadState() { try { return JSON.parse(fs.readFileSync(STATE, "utf8")); } catch (e) { return null; } }
function saveState(s) { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(STATE + ".tmp", JSON.stringify(s)); fs.renameSync(STATE + ".tmp", STATE); }

// een (klein of groot) bestand verwerken: nieuwere versies vervangen, afgelopen meldingen eruit
function apply(state, xml) {
  for (const s of splitSituations(xml)) {
    const old = state.sits[s.id];
    if (old && old.v > s.version) continue;
    if (isEnded(s.xml)) delete state.sits[s.id];
    else state.sits[s.id] = { v: s.version, x: s.xml };
  }
}

async function updateEvents() {
  const idx = +(await get(BASE + "index.txt") || "").trim();
  if (!idx) throw new Error("Bison Futé: index.txt onleesbaar");
  let state = loadState();
  let note = "";
  if (!state || Date.now() - state.snapAt > SNAP_MS || idx - state.feed > MAX_DELTAS || idx < state.feed) {
    const xml = await get(BASE + "content.xml");
    if (!xml || !/publicationTime/.test(xml)) throw new Error("Bison Futé: content.xml onverwacht (" + String(xml).slice(0, 80).replace(/\s+/g, " ") + ")");
    const feed = +((xml.match(/<(?:\w+:)?feedType[^>]*>(\d+)</) || [])[1] || 0);
    state = { snapAt: Date.now(), feed: feed || idx, sits: {} };
    apply(state, xml);
    note = "overzicht + ";
  }
  // kleine updatebestanden sinds de vorige keer, 8 tegelijk
  const nums = [];
  for (let n = state.feed + 1; n <= idx; n++) nums.push(n);
  const texts = new Array(nums.length);
  let missing = 0;
  for (let i = 0; i < nums.length; i += 8) {
    await Promise.all(nums.slice(i, i + 8).map(async (n, j) => { texts[i + j] = await get(BASE + n + ".xml", "text", 2).catch(() => null); }));
  }
  for (const t of texts) { if (t) apply(state, t); else missing++; }
  state.feed = idx;
  saveState(state);
  return { sits: Object.values(state.sits).map(s => s.x), note: `${note}${nums.length} updates${missing ? ` (${missing} niet gevonden)` : ""}` };
}

// ---------- vrachtwagenparkings (xlsx/ods = zip met XML) ----------
function unzip(buf) {
  let eocd = buf.length - 22;
  while (eocd > 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  const n = buf.readUInt16LE(eocd + 10); let off = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(off + 10), csize = buf.readUInt32LE(off + 20);
    const nl = buf.readUInt16LE(off + 28), el = buf.readUInt16LE(off + 30), cl = buf.readUInt16LE(off + 32), lho = buf.readUInt32LE(off + 42);
    const name = buf.toString("utf8", off + 46, off + 46 + nl);
    off += 46 + nl + el + cl;
    const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    const data = buf.subarray(start, start + csize);
    files[name] = () => (method === 0 ? data : zlib.inflateRawSync(data)).toString("utf8");
  }
  return files;
}
const unxml = s => String(s || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
function xlsxRows(buf) {
  const z = unzip(buf);
  const strs = z["xl/sharedStrings.xml"] ? [...z["xl/sharedStrings.xml"]().matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => [...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(x => unxml(x[1])).join("")) : [];
  const col = r => { let n = 0; for (const c of r) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  return [...z["xl/worksheets/sheet1.xml"]().matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(m => {
    const a = [];
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const v = (c[3] || "").match(/<v>([^<]*)<\/v>/);
      let val = v ? unxml(v[1]) : unxml(((c[3] || "").match(/<t[^>]*>([^<]*)/) || [])[1]);
      if (/t="s"/.test(c[2]) && v) val = strs[+v[1]];
      a[col(c[1])] = val;
    }
    return a;
  });
}
function odsRows(buf) {
  const z = unzip(buf);
  const t = z["content.xml"]();
  return [...t.matchAll(/<table:table-row[^>]*>([\s\S]*?)<\/table:table-row>/g)].map(m => {
    const a = [];
    for (const c of m[1].matchAll(/<table:table-cell([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table-cell>)/g)) {
      const rep = Math.min(+((c[1].match(/number-columns-repeated="(\d+)"/) || [])[1] || 1), 30);
      const txt = [...(c[2] || "").matchAll(/<text:p[^>]*>([\s\S]*?)<\/text:p>/g)].map(x => unxml(x[1])).join(" ");
      const val = (c[1].match(/office:value="([^"]+)"/) || [])[1];
      for (let i = 0; i < rep; i++) a.push(val ?? txt);
    }
    return a;
  });
}
// "46°01821, 6°11771" of "48.934051,2.392181" -> [lat, lon] in Frankrijk
function coord(s) {
  const m = String(s || "").replace(/°/g, ".").replace(/\s/g, "").match(/^(-?\d+[.,]\d+)[,;/](-?\d+[.,]\d+)$/);
  if (!m) return null;
  const a = +m[1].replace(",", "."), b = +m[2].replace(",", ".");
  return a > 41 && a < 51.6 && b > -5.6 && b < 10 ? [Math.round(a * 1e4) / 1e4, Math.round(b * 1e4) / 1e4] : null;
}
const roadNr = s => ((String(s || "").match(/\b([AN])\s?0*(\d+[a-z]?)\b/i) || []).slice(1).join("") || "").toUpperCase();
const nm = s => String(s || "").split("::")[0].replace(/\s+/g, " ").replace(/[,\s]+$/, "").trim();
// compact: [lat, lon, naam, weg, plaatsen, beveiligd (1/0)]
function parkings(scaBuf, dirBuf) {
  const out = [];
  if (scaBuf) for (const r of xlsxRows(scaBuf).slice(2)) {
    const c = coord(r[1]); if (!r[0] || !c) continue;
    out.push([c[0], c[1], nm(r[0]), roadNr(r[2]), (+r[3] || 0) + (+r[5] || 0), /^(o|y)/i.test(r[4] || "") ? 1 : 0]);
  }
  if (dirBuf) for (const r of odsRows(dirBuf).slice(1)) {
    const c = coord(r[1]); if (!r[0] || !c) continue;
    out.push([c[0], c[1], nm(r[0]), roadNr(r[2]) || roadNr(r[3]), +r[5] || 0, 0]);
  }
  return out;
}
async function updateParkings() {
  try { if (Date.now() - fs.statSync(DEST_PARK).mtimeMs < PARK_MS) return ""; } catch (e) {}
  const [sca, dir] = await Promise.all([get(PARK.sca, "buf").catch(() => null), get(PARK.dir, "buf").catch(() => null)]);
  if (!sca && !dir) return ", parkings niet opgehaald";
  const list = parkings(sca, dir);
  if (list.length < 200) return `, parkings: te weinig (${list.length}), oude lijst blijft`;
  fs.writeFileSync(DEST_PARK + ".tmp", JSON.stringify({ gen: new Date().toISOString().replace(/\.\d+Z$/, "Z"), cc: "FR", p: list }));
  fs.renameSync(DEST_PARK + ".tmp", DEST_PARK);
  return `, ${list.length} parkings bijgewerkt`;
}

async function run() {
  const ev = await updateEvents();
  if (!ev.sits.length) throw new Error("Bison Futé: geen meldingen");
  const out = computeFR(ev.sits);
  out.ban = banFR();
  fs.writeFileSync(DEST + ".tmp", JSON.stringify(metCodes(out)));
  fs.renameSync(DEST + ".tmp", DEST);
  let pk = "";
  try { pk = await updateParkings(); } catch (e) { pk = ", parkings FOUT: " + e.message; }
  const s = out.stats;
  return `${out.files.length} files, ${out.inc.length} meldingen (${s.situations} situaties, ${ev.note})${pk}`;
}

if (require.main === module) run().then(m => console.log("FR klaar: " + m)).catch(e => { console.error(e); process.exit(1); });
module.exports = { run, parkings, xlsxRows, odsRows, unzip };
