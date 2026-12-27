// Test de omzetting voor Finland, zonder internet: node --test scripts/fi/test.js
// De voorbeelden hebben de vorm van echte antwoorden van Digitraffic; de waarden zijn deels verzonnen.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { messagesFI, trafficFI, lineFI, detFI } = require("./convert.js");
const NOW = Date.parse("2026-12-26T16:00:00Z"), at = min => new Date(NOW + min * 60e3).toISOString();

let id = 0;
const point = (road, name, distance = 1000) => ({ municipality: "Turku", province: "Varsinais-Suomi", roadAddress: road ? { road, roadSection: 5, distance } : {}, ...(road ? {} : { roadName: "Testikatu" }), alertCLocation: { name } });
const item = (road, a = {}, p = {}) => ({ type: "Feature", geometry: { type: "LineString", coordinates: [[22.30, 60.45], [22.31, 60.45], [22.32, 60.45]] },
  properties: { situationId: "GUID" + ++id, situationType: "traffic announcement", trafficAnnouncementType: "general", contact: { phone: "02002100", email: "x@example.com" }, ...p,
    announcements: [{ language: "fi", title: "Tie 1, Turku. Liikennetiedote. ", locationDetails: { roadAddressLocation: { primaryPoint: point(road, "Kupittaa"), secondaryPoint: point(road, "Jaani", 3000), direction: "both" } }, features: [], roadWorkPhases: [], timeAndDuration: { startTime: at(-600), endTime: at(600) }, ...a }] } });
const phase = (restr, x = {}) => ({ timeAndDuration: { startTime: at(-60), endTime: at(60) }, restrictions: restr.map(([type, quantity]) => ({ type, restriction: { name: type, quantity } })), ...x });
const work = (road, phases, a = {}) => item(road, { roadWorkPhases: phases, ...a }, { situationType: "road work", trafficAnnouncementType: null });
const conv = (...l) => messagesFI([{ features: l }], NOW).inc;
const F = (name, quantity, unit) => ({ name, quantity, unit });

test("weg dicht, met naam, tijden en omleiding", () => {
  const [x] = conv(item(2250, { features: [F("Tie on suljettu liikenteeltä"), { name: "Kiertotien kuvaus", description: "Kiertotie teiden 9 ja 2254 kautta" }], comment: "Siltatyö. Puh. 040 123 4567" }));
  assert.deepEqual([x.cc, x.road, x.hw, x.t, x.sub, x.name, x.both, x.st, x.en], ["FI", "2250", false, "Afsluiting", "Weg dicht", "Turku, Kupittaa – Jaani", true, "2026-12-26T06:00:00Z", "2026-12-27T02:00:00Z"]);
  assert.equal(x.det, "Siltatyö. · Kiertotie teiden 9 ja 2254 kautta");
  assert.ok(!/02002100|example/.test(JSON.stringify(x)));
});
test("beperkingen: alleen als een gewone vrachtwagen er iets van merkt", () => {
  const h = v => conv(item(1, { features: [F("Ajokaistoja suljettu liikenteeltä"), F("Ajoneuvon suurin sallittu korkeus", v, "m")] }));
  assert.deepEqual([h(4.1)[0].sub, h(4.1)[0].lorry, h(4.1)[0].ev, h(4.1)[0].road], ["Hoogtebeperking", true, ["max. 4,1 m", "Rijstrook dicht"], "1"]);
  assert.deepEqual([h(4.5)[0].sub, h(4.5)[0].lorry], ["Rijstrook dicht", false]);
  const w = conv(item(3141, { features: [F("Ajoneuvon suurin sallittu massa", 12, "t"), F("Kelirikko")] }, { situationType: "weight restriction", trafficAnnouncementType: null }))[0];
  assert.deepEqual([w.sub, w.ev, w.det], ["Gewichtsbeperking", ["max. 12 t"], "Kelirikko"]);
  assert.equal(conv(work(4, [phase([["vehicle width limit", 3.5]])]))[0].maxw, "3,5");
});
test("veerpont", () => {
  assert.equal(conv(item(9452, { features: [F("Lauttaliikenne on keskeytetty")] }))[0].sub, "Veerpont vaart niet");
  const [x] = conv(item(15147, { title: "Tie 15147, eli Hirvensalon tie. ", features: [F("Lautan kantavuus on muuttunut")], comment: "Käytössä 44 tonnin lossi. Ajoneuvon max pituus 25 m." }));
  assert.deepEqual([x.sub, x.lorry, x.ev], ["Gewichtsbeperking", true, ["max. 44 t"]]);
});
test("werk: dicht, deels dicht en alleen de fase van nu", () => {
  assert.equal(conv(work(11443, [phase([["road closed"], ["detour"], ["speed limit", 40]])]))[0].sub, "Weg dicht");
  const [x] = conv(work(40, [phase([["road closed"]]), phase([["single lane closed"], ["speed limit", 30]])]));
  assert.deepEqual([x.sub, x.ev], ["Wegwerkzaamheden", ["Soms of deels dicht", "Rijstrook dicht", "max. 30 km/h"]]);
  assert.deepEqual(conv(work(40, [phase([["road closed"]], { timeAndDuration: { startTime: at(600) } }), phase([["speed limit", 50]])]))[0].ev, ["max. 50 km/h"]);
  assert.equal(conv(work(40, [phase([["road closed"]], { timeAndDuration: { startTime: at(600) } })])).length, 0);
});
test("klein werk valt weg", () => {
  assert.equal(conv(work(2250, [phase([["single lane closed"]])]), work(140, [phase([["speed limit", 50]])]), work(1, [phase([["speed limit", 50]], { comment: "Työ tehdään kevyen liikenteen väylällä" })])).length, 0);
  assert.equal(conv(work(140, [phase([["traffic lights"]])])).length, 1);
});
test("ongeval, zwaar transport, straat zonder nummer, voorbij en ingetrokken", () => {
  assert.equal(conv(item(3, { title: "Tie 3, Tampere. Liikenneonnettomuus. " }, { trafficAnnouncementType: "accident report" }))[0].t, "Ongeval");
  assert.equal(conv(item(3, {}, { trafficAnnouncementType: "PRELIMINARY_ACCIDENT_REPORT" }))[0].t, "Ongeval");
  assert.equal(conv(item(4, {}, { situationType: "exempted transport", trafficAnnouncementType: null }))[0].sub, "Exceptioneel transport");
  const [s] = conv(item(0, { features: [F("Liikennejärjestelyt ovat muuttuneet")], comment: "Hirviä tiellä" }));
  assert.deepEqual([s.road, s.hw, s.sub, s.name], ["", false, "Dieren op de weg", "Turku, Testikatu, Kupittaa – Jaani"]);
  assert.equal(conv(item(3, {}, { trafficAnnouncementType: "ended" }), item(3, { timeAndDuration: { startTime: at(-60), endTime: at(-1) } }), item(3, { timeAndDuration: { startTime: at(60) } })).length, 0);
});
test("dezelfde afsluiting in twee lijsten komt er één keer in", () => {
  assert.equal(conv(item(2250, { features: [F("Tie on suljettu liikenteeltä")] }), work(2250, [phase([["road closed"]])])).length, 1);
});
test("lijn: aansluitende stukken aan elkaar, de langste blijft, lat voor lon", () => {
  const l = lineFI({ type: "MultiLineString", coordinates: [[[25, 60], [25.01, 60]], [[25.01, 60], [25.02, 60]], [[25, 60.001], [25.005, 60.001]]] });
  assert.deepEqual(l, [[60, 25], [60, 25.01], [60, 25.02]]);
  assert.deepEqual(lineFI({ type: "Point", coordinates: [25, 60] }), [[60, 25]]);
  assert.deepEqual(lineFI(null), []);
});
test("telefoonnummers en adressen vallen weg, wegnummers en datums blijven", () => {
  assert.equal(detFI("Tie 9 suljettu 16.11.-31.12. Lisätietoja +358 40 123 4567, info@example.com https://x.fi/a"), "Tie 9 suljettu 16.11.-31.12. Lisätietoja ,");
});

// drie meetpunten op weg 101, ongeveer 1,1 km uit elkaar
const P = [[1, 101, 100, 60.23, 24.80, "Helsinki, Aa", "Itäkeskus", "Tapiola", 80, 80], [2, 101, 1200, 60.23, 24.82, "Helsinki, Bee", "Itäkeskus", "Tapiola", 80, 80], [3, 101, 2300, 60.23, 24.84, "Vantaa, Cee", "Itäkeskus", "Tapiola", 80, 80]];
const tms = (s, v, x = {}) => ({ id: s, sensorValues: [1, 2].flatMap(d => [{ name: "KESKINOPEUS_5MIN_LIUKUVA_SUUNTA" + d, value: d === (x.dir || 1) ? v : 80, measuredTime: x.t || at(-1) }, { name: "OHITUKSET_5MIN_LIUKUVA_SUUNTA" + d, value: x.n ?? 1200, measuredTime: at(-1) }]) });
const files = (stations, lists, points = P) => trafficFI({ stations }, points, NOW, lists).files;
test("één langzaam punt: file zonder lengte", () => {
  const l = files([tms(1, 80), tms(2, 12), tms(3, 80)]);
  assert.equal(l.length, 1);
  assert.deepEqual([l[0].road, l[0].name, l[0].nd, l[0].len, l[0].delay, l[0].cs, l[0].ty], ["101", "Helsinki, Bee → Itäkeskus", true, 0, 0, 12, "Stilstaand verkeer"]);
});
test("punten achter elkaar: lengte en geschatte vertraging, in de rijrichting", () => {
  const [f] = files([tms(1, 20, { dir: 2 }), tms(2, 20, { dir: 2 }), tms(3, 80)]);
  assert.deepEqual([f.name, f.nd, f.est, f.cs], ["Helsinki, Bee – Aa → Tapiola", undefined, true, 20]);
  assert.ok(Math.abs(f.len - 1105) < 10 && Math.abs(f.delay - 149) < 3, f.len + " " + f.delay);
  assert.equal(files([tms(1, 20), tms(2, 70), tms(3, 20)]).length, 2);
});
test("geen file: gewoon rijden, weinig auto's, oud, niet gemeten, lage limiet, onbekend punt of een teller ernaast die wel rijdt", () => {
  const none = (s, l, p) => assert.equal(files([].concat(s), l, p).length, 0);
  none(tms(2, 60)); none(tms(2, 10, { n: 60 })); none(tms(2, 10, { t: at(-20) })); none(tms(2, 0)); none(tms(9, 10));
  none(tms(2, 30), [], [[...P[1].slice(0, 8), 50, 50]]);
  none(tms(2, 28), [{ features: [work(101, [phase([["speed limit", 30]], { locationDetails: { roadAddressLocation: { primaryPoint: { roadAddress: { road: 101, roadSection: 0, distance: 1000 } } } } })])] }]);
  none([tms(2, 10), tms(4, 80)], [], [P[1], [4, 101, 1250, 60.23, 24.821, "Helsinki, Bee", "Itäkeskus", "Tapiola", 80, 80]]);
});
test("telpunten.json is bruikbaar", () => {
  const l = require("./telpunten.json");
  assert.ok(l.length > 400);
  for (const x of l) assert.ok(x.length === 10 && x[1] > 0 && x[1] < 20000 && x[3] > 59.4 && x[3] < 70.2 && x[4] > 19 && x[4] < 31.7 && x[5].length > 1, JSON.stringify(x));
});
