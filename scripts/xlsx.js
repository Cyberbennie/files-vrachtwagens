// Kleine Excel-lezer zonder extra pakketten (xlsx = zip met XML).
// xlsxSheets(buffer) -> per werkblad (op volgorde) een lijst met regels {A: tekst, B: tekst, ...}
const zlib = require("zlib");

function xlsxSheets(b) {
  let e = b.length - 22;
  while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("geen Excel-bestand");
  const files = {};
  for (let o = b.readUInt32LE(e + 16), n = b.readUInt16LE(e + 10); n > 0; n--) {
    const nl = b.readUInt16LE(o + 28), lo = b.readUInt32LE(o + 42), size = b.readUInt32LE(o + 20);
    const name = b.toString("utf8", o + 46, o + 46 + nl), s = lo + 30 + b.readUInt16LE(lo + 26) + b.readUInt16LE(lo + 28);
    if (/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(name)) { const d = b.subarray(s, s + size); files[name] = (b.readUInt16LE(o + 10) ? zlib.inflateRawSync(d) : d).toString("utf8"); }
    o += 46 + nl + b.readUInt16LE(o + 30) + b.readUInt16LE(o + 32);
  }
  const un = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&");
  const texts = x => un([...x.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => m[1]).join(""));
  const ss = [...(files["xl/sharedStrings.xml"] || "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
  const num = n => +n.match(/sheet(\d+)/)[1];
  return Object.keys(files).filter(n => /sheet\d+\.xml$/.test(n)).sort((x, y) => num(x) - num(y)).map(n => [...files[n].matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(r => {
    const o = {};
    for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const v = ((c[3] || "").match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      o[c[1]] = /t="s"/.test(c[2]) ? ss[+v] || "" : /inlineStr/.test(c[2]) ? texts(c[3] || "") : un(v || "");
    }
    return o;
  }));
}
module.exports = { xlsxSheets };
