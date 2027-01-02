// Test voor de Servische meldingen: node --test scripts/rs/test.js
const test = require("node:test"), assert = require("node:assert");
const { itemsRS, buildRS, placeRS, roadRS } = require("./convert.js");
const roads = require("./wegen.json");
const NOW = Date.parse("2027-01-02T12:00:00Z"), HEAD = "point\ttitle\tdescription\ticonSize\ticonOffset\ticon\n";
const one = (title, text, p = "-4294,2731", now = NOW) => buildRS(itemsRS(HEAD + [p, title, text, "50,50", "-25,-35", "x.png"].join("\t") + "\n"), roads, now).inc[0];

test("plek op het plaatje wordt een plek op de goede weg", () => {
  // brug Bogojevo-Erdut en grens Preševo
  const near = (a, b, d) => assert.ok(Math.abs(a[0] - b[0]) < d && Math.abs(a[1] - b[1]) < d, String(a));
  near(placeRS(866, -1274), [45.53, 19.1], 0.05);
  near(placeRS(4046, -6873), [42.27, 21.7], 0.05);
});
test("wegnummers, ook met Cyrillische letters die op Latijnse lijken", () => {
  assert.strictEqual(roadRS("na državnom putu I A reda broj 5, petlja").road, "A5");
  assert.strictEqual(roadRS("državnom putu I M reda broj 7").road, "M7");
  assert.strictEqual(roadRS("državnom putu I B reda 21, deonica").road, "21");
  assert.strictEqual(roadRS("državnom putu II A reda broj 130").road, "130");
  const x = one("RADOVI: 28.12.2026.Izmenа režimа sаobrаćаjа nа držаvnom putu I A redа broj 5, petljа Adrаni", "Od 31.12.2026. godine zа sаobrаćаj će biti zаtvorenа zаustаvnа trаkа.<br><br>Molimo učesnike u saobraćaju da uspore.");
  assert.deepStrictEqual([x.road, x.name, x.sub, x.ev, x.st, x.hw], ["A5", "petlja Adrani", "Wegwerkzaamheden", ["Vluchtstrook dicht"], "2026-12-30T23:00:00Z", undefined]);
  assert.ok(!/Molimo|[\u0400-\u04ff]/.test(x.det));
});
test("gewichtsgrens: de grens zelf, niet die van de omleiding", () => {
  const x = one("ZABRANE: 10.3.2025. Zabrana saobraćaja za vozila čija ukupna masa prelazi 7,5 tona, na državnom putu I B reda broj 17, GP Erdut/Bogojevo, na mostu Erdut II", "Alternativa: most kod Bačke Palanke, zabrana za mase koja prelazi 24 tone.", "-1274,866");
  assert.deepStrictEqual([x.lorry, x.sub, x.ev, x.road, x.name], [true, "Gewichtsbeperking", ["max. 7,5 t"], "17", "Erdut/Bogojevo, na mostu Erdut II"]);
  const y = one("ZABRANE: 11.3.2025. Zabrana saobraćaja svim vozilima čija najveća dopuštena masa prelazi 24 tone, most kod Bačke Palanke", "Alternativni pravac je državni put I A 3 prelaz Batrovci.", "-1774,1234");
  assert.deepStrictEqual([y.ev, y.road, y.name], [["max. 24 t"], "", "most kod Bačke Palanke"]);
});
test("afsluiting: einddatum, voorbij, nog niet begonnen, en met omleiding ernaast", () => {
  const T = "OBUSTAVE: 30.12.2026. Obustava saobraćaja na državnom putu II B reda broj 397, Slatinska reka – Štubik", D = "Do 29.1.2027. godine, na snazi će biti obustava saobraćaja, zbog radova.";
  const x = one(T, D, "-3259,4858");
  assert.deepStrictEqual([x.sub, x.cause, x.en, x.hw], ["Weg dicht", "Wegwerkzaamheden", "2027-01-29T23:00:00Z", false]);
  assert.strictEqual(one(T, D, "-3259,4858", Date.parse("2027-02-01T00:00:00Z")), undefined);
  assert.strictEqual(one(T, "Od 5.1.2027. godine na snazi će biti obustava.", "-3259,4858"), undefined);
  assert.strictEqual(one(T, "Na devijaciji se saobraćaj odvija naizmeničnim propuštanjem vozila.", "-3259,4858").sub, "Wegwerkzaamheden");
});
test("een weg die open gaat is geen melding, een onbekend soort wel", () => {
  assert.strictEqual(one("RADOVI: 31.12.2026. PUŠTANJE U SAOBRAĆAJ POSLEDNJE DEONICE", "tekst"), undefined);
  assert.strictEqual(one("MAGLA: 1.1.2027. Državni put I B reda broj 22, Kraljevo", "tekst").sub, "Verkeersmelding");
  assert.throws(() => itemsRS("<html>storing</html>"));
});
