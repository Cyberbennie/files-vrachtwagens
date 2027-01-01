// node --test scripts/hr/test.js
const test = require("node:test"), assert = require("node:assert");
const { banHR, banDaysHR } = require("./convert.js");
const tz = { timeZone: "Europe/Zagreb" }, uur = t => +new Date(t).toLocaleString("en-GB", { ...tz, hour: "2-digit" }), dag = t => new Date(t).toLocaleDateString("sv", tz);
const kust = y => Object.fromEntries(banDaysHR(y).filter(p => p.r === "KUST").map(p => [dag(p.st), `${uur(p.st)}-${uur(p.en)}`]));

test("heel 2026 gelijk aan de kalender van HAK (hak_kalendar_zabrana_za_teretna_vozila_2026.pdf)", () => {
  const K = { "01-01": 14, "01-05": 15, "01-06": 14, "04-03": 15, "04-04": 15, "04-05": 14, "04-06": 14, "04-30": 15, "05-01": 14, "05-03": 12, "05-29": 15, "05-30": 14, "05-31": 12,
    "06-03": 15, "06-04": 14, "06-19": 15, "08-04": 15, "08-05": 14, "08-14": 15, "08-15": 14, "08-16": 12, "10-30": 15, "11-01": 14, "11-17": 15, "11-18": 14, "12-24": 15, "12-25": 14, "12-26": 14, "12-27": 12, "12-31": 15 };
  const want = Object.fromEntries(Object.entries(K).map(([d, h]) => ["2026-" + d, h + "-23"]));
  for (const z of ["06-20", "06-27", "07-04", "07-11", "07-18", "07-25", "08-01", "08-08", "08-22", "08-29", "09-05", "09-12"]) want["2026-" + z] = "4-14";
  for (const z of ["06-21", "06-28", "07-05", "07-12", "07-19", "07-26", "08-02", "08-09", "08-23", "08-30", "09-06", "09-13"]) want["2026-" + z] = "12-23";
  // maandag 22 juni: de kalender zegt 12-23, de regel (en elke andere feestdag in de kalender) 14-23
  want["2026-06-22"] = "14-23";
  assert.deepStrictEqual(kust(2026), Object.fromEntries(Object.entries(want).sort()));
});
test("2025 zoals gemeld door HAK (nacional.hr 18-6-2025, istra24.hr)", () => {
  const k = kust(2025);
  assert.deepStrictEqual(["06-18", "06-19", "06-21", "06-22", "08-14", "08-15", "08-16", "08-17"].map(d => k["2025-" + d]), ["15-23", "14-23", "4-14", "12-23", "15-23", "14-23", "4-14", "12-23"]);
});
test("begin 2027 zoals gemeld (lika-express.hr, logistika.ba), en Pasen op 28 maart", () => {
  const k = kust(2027);
  assert.deepStrictEqual(Object.entries(k).slice(0, 8), [["2027-01-01", "14-23"], ["2027-01-03", "12-23"], ["2027-01-05", "15-23"], ["2027-01-06", "14-23"], ["2027-03-26", "15-23"], ["2027-03-27", "15-23"], ["2027-03-28", "14-23"], ["2027-03-29", "14-23"]]);
});
test("D2: elke zondag 6-22, ook rond de zomertijd", () => {
  const l = banDaysHR(2027).filter(p => p.r === "D2");
  assert.strictEqual(l.length, 52);
  for (const p of l) assert.deepStrictEqual([new Date(p.st).getUTCDay(), uur(p.st), uur(p.en)], [0, 6, 22]);
});
test("nu en hierna", () => {
  const b = banHR(Date.parse("2027-01-01T14:00:00Z"));
  assert.deepStrictEqual(b, { now: [{ r: "KUST", k: "hol", st: "2027-01-01T13:00:00Z", en: "2027-01-01T22:00:00Z" }],
    next: [{ r: "D2", k: "d2", st: "2027-01-03T05:00:00Z", en: "2027-01-03T21:00:00Z" }, { r: "KUST", k: "we", st: "2027-01-03T11:00:00Z", en: "2027-01-03T22:00:00Z" }] });
  assert.strictEqual(banHR(Date.parse("2026-12-31T23:30:00Z")).next[0].st, "2027-01-01T13:00:00Z");
});
