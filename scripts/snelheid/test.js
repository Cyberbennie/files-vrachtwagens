// node --test scripts/snelheid/test.js
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { maak, tekst, FILE } = require("./maak-snelheid.js");
const d = maak(), C = d.countries;
const zoek = (cc, regio, dag, ton, voertuig) => C[cc].rules.filter(r => r.region === regio && ton > r.over_t && (r.up_to_t === null || ton <= r.up_to_t) &&
  (r.vehicles === null || r.vehicles.includes(voertuig)) && (r.valid_from === null || dag >= r.valid_from) && (r.valid_until === null || dag <= r.valid_until));

test("site/snelheid.json is bijgewerkt (anders: node scripts/snelheid/maak-snelheid.js)", () => assert.strictEqual(fs.readFileSync(FILE, "utf8"), tekst()));
test("elk land op de site staat erin", () => {
  const op = fs.readFileSync(path.join(path.dirname(FILE), "app.js"), "utf8").match(/const COUNTRIES = \[(.*?)\]/)[1].match(/[A-Z]{2}/g);
  assert.deepStrictEqual(Object.keys(C).sort(), op.sort());
});
test("precies één regel per vrachtwagen, dag en regio", () => {
  for (const cc in C) for (const regio of new Set(C[cc].rules.map(r => r.region))) for (const dag of ["2026-12-29", "2027-03-31", "2027-04-01", "2027-06-01", "2027-12-31", "2028-01-01"])
    for (const ton of [3.51, 7.5, 7.51, 12, 12.1, 40]) for (const v of ["solo", "semi_trailer", "trailer"])
      assert.strictEqual(zoek(cc, regio, dag, ton, v).length, 1, [cc, regio, dag, ton, v].join(" "));
});
test("snelheden zijn geldig", () => {
  for (const cc in C) for (const r of C[cc].rules) for (const [weg, v] of Object.entries(r.limits_kmh))
    assert.ok(v === null ? weg === "motorway" : v >= 30 && v <= 120, cc + " " + weg);
});
test("bekende limieten kloppen", () => {
  const v = (...x) => Object.values(zoek(...x)[0].limits);
  assert.deepStrictEqual(v("NL", null, "2026-12-29", 40, "semi_trailer"), [80, 80, 80, 50]);
  assert.deepStrictEqual(v("DE", null, "2026-12-29", 40, "semi_trailer"), [80, 80, 60, 50]);
  assert.deepStrictEqual(v("BE", "flanders", "2026-12-29", 40, "semi_trailer"), [90, 90, 60, 50]);
  assert.deepStrictEqual(v("BE", "flanders", "2027-12-31", 40, "semi_trailer"), [90, 90, 60, 50]);
  assert.deepStrictEqual(v("BE", "flanders", "2028-01-01", 40, "semi_trailer"), [90, 90, 70, 50]);
  assert.deepStrictEqual(v("BE", "brussels", "2028-01-01", 40, "semi_trailer"), [90, 90, 60, 30]);
  assert.deepStrictEqual(v("BE", "wallonia", "2028-01-01", 40, "semi_trailer"), [90, 90, 60, 50]);
  assert.deepStrictEqual(v("SE", null, "2026-12-29", 40, "semi_trailer"), [80, 80, 80, 50]);
  assert.deepStrictEqual(v("SI", null, "2026-12-29", 40, "semi_trailer"), [80, 80, 70, 50]);
  assert.deepStrictEqual(v("SI", null, "2026-12-29", 18, "solo"), [80, 80, 80, 50]);
  assert.deepStrictEqual(v("HU", null, "2026-12-29", 40, "semi_trailer"), [80, 70, 70, 50]);
  assert.deepStrictEqual(v("RO", null, "2026-12-29", 40, "semi_trailer"), [100, 90, 70, 50]);
  assert.deepStrictEqual(v("RO", null, "2026-12-29", 7.5, "solo"), [90, 85, 70, 50]);
  assert.deepStrictEqual(v("HR", null, "2026-12-29", 40, "semi_trailer"), [90, 80, 80, 50]);
  assert.deepStrictEqual(v("BG", null, "2027-01-01", 40, "semi_trailer"), [90, 90, 80, 50]);
  assert.deepStrictEqual(v("BG", null, "2027-01-01", 7.5, "solo"), [100, 100, 80, 50]);
  assert.deepStrictEqual(v("GR", null, "2027-01-02", 40, "semi_trailer"), [80, 70, 70, 30]);
  assert.deepStrictEqual(v("GR", null, "2027-01-02", 12, "solo"), [85, 80, 80, 30]);
  assert.deepStrictEqual(v("RS", null, "2027-01-02", 40, "semi_trailer"), [90, 70, 70, 50]);
  assert.deepStrictEqual(v("RS", null, "2027-01-02", 7.5, "solo"), [100, 80, 80, 50]);
  assert.deepStrictEqual(v("RS", null, "2027-01-02", 7.5, "trailer"), [90, 70, 70, 50]);
  assert.deepStrictEqual(v("IE", null, "2027-01-02", 40, "semi_trailer"), [90, 80, 80, 50]);
  assert.deepStrictEqual(v("GB", "scotland", "2027-03-31", 40, "semi_trailer"), [60, 50, 40, 30]);
  assert.deepStrictEqual(v("GB", "scotland", "2027-04-01", 40, "semi_trailer"), [60, 60, 50, 30]);
});
test("alle talen compleet", () => {
  for (const l of d.languages) {
    const L = d.labels[l];
    assert.ok(L.title && L.foot && L.col.length === 4, l);
    for (const v of ["solo", "combi", "solo_semi", "trailer"]) assert.ok(L.veh[v], l + v);
    for (const cc in C) { assert.ok(C[cc].name[l], cc + l); if (C[cc].note) assert.ok(C[cc].note[l], cc + l); for (const r of C[cc].rules) if (r.region) assert.ok(L.reg[r.region], l + r.region); }
  }
});
