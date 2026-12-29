// node --test scripts/hu/test.js
const test = require("node:test"), assert = require("node:assert");
const { banHU, banDaysHU } = require("./convert.js");
const tz = { timeZone: "Europe/Budapest" }, uur = t => +new Date(t).toLocaleString("en-GB", { ...tz, hour: "2-digit" }), dag = t => new Date(t).toLocaleDateString("sv", tz);
const op = d => banDaysHU(+d.slice(0, 4)).filter(p => dag(p.st) === d).map(p => `${p.k} ${uur(p.st)}-${uur(p.en)}`).join(", ");

test("kerst en nieuwjaar 2026/27 zoals gemeld door MKFE en NiT Hungary", () => {
  for (const d of ["2026-12-24", "2026-12-25", "2026-12-26", "2027-01-01"]) assert.strictEqual(op(d), "hol 6-22", d);
  for (const d of ["2026-12-27", "2027-01-03"]) assert.strictEqual(op(d), "sun 6-22", d);
  for (const d of ["2026-12-31", "2027-01-02"]) assert.strictEqual(op(d), "", d);
});
test("feestdagen van 2027 zoals op magyarsofor.hu en tachocenter.hu", () => {
  assert.deepStrictEqual(banDaysHU(2027).filter(p => p.k === "hol").map(p => dag(p.st).slice(5)),
    ["01-01", "03-15", "03-26", "03-29", "05-01", "05-17", "08-20", "10-23", "11-01", "12-24", "12-25", "12-26"]);
});
test("zaterdag alleen in juli en augustus, vanaf 15 uur", () => {
  assert.deepStrictEqual(["2027-06-26", "2027-07-03", "2027-08-21", "2027-08-28", "2027-09-04"].map(op), ["", "sat 15-22", "sat 15-22", "sat 15-22", ""]);
});
test("winterregel voor Euro 6: 4 november t/m 1 maart", () => {
  const w = d => banDaysHU(+d.slice(0, 4)).find(p => dag(p.st) === d).w;
  assert.deepStrictEqual(["2027-02-28", "2027-03-07", "2027-11-01", "2027-11-07", "2026-03-01"].map(w), [true, false, false, true, true]);
});
test("nu en volgende, ook over de jaarwisseling en in zomertijd", () => {
  assert.deepStrictEqual(banHU(Date.parse("2026-12-29T22:00:00Z")), { now: [], next: [{ k: "hol", st: "2027-01-01T05:00:00Z", en: "2027-01-01T21:00:00Z", w: true }] });
  const z = banHU(Date.parse("2027-07-03T14:00:00Z"));
  assert.deepStrictEqual([z.now[0].k, z.now[0].en, z.next[0].st], ["sat", "2027-07-03T20:00:00Z", "2027-07-04T04:00:00Z"]);
});
