// node --test scripts/tol/test.js
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { maak, tekst, FILE } = require("./maak-tol.js");
const d = maak();

test("site/tol.json is bijgewerkt (anders: node scripts/tol/maak-tol.js)", () => assert.strictEqual(fs.readFileSync(FILE, "utf8"), tekst()));
test("elk land op de site staat erin", () => {
  const app = fs.readFileSync(path.join(path.dirname(FILE), "app.js"), "utf8");
  const op = app.match(/const COUNTRIES = \[(.*?)\]/)[1].match(/[A-Z]{2}/g);
  assert.deepStrictEqual(Object.keys(d.countries).sort(), op.sort());
});
test("elk land heeft een naam en uitleg in alle talen", () => {
  for (const [cc, L] of Object.entries(d.countries)) for (const l of d.languages) assert.ok(L.name[l] && L.text[l], cc + " " + l);
});
test("regels hebben geldige waarden en datums", () => {
  for (const [cc, L] of Object.entries(d.countries)) for (const r of L.rules) {
    assert.ok(["per_km", "per_period", "per_section"].includes(r.system), cc);
    assert.ok(["all_roads", "main_roads", "motorways", "some_motorways", "listed_roads"].includes(r.scope), cc);
    assert.ok(["required", "optional", "not_used"].includes(r.device), cc);
    for (const x of [r.valid_from, r.valid_until]) assert.ok(x === null || /^\d{4}-\d\d-\d\d$/.test(x), cc);
  }
});

// ---- data-tol.json voor de routeplanner
const { maakPlanner } = require("./planner.js");
const P = maakPlanner().landen;
const past = (r, regio, dag, ton, assen, euro, co2) => r.regio === regio && r.van <= dag && (r.tot === null || dag <= r.tot) &&
  (r.bovenTon === null || ton > r.bovenTon) && (r.totEnMetTon === null || ton <= r.totEnMetTon) &&
  (r.assenVan === null || assen >= r.assenVan) && (r.assenTot === null || assen <= r.assenTot) && r.euro.includes(euro) && r.co2.includes(co2);
const zoek = (cc, ...x) => P[cc].tarieven.filter(r => past(r, ...x));

test("planner: precies één tarief per vrachtwagen, dag en regio", () => {
  const REGIO = { NL: [null], LU: [null], DE: [null], BE: ["vlaanderen", "wallonie", "brussel-snelweg", "brussel-stad"] };
  for (const cc in REGIO) for (const regio of REGIO[cc]) for (const dag of ["2026-12-28", "2026-12-31", "2027-01-01", "2027-03-25"])
    for (const ton of [3.6, 7.49, 7.5, 11.99, 12, 17.99, 18, 18.1, 32, 32.1, 40]) for (const assen of [2, 3, 4, 5, 6])
      for (const [euro, co2] of [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5]]) {
        const n = zoek(cc, regio, dag, ton, assen, euro, co2).length;
        assert.strictEqual(n, cc === "LU" && ton < 12 ? 0 : 1, [cc, regio, dag, ton, assen, euro, co2].join(" "));
      }
});
test("planner: bekende tarieven kloppen", () => {
  const p = (...x) => zoek(...x)[0].prijs;
  assert.strictEqual(p("NL", null, "2027-01-01", 40, 5, 6, 1), 0.206);
  assert.strictEqual(p("BE", "vlaanderen", "2027-01-01", 40, 5, 6, 1), 0.297);
  assert.strictEqual(p("BE", "wallonie", "2027-01-01", 40, 5, 6, 1), 0.212);
  assert.strictEqual(p("LU", null, "2027-01-01", 40, 5, 6, 1), 13);
  assert.strictEqual(p("DE", null, "2027-01-01", 40, 5, 6, 1), 0.348);  // tabel van het ministerie (BMV)
  assert.strictEqual(p("DE", null, "2027-01-01", 26, 3, 5, 1), 0.353);  // tabel van Toll Collect
  assert.strictEqual(p("DE", null, "2027-01-01", 40, 5, 6, 5), 0);
});
test("planner: wegnummers zonder spatie en zonder dubbele", () => {
  for (const cc in P) for (const w of P[cc].wegen) {
    assert.strictEqual(new Set(w.nummers).size, w.nummers.length, cc);
    for (const n of w.nummers) assert.match(n, /^[ABNR]\d+[a-z]?$/, cc);
  }
});
