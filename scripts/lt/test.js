// Test de omzetting voor Litouwen, zonder internet: node --test scripts/lt/test.js
// De voorbeelden hebben de vorm van echte antwoorden van Via Lietuva; de waarden zijn deels verzonnen.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { restrictionsLT, trafficLT, streetLT, detLT, lksLT } = require("./convert.js");
const NOW = Date.parse("2026-12-26T16:00:00Z"), at = min => new Date(NOW + min * 60e3).toISOString();

const LIM = (restrictionType, value = null) => ({ restrictionType, value, transportType: "All" });
const item = (street, restrictions, x = {}) => ({ type: "CONSTRUCTION", subtype: null, startTime: at(-600), endTime: at(600), description: "Kelio remontas.", restrictions, ...x,
  location: { polyline: "54.6270 24.9633 54.6280 24.9600 ", direction: "BOTH_DIRECTIONS", street } });
const conv = (...l) => restrictionsLT(l, [], NOW).inc;
const site = (km, speed, x = {}) => ({ name: "Garliava A5 17,5", roadNr: "A5", roadName: "Kaunas–Marijampolė–Suvalkai*", x: 54.806858, y: 23.848734, km, date: at(-10),
  roadSegments: [{ direction: "FORWARD", kmFrom: km, kmTo: km + 1, winterSpeed: 90, summerSpeed: 90, numberOfVehicles: 80, averageSpeed: speed, trafficType: "heavy", startX: 490710, startY: 6074813, endX: 489848, endY: 6074306, ...x }] });

test("weg, traject en kilometers", () => {
  assert.deepEqual(streetLT("A4 Vilnius–Varėna–Gardinas* 133.862-133.962km."), { road: "A4", route: "Vilnius–Varėna–Gardinas", junction: "", a: 133.862, b: 133.962, slip: false });
  const s = streetLT("0001037004 A01_113.669_04 (Sitkūnų I sankr.) 0.010-0.460km.");
  assert.deepEqual([s.road, s.junction, s.slip], ["A1", "Sitkūnų I sankr.", true]);
});
test("namen en telefoonnummers van aannemers vallen weg", () => {
  assert.equal(detLT('Viaduko remontas. Darbų vykdytojas: UAB "Voorbeeld", tel. Nr.: +37060000000.'), "Viaduko remontas.");
  assert.equal(detLT("Kelio remontas."), "");
});
test("LKS94 naar lat/lon", () => {
  const p = lksLT(490283, 6074560); // midden van het stuk weg bij de teller Garliava
  assert.ok(Math.abs(p[0] - 54.8069) < 0.001 && Math.abs(p[1] - 23.8487) < 0.001, p.join());
});
test("dicht, soms dicht, afrit en grens", () => {
  assert.equal(conv(item("206 Šilutė–Rusnė 0.000-0.081km.", [LIM("roadClosed")]))[0].sub, "Weg dicht");
  const some = conv(item("A16 Vilnius–Prienai–Marijampolė 24.810-25.770km.", [LIM("roadClosed"), LIM("speedLimit", 50)]))[0];
  assert.deepEqual([some.sub, some.ev], ["Wegwerkzaamheden", ["Soms of deels dicht", "max. 50 km/h"]]);
  assert.equal(conv(item("0001002005 A01_012.355_05 (Gariūnų sankr.) 0.100-0.240km.", [LIM("roadClosed")]))[0].sub, "Op- of afrit dicht");
  assert.equal(conv(item("A4 Vilnius–Varėna–Gardinas* 133.862-133.962km.", [LIM("roadClosed")], { type: "HAZARD", subtype: "obstructionType", description: "Raigardo PKP uždarymas." }))[0].sub, "Grensovergang dicht");
});
test("beperkingen voor vrachtwagens", () => {
  const l = conv(item("A12 Ryga*–Šiauliai 12.760-12.860km.", [LIM("weightLimit", 8), LIM("heightLimit", 2.8), LIM("widthLimit", 3.25)], { type: "HAZARD", subtype: "weakBridge" }));
  assert.deepEqual(l.map(x => [x.sub, x.ev[0], x.lorry, x.cause, x.maxw]), [["Gewichtsbeperking", "max. 8 t", true, "Zwakke brug", "3,25"], ["Hoogtebeperking", "max. 2,8 m", true, "Zwakke brug", "3,25"]]);
  assert.equal(conv(item("174 X–Y 1.000-2.000km.", [LIM("heightLimit", 4.9)])).filter(x => x.lorry).length, 0);
});
test("verlopen, toekomstig en onbekend", () => {
  assert.equal(conv(item("A1 X–Y 1.000-2.000km.", [], { endTime: at(-1) }), item("A1 X–Y 3.000-4.000km.", [], { startTime: at(60) })).length, 0);
  assert.equal(restrictionsLT([item("A1 X–Y 1.000-2.000km.", [], { type: "NIEUW" })], [], NOW).stats.unknown.length, 1);
});
test("file uit twee tellers achter elkaar", () => {
  const { files } = trafficLT([site(17, 20), site(18, 10)], [], NOW);
  assert.equal(files.length, 1);
  const f = files[0];
  assert.deepEqual([f.road, f.name, f.len, f.cs, f.delay, f.est], ["A5", "Garliava, km 17–19 → Suvalkai", 2000, 15, 460, true]);
});
test("geen file: gewoon rijden, niet gemeten, oud, weinig verkeer, lage limiet of een teller ernaast die wel rijdt", () => {
  const none = (...s) => assert.equal(trafficLT(s, [], NOW).files.length, 0);
  none(site(17, 85)); none(site(17, 45)); none(site(17, 0)); none(site(17, null)); none({ ...site(17, 10), date: at(-60) }); none({ ...site(17, 10), date: null });
  none(site(17, 10, { numberOfVehicles: 3 })); none(site(17, 30, { winterSpeed: 50 })); none(site(17, 20), site(17.1, 95));
  assert.equal(trafficLT([site(17, 28)], [item("A5 Kaunas–Suvalkai 16.000-20.000km.", [LIM("speedLimit", 30)])], NOW).files.length, 0);
});
