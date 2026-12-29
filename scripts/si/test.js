// node --test scripts/si/test.js
const test = require("node:test"), assert = require("node:assert");
const { banSI, banDaysSI } = require("./convert.js");
const tz = { timeZone: "Europe/Ljubljana" }, uur = t => +new Date(t).toLocaleString("en-GB", { ...tz, hour: "2-digit" });
const op = (jaar, dag) => banDaysSI(jaar).filter(p => new Date(p.st).toLocaleDateString("sv", tz) === `${jaar}-${dag}`).map(p => `${p.k} ${uur(p.st)}-${uur(p.en)}`).join(", ");

test("nieuwjaar: 1 en 2 januari (2026 gemeld door domzalec.si)", () => {
  for (const j of [2026, 2027]) for (const d of ["01-01", "01-02"]) assert.strictEqual(op(j, d), "hol 8-22", j + d);
});
test("Pasen 2023, zoals gemeld door obalaplus.si", () => {
  assert.deepStrictEqual(["04-07", "04-08", "04-09", "04-10"].map(d => op(2023, d)), ["gf 14-22", "", "sun 8-22", "hol 8-22"]);
});
test("vrije dagen van 2024 zoals op promet.si", () => {
  const buitenZondag = banDaysSI(2024).filter(p => p.k === "hol").map(p => new Date(p.st).toLocaleDateString("sv", tz).slice(5));
  assert.deepStrictEqual(buitenZondag, ["01-01", "01-02", "02-08", "04-01", "04-27", "05-01", "05-02", "06-25", "08-15", "10-31", "11-01", "12-25", "12-26"]);
});
test("feestdagen waarop gewerkt wordt tellen niet", () => { for (const d of ["06-08", "08-17", "09-15", "09-23", "11-23"]) assert.strictEqual(op(2027, d), "", d); });
test("zaterdag alleen in het seizoen", () => {
  const zat = "sea 6-16, sat 8-13", rand = (j, l) => l.map(d => op(j, d));
  assert.deepStrictEqual(rand(2024, ["06-22", "06-29", "09-07", "09-14"]), ["", zat, zat, ""]);
  assert.deepStrictEqual(rand(2025, ["06-21", "06-28", "09-06", "09-13"]), ["", zat, zat, ""]);
  assert.deepStrictEqual(rand(2027, ["06-19", "06-26", "09-04", "09-11"]), ["", zat, zat, ""]);
  assert.strictEqual(op(2026, "08-15"), "sea 6-16, hol 8-22");
});
test("nu en volgende, ook over de jaarwisseling en in zomertijd", () => {
  assert.deepStrictEqual(banSI(Date.parse("2026-12-29T15:00:00Z")), { now: [], next: [{ k: "hol", st: "2027-01-01T07:00:00Z", en: "2027-01-01T21:00:00Z" }] });
  assert.deepStrictEqual(banSI(Date.parse("2027-07-02T15:00:00Z")).next.map(p => p.k), ["sea", "sat"]);
  assert.deepStrictEqual(banSI(Date.parse("2027-07-03T06:30:00Z")).now.map(p => p.k), ["sea", "sat"]);
  assert.strictEqual(banSI(Date.parse("2027-07-04T10:00:00Z")).now[0].en, "2027-07-04T20:00:00Z");
});
