// Zwitserland: leest de open RDS-TMC-codetabel van ASTRA (zip met .DAT-bestanden, opentransportdata.swiss, dataset rds-tmc).
// De meldingen en meetpunten van ASTRA noemen alleen een plaatscode; deze tabel geeft daar de coördinaten, naam en het wegnummer bij.
// Alleen de genummerde wegen (A = Autobahn, H = Hauptstrasse) blijven over.
//
// parseTMC(zipBuffer) -> {v, roads: [[wegnummer, begin, eind], ...], pts: {code: [lat, lon, naam, weg-index, vorige code, volgende code, 1 = grenspost]}}
const zlib = require("zlib");

// kleine zip-lezer (Node heeft er zelf geen): {bestandsnaam zonder map: tekst} voor de .DAT-bestanden
function unzip(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("geen zip-bestand");
  const out = {};
  let p = buf.readUInt32LE(e + 16);
  for (let i = buf.readUInt16LE(e + 10); i > 0; i--) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nl);
    if (/\.DAT$/i.test(name)) {
      const s = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28);
      const raw = buf.subarray(s, s + size);
      out[name.split("/").pop().toUpperCase()] = (method ? zlib.inflateRawSync(raw) : raw).toString("utf8");
    }
    p += 46 + nl + xl + cl;
  }
  return out;
}
// tabel met kopregel -> lijst objecten
function table(txt) {
  const l = String(txt || "").replace(/^\ufeff/, "").trim().split(/\r?\n/).map(x => x.split(";"));
  const head = l.shift() || [];
  return l.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ""])));
}

function parseTMC(buf) {
  const f = unzip(buf);
  const names = new Map(table(f["NAMES.DAT"]).map(r => [r.NID, r.NAME]));
  const lines = new Map();
  for (const r of table(f["ROADS.DAT"])) lines.set(r.LCD, r);
  for (const r of table(f["SEGMENTS.DAT"])) lines.set(r.LCD, r);
  const roadRow = lcd => { let r = lines.get(lcd); while (r && r.ROA_LCD && lines.has(r.ROA_LCD)) r = lines.get(r.ROA_LCD); return r; };
  const off = new Map(table(f["POFFSETS.DAT"]).map(r => [r.LCD, r]));
  const out = { v: (table(f["LOCATIONDATASETS.DAT"])[0] || {}).VERSION || "", roads: [], pts: {} };
  const idx = new Map();
  for (const p of table(f["POINTS.DAT"])) {
    const r = roadRow(p.SEG_LCD || p.ROA_LCD);
    if (!r || !/^[AH]\d/.test(r.ROADNUMBER) || !+p.XCOORD || !+p.YCOORD) continue;
    if (!idx.has(r.LCD)) { idx.set(r.LCD, out.roads.length); out.roads.push([r.ROADNUMBER, names.get(r.N1ID) || "", names.get(r.N2ID) || ""]); }
    const o = off.get(p.LCD) || {};
    out.pts[p.LCD] = [+p.YCOORD / 1e5, +p.XCOORD / 1e5, names.get(p.N1ID) || names.get(p.RNID) || "", idx.get(r.LCD), +o.NEG_OFF_LCD || 0, +o.POS_OFF_LCD || 0];
    if (p.TCD === "3" && p.STCD === "15") out.pts[p.LCD].push(1); // Zollstation
  }
  return out;
}

module.exports = { parseTMC };
