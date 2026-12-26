// Maakt scripts/lv/km.json: de kilometerpaaltjes van alle wegen in Letland. Daarmee krijgen meldingen een wegnummer en een kilometer,
// want die staan niet in de live gegevens. Bron: Latvijas Valsts ceļi (CC0), data.gov.lv, dataset "Kilometru stabiņi".
// Alleen nodig om de lijst te verversen: node scripts/lv/maak-km.js [al gedownload bestand]
// Vorm: { "A1": [[km, lat, lon], ...], ... } op volgorde van kilometer
const fs = require("fs"), path = require("path");
(async () => {
  const file = process.argv[2], r = file ? { ok: true, text: async () => fs.readFileSync(file, "utf8") } : await fetch("https://data.lvceli.lv/maps/CSV/CSV_LVC_KM.csv", { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const out = {}, seen = new Set();
  for (const l of (await r.text()).split(/\r?\n/).slice(1)) {
    const m = l.match(/^([\d.]+),([\d.]+),"1","([APV]\d+)",(-?\d+).*"(?:[APV]\d+)km(-?[\d.]+)"/);
    if (!m || +m[5] < 0 || seen.has(m[3] + "|" + m[5])) continue;
    seen.add(m[3] + "|" + m[5]);
    (out[m[3]] = out[m[3]] || []).push([+(+m[5]).toFixed(1), +(+m[1]).toFixed(4), +(+m[2]).toFixed(4)]);
  }
  for (const k in out) out[k].sort((a, b) => a[0] - b[0]);
  const sorted = Object.fromEntries(Object.keys(out).sort((a, b) => a[0].localeCompare(b[0]) || a.slice(1) - b.slice(1)).map(k => [k, out[k]]));
  fs.writeFileSync(path.join(__dirname, "km.json"), JSON.stringify(sorted));
  console.log(Object.keys(out).length + " wegen, " + seen.size + " paaltjes");
})().catch(e => { console.error(e.message); process.exit(1); });
