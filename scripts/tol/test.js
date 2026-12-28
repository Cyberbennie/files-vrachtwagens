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
