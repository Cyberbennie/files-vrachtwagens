// Maakt site/snelheid.json: wettelijke maximumsnelheden voor vrachtwagens per land. De site toont ze, en andere apps kunnen het bestand lezen.
// Feiten uit landen.js, woorden uit teksten.js. Draaien na een wijziging: node scripts/snelheid/maak-snelheid.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const { LANDEN, CHECKED } = require("./landen.js");
const TEKST = require("./teksten.js");
const SITE = path.join(__dirname, "..", "..", "site");
const WEG = ["motorway", "expressway", "rural", "urban"];
const op = v => Object.fromEntries(WEG.map((w, i) => [w, v[i]]));

function maak() {
  const c = {}; c.window = c;
  vm.runInNewContext(fs.readFileSync(path.join(SITE, "i18n.js"), "utf8"), c);
  const I = c.I18N, talen = Object.keys(I), countries = {}, labels = {};
  for (const l of talen) {
    const { note, ...rest } = TEKST[l], [england, scotland, wales, northern_ireland] = I[l].gb.reg;
    labels[l] = { ...rest, reg: { ...rest.reg, england, scotland, wales, northern_ireland } };
  }
  for (const [cc, L] of Object.entries(LANDEN)) {
    const unit = L.unit || "km/h", per = t => Object.fromEntries(talen.map(l => [l, t(l)]));
    countries[cc] = {
      name: per(l => I[l].cc[cc].replace(/ \(.*/, "")), unit,
      rules: L.rows.map(r => ({
        region: r.region, over_t: r.min, up_to_t: r.max, vehicles: r.vehicles, valid_from: r.from, valid_until: r.until, limits: op(r.v),
        limits_kmh: op(unit === "mph" ? r.v.map(x => x === null ? null : Math.floor(x * 1.609344)) : r.v),
      })),
      note: L.note ? per(l => TEKST[l].note[L.note]) : null, sources: L.src,
    };
  }
  return { format: 1, source: "https://trucktrafficinfo.com", checked: CHECKED, languages: talen, labels, countries };
}
const FILE = path.join(SITE, "snelheid.json");
const tekst = () => JSON.stringify(maak(), null, 1) + "\n";
module.exports = { maak, tekst, FILE };
if (require.main === module) { fs.writeFileSync(FILE, tekst()); console.log("site/snelheid.json gemaakt"); }
