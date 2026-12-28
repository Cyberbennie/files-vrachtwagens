// Maakt site/tol.json: vrachtwagentol per land (geen prijzen), leesbaar voor andere apps.
// Feiten uit landen.js, uitleg in 12 talen uit site/i18n.js. Draaien na een wijziging in een van beide: node scripts/tol/maak-tol.js
const fs = require("fs"), path = require("path"), vm = require("vm");
const { LANDEN, CHECKED } = require("./landen.js");
const SITE = path.join(__dirname, "..", "..", "site");

function maak() {
  const c = {}; c.window = c;
  vm.runInNewContext(fs.readFileSync(path.join(SITE, "i18n.js"), "utf8"), c);
  const I = c.I18N, countries = {};
  for (const [cc, L] of Object.entries(LANDEN)) {
    const name = {}, text = {};
    for (const l in I) {
      name[l] = I[l].cc[cc].replace(/ \(.*/, "");
      text[l] = (I[l].tol && I[l].tol[cc]) || I[l][cc.toLowerCase()].toll;
    }
    countries[cc] = { name, toll_status: L.rules.length ? "toll" : "none_found", rules: L.rules, text, official_site: L.site, sources: L.src };
  }
  return { format: 1, source: "https://trucktrafficinfo.com", checked: CHECKED, prices_included: false, languages: Object.keys(I), countries };
}
const FILE = path.join(SITE, "tol.json");
const tekst = () => JSON.stringify(maak(), null, 1) + "\n";
module.exports = { maak, tekst, FILE };
if (require.main === module) { fs.writeFileSync(FILE, tekst()); console.log("site/tol.json gemaakt"); }
