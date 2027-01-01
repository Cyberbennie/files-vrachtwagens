// node --test scripts/bg/test.js
const test = require("node:test"), assert = require("node:assert");
const { banBG, sofiaUTC, PERIODES } = require("./convert.js");

test("jaarwisseling 2026-2027 zoals bekendgemaakt door API", () => {
  assert.deepStrictEqual(banBG(Date.parse("2027-01-01T10:00:00Z")), { now: [{ k: "out", st: "2027-01-01T07:00:00Z", en: "2027-01-01T12:00:00Z" }], next: { k: "in", st: "2027-01-03T10:00:00Z", en: "2027-01-03T18:00:00Z" } });
  assert.deepStrictEqual(banBG(Date.parse("2027-01-03T12:00:00Z")), { now: [{ k: "in", st: "2027-01-03T10:00:00Z", en: "2027-01-03T18:00:00Z" }], next: null });
});
test("na de laatste bekende periode: niets", () => assert.deepStrictEqual(banBG(Date.parse("2099-01-01")), { now: [], next: null }));
test("omrekenen gelijk aan Europe/Sofia, ook rond de zomertijd", () => {
  for (const d of ["2027-01-03", "2027-03-27", "2027-03-28", "2027-07-02", "2027-10-30", "2027-10-31", "2027-12-23"]) for (const h of [9, 15.5, 22])
    assert.strictEqual(new Date(sofiaUTC(d, h)).toLocaleString("sv", { timeZone: "Europe/Sofia" }), `${d} ${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}:00`);
});
test("periodes zijn geldig", () => { for (const [d, a, b, k] of PERIODES) assert.ok(!isNaN(Date.parse(d)) && a < b && ["out", "in"].includes(k)); });
