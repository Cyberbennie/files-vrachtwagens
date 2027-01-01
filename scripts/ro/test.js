// node --test scripts/ro/test.js
const test = require("node:test"), assert = require("node:assert");
const { banRO, banDaysRO, holidaysRO, easterRO } = require("./convert.js");
const tz = { timeZone: "Europe/Bucharest" }, uur = t => +new Date(t).toLocaleString("en-GB", { ...tz, hour: "2-digit" }), dag = t => new Date(t).toLocaleDateString("sv", tz);
const op = (d, r) => banDaysRO(+d.slice(0, 4)).filter(p => p.r === r && dag(p.st) === d).map(p => `${p.k} ${uur(p.st)}-${uur(p.en)}`).join(", ");
const rij = (r, l) => l.map(d => op(d, r));

test("DN7 rond de jaarwisseling zoals gemeld door CNAIR (alba24.ro, colegu.eu)", () => {
  assert.deepStrictEqual(rij("DN7", ["2026-11-30", "2026-12-01", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-23", "2027-01-24"]),
    ["hol 6-22", "hol 6-22", "eve 18-22", "hol 6-22", "hol 6-22", "", "eve 18-22", "hol 6-22", "hol 6-22", "", "eve 18-22", "hol 6-22", "hol 6-22", "eve 18-22", "hol 6-22"]);
});
test("Pinksteren 2026 zoals gemeld door CNAIR (gds.ro)", () => {
  const d = ["2026-05-30", "2026-05-31", "2026-06-01"];
  assert.deepStrictEqual(rij("DN7", d), ["eve 18-22", "hol 6-22", "hol 6-22"]);
  for (const r of ["A2C", "A2B", "DN39"]) assert.deepStrictEqual(rij(r, d), ["eve 16-22", "hol 6-22", "hol 6-22"]);
});
test("14-17 augustus 2026 zoals gemeld door CNAIR, op vrijdag op de DN39 na", () => {
  const u = r => rij(r, ["2026-08-14", "2026-08-15", "2026-08-16", "2026-08-17"]).map(x => x.replace(/^\w+ /, ""));
  assert.deepStrictEqual(u("A2C"), ["12-22", "6-22", "", ""]);
  assert.deepStrictEqual(u("A2B"), ["16-22", "6-22", "6-22", "12-22"]);
  assert.deepStrictEqual(u("DN7"), ["18-22", "6-22", "6-22", ""]);
  assert.deepStrictEqual(u("DN39"), ["6-22", "6-22", "6-22", ""]);
  assert.deepStrictEqual(u("DN22C"), ["", "", "6-22", ""]);
});
test("gewone weekends alleen in juli en augustus; A2 en DN39 niet in de winter", () => {
  assert.deepStrictEqual(rij("DN7", ["2027-06-26", "2027-07-02", "2027-07-03", "2027-08-29", "2027-09-04"]), ["", "wk 18-22", "wk 6-22", "wk 6-22", ""]);
  for (const r of ["A2C", "A2B", "DN39"]) assert.deepStrictEqual(rij(r, ["2027-01-01", "2027-12-25"]), ["", ""]);
});
test("orthodox Pasen en de 17 feestdagen van 2027", () => {
  assert.deepStrictEqual([2024, 2025, 2026, 2027, 2028].map(y => new Date(easterRO(y)).toISOString().slice(0, 10)), ["2024-05-05", "2025-04-20", "2026-04-12", "2027-05-02", "2028-04-16"]);
  assert.strictEqual(holidaysRO(2027).size, 17);
});
test("brugdagen van 2027", () => assert.deepStrictEqual(rij("DN7", ["2027-01-08", "2027-05-31", "2027-11-29"]), ["br 6-22", "br 6-22", "br 6-22"]));
test("nu en volgende, in winter- en zomertijd en over de jaarwisseling", () => {
  const a = banRO(Date.parse("2027-01-01T12:00:00Z"));
  assert.deepStrictEqual([a.now, a.next], [[{ r: "DN7", k: "hol", st: "2027-01-01T04:00:00Z", en: "2027-01-01T20:00:00Z" }], [{ r: "DN7", k: "hol", st: "2027-01-02T04:00:00Z", en: "2027-01-02T20:00:00Z" }]]);
  const z = banRO(Date.parse("2027-07-04T10:00:00Z"));
  assert.deepStrictEqual(z.now.map(p => p.r).sort(), ["A2B", "DN22C", "DN39", "DN7"]);
  assert.strictEqual(z.now[0].en, "2027-07-04T19:00:00Z");
  assert.strictEqual(banRO(Date.parse("2026-12-31T21:00:00Z")).next[0].st, "2027-01-01T04:00:00Z");
});
test("DN1: doordeweeks 6-22, in het weekend (bijna) de hele dag", () => {
  const nu = s => banRO(Date.parse(s)).dn1.now.map(p => p.r);
  assert.deepStrictEqual(nu("2027-01-05T10:00:00Z"), ["DN1P", "DN1B"]);   // dinsdag 12 uur
  assert.deepStrictEqual(nu("2027-01-05T21:00:00Z"), []);                   // dinsdag 23 uur
  assert.deepStrictEqual(nu("2027-01-08T01:00:00Z"), ["DN1P"]);            // vrijdag 3 uur
  assert.deepStrictEqual(nu("2027-01-09T01:00:00Z"), ["DN1P"]);            // zaterdag 3 uur
  assert.deepStrictEqual(nu("2027-01-10T01:00:00Z"), ["DN1P", "DN1B"]);   // zondag 3 uur
  const p = banRO(Date.parse("2027-01-08T10:00:00Z")).dn1;
  assert.deepStrictEqual(p.now.map(x => x.en), ["2027-01-10T22:00:00Z", "2027-01-08T23:00:00Z"]);
  assert.deepStrictEqual(p.next.map(x => x.r + x.st), ["DN1B2027-01-09T03:00:00Z", "DN1P2027-01-11T04:00:00Z"]);
  // zondag 23.30 uur UTC is in Roemenië al maandag
  assert.deepStrictEqual(nu("2027-01-10T23:30:00Z"), []);
});
