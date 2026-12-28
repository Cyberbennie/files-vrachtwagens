// node --test scripts/sk/test.js
const test = require("node:test"), assert = require("node:assert");
const { banSK, banDaysSK } = require("./convert.js");
const op = (jaar, dag) => { const p = banDaysSK(jaar).find(p => new Date(p.st).toLocaleDateString("sv", { timeZone: "Europe/Bratislava" }) === `${jaar}-${dag}`); if (!p) return null;
  const u = t => +new Date(t).toLocaleString("en-GB", { timeZone: "Europe/Bratislava", hour: "2-digit" }); return `${p.k} ${u(p.st)}-${u(p.en)}`; };

test("kerst 2026: eerste dag kort, ertussen niets, laatste dag lang", () => {
  assert.deepStrictEqual(["12-23", "12-24", "12-25", "12-26", "12-27", "12-28"].map(d => op(2026, d)), [null, "hol 9-19", null, null, "sun 6-22", null]);
});
test("losse feestdagen en gewone zondagen", () => {
  for (const d of ["01-01", "01-06", "03-26", "03-29", "09-15", "11-01"]) assert.strictEqual(op(2027, d), "hol 6-22", d);
  for (const d of ["01-03", "03-28", "07-04"]) assert.strictEqual(op(2027, d), "sun 6-22", d);
  assert.strictEqual(op(2027, "05-01"), "hol 9-19");      // zaterdag, zondag erna is ook een rustdag
});
test("geen rustdag: 1 september, 28 oktober, 17 november, en 8 mei en 15 september alleen in 2026", () => {
  for (const d of ["09-01", "10-28", "11-17"]) assert.strictEqual(op(2027, d), null, d);
  for (const d of ["05-08", "09-15"]) assert.strictEqual(op(2026, d), null, d);
  assert.strictEqual(op(2027, "05-08"), "hol 9-19");
});
test("zaterdag alleen in juli en augustus", () => {
  assert.deepStrictEqual(["06-26", "07-03", "08-28", "09-04"].map(d => op(2027, d)), [null, "sum 9-19", "sum 9-19", null]);
});
test("nu en volgende, ook over de jaarwisseling", () => {
  const b = banSK(Date.parse("2026-12-28T15:00:00Z"));
  assert.deepStrictEqual(b, { now: [], next: { k: "hol", st: "2027-01-01T05:00:00Z", en: "2027-01-01T21:00:00Z" } });
  assert.strictEqual(banSK(Date.parse("2027-07-04T10:00:00Z")).now[0].en, "2027-07-04T20:00:00Z");
});
