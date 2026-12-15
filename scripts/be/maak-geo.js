// Eenmalig: maakt scripts/be/geo.json met de grote Belgische wegen (wegnummer) en plaatsnamen.
// De Vlaamse feed noemt geen wegnummer of plaats; die zoeken we op aan de hand van de coördinaten.
// Bronnen: Natural Earth 10m roads (publiek domein) en de lijst Belgische postcodes met coördinaten
// van github.com/jief/zipcode-belgium (namen van bpost, coördinaten uit OpenStreetMap).
// Draaien: node scripts/be/maak-geo.js
const fs = require("fs");
const path = require("path");
const ROADS = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_roads.geojson";
const ZIPS = "https://raw.githubusercontent.com/jief/zipcode-belgium/master/zipcode-belgium.json";
const BOX = [2.4, 49.4, 6.5, 51.6]; // België met een randje
const inBox = ([x, y]) => x > BOX[0] && x < BOX[2] && y > BOX[1] && y < BOX[3];
const r4 = x => Math.round(x * 1e4) / 1e4;
const dist = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(a[1] * Math.PI / 180) * 111320, (a[1] - b[1]) * 110540);

(async () => {
  const roads = await (await fetch(ROADS)).json();
  const out = { wegen: [], plaatsen: [] };
  for (const f of roads.features) {
    const p = f.properties, g = f.geometry;
    if (!/Highway/.test(p.type || "")) continue;
    // Belgen zeggen R0 en niet E19 op de ring; verder het E-nummer, anders het eigen nummer
    const l1 = (p.label || "").trim(), l2 = (p.label2 || "").trim();
    const ref = /^R\d/.test(l2) ? l2 : l1 || l2;
    if (!/^[AERN]\d/.test(ref)) continue;
    const lines = g.type === "LineString" ? [g.coordinates] : g.coordinates;
    for (const line of lines) {
      if (!line.some(inBox)) continue;
      // punten om de ~250 m, zodat 'dichtstbijzijnde punt' goed genoeg is
      const pts = [line[0]];
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], n = Math.max(1, Math.ceil(dist(a, b) / 250));
        for (let k = 1; k <= n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
      }
      out.wegen.push([ref, pts.filter(inBox).map(([x, y]) => [r4(y), r4(x)])]);
    }
  }
  const seen = new Set();
  for (const z of await (await fetch(ZIPS)).json()) {
    const name = String(z.city || "").trim(), k = name.toLowerCase();
    if (!name || seen.has(k) || !isFinite(z.lat) || !isFinite(z.lng)) continue;
    seen.add(k);
    out.plaatsen.push([name.replace(/\b(\w)(\w*)/g, (m, a, b) => m === m.toUpperCase() && m.length > 1 ? a + b.toLowerCase() : m), r4(+z.lat), r4(+z.lng)]);
  }
  fs.writeFileSync(path.join(__dirname, "geo.json"), JSON.stringify(out));
  console.log(out.wegen.length + " wegstukken, " + out.plaatsen.length + " plaatsen");
})();
