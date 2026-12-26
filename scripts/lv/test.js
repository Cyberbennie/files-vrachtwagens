// Test de omzetting voor Letland, zonder internet: node --test scripts/lv/test.js
// De voorbeelden hebben de vorm van de voorbeeldbestanden op transportdata.gov.lv; de waarden zijn deels verzonnen.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const { execFile } = require("child_process");
const { situationsLV, restrictionsLV, buildLV, roadLV, noteLV } = require("./convert.js");
const KM = require("./km.json"), TOWNS = require("./plaatsen.json");
const NOW = Date.parse("2026-12-26T16:00:00Z"), at = min => new Date(NOW + min * 60e3).toISOString();
let n = 0;

const post = (road, km) => KM[road].find(q => q[0] === km).slice(1);
const pt = (a, b) => `<loc:openlrCoordinates> <loc:latitude>${a}</loc:latitude> <loc:longitude>${b}</loc:longitude> </loc:openlrCoordinates>`;
const rec = (type, extra, pts, x = {}) => `<sit:situation id="s"><sit:situationRecord version="1" id="${x.id || "r" + ++n}" xsi:type="sit:${type}">
  <sit:source><com:sourceName><com:values><com:value>LVC satiksmes informācijas centrs</com:value></com:values></com:sourceName></sit:source>
  <sit:validity><com:validityStatus>active</com:validityStatus><com:overrunning>true</com:overrunning><com:validityTimeSpecification><com:overallStartTime>${x.st || at(-60)}</com:overallStartTime>${x.en ? `<com:overallEndTime>${x.en}</com:overallEndTime>` : ""}</com:validityTimeSpecification></sit:validity>
  ${x.com ? `<sit:generalPublicComment><sit:comment><com:values><com:value>${x.com}</com:value></com:values></sit:comment></sit:generalPublicComment>` : ""}
  <sit:locationReference>${pts.map(p => pt(...p)).join("")}</sit:locationReference>${extra}</sit:situationRecord></sit:situation>`;
const feed = (...r) => `<d2:payload xmlns:d2="http://datex2.eu/schema/3/d2Payload" xsi:type="sit:SituationPublication">${r.join("")}</d2:payload>`;
const CLOSED = "<sit:roadOrCarriagewayOrLaneManagementType>roadClosed</sit:roadOrCarriagewayOrLaneManagementType>";
const conv = (...r) => buildLV(situationsLV(feed(...r)), KM, TOWNS, NOW);

test("weg dicht, met wegnummer, kilometer, plaats en opmerking", () => {
  const { inc } = conv(rec("RoadOrCarriagewayOrLaneManagement", CLOSED, [post("A2", 100)], { com: "Avārija &amp; apbraucamais ceļš, tālr. +371 26 123 456" }));
  assert.equal(inc.length, 1);
  assert.deepEqual([inc[0].cc, inc[0].road, inc[0].t, inc[0].sub, inc[0].en], ["LV", "A2", "Afsluiting", "Weg dicht", ""]);
  assert.match(inc[0].name, /^\S.*, km 100 \(Rīga–Sigulda–Veclaicene\)$/);
  assert.equal(inc[0].det, "Avārija & apbraucamais ceļš,");
});
test("werk: omgewisselde lengte en breedte, kilometerstuk en lijn", () => {
  const r = conv(rec("MaintenanceWorks", "<sit:roadMaintenanceType>roadworks</sit:roadMaintenanceType>", [100, 101, 102].map(k => post("A2", k).reverse()))).inc[0];
  assert.equal(r.sub, "Wegwerkzaamheden");
  assert.match(r.name, /km 100–102/);
  assert.equal(r.line.length, 3);
  assert.ok(r.p[0] > 55 && r.p[1] < 29);
});
test("werk op een lokale weg, verlopen, nog niet begonnen, buiten Letland en dubbel: niet tonen", () => {
  const v = KM.V1[2].slice(1), a = post("A6", 100), acc = "<sit:accidentType>accident</sit:accidentType>";
  const { inc, stats } = conv(rec("ConstructionWorks", "", [v]), rec("Accident", acc, [a], { en: at(-1) }), rec("Accident", acc, [a], { st: at(60) }), rec("Accident", acc, [[58.8344, 20.7675]]),
    rec("Accident", acc, [a], { id: "x" }), rec("Accident", acc, [a], { id: "x" }), rec("Accident", acc, [a], { id: "y" }));
  assert.equal(inc.length, 1);
  assert.equal(inc[0].t, "Ongeval");
  assert.equal(stats.skipped, 5);
});
test("obstakels, pech en onbekende soorten", () => {
  const p = [post("A6", 120)], q = [post("A9", 60)], s = [post("A12", 40)], u = [post("A10", 60)];
  const { inc, stats } = conv(rec("AnimalPresenceObstruction", "<sit:trafficConstrictionType>carriagewayBlocked</sit:trafficConstrictionType><sit:animalPresenceType>largeAnimalsOnTheRoad</sit:animalPresenceType>", p),
    rec("VehicleObstruction", "<sit:vehicleObstructionType>vehicleOnFire</sit:vehicleObstructionType>", q), rec("EnvironmentalObstruction", "<sit:trafficConstrictionType>roadPartiallyObstructed</sit:trafficConstrictionType><sit:environmentalObstructionType>fallenTrees</sit:environmentalObstructionType>", s),
    rec("IetsNieuws", "", u));
  assert.deepEqual(inc.map(x => [x.t, x.sub, x.cause, x.ev.join()]), [["Obstakel op de weg", "", "Dieren op de weg", "Rijbaan dicht"], ["Gestrand voertuig", "", "Voertuigbrand", ""], ["Obstakel op de weg", "", "Boom op de weg", "Soms of deels dicht"], ["Obstakel op de weg", "Verkeersmelding", "", ""]]);
  assert.deepEqual(stats.unknown, ["IetsNieuws"]);
});
test("hoogte en gewicht: weg uit de code, afrit, hoge viaducten niet", () => {
  const f = (p, x) => ({ type: "Feature", properties: { startDate: at(-9999), endDate: at(9999), restrictionType: "permanent", id: "b" + ++n, ...x }, geometry: { type: "Point", coordinates: [p[1], p[0]] } });
  const { list, unknown } = restrictionsLV({ features: [
    f([57.1172, 24.6399], { restrictionClass: "heightRestrictions", heightRestrictionInMeters: 5.5, street: "A3_I", start: "0.008" }),
    f([57.3308, 24.4573], { restrictionClass: "heightRestrictions", heightRestrictionInMeters: 4.2, street: "A1_I", start: "38.83", notes: "Pārvads pār A1" }),
    f([56.9216, 23.914], { restrictionClass: "heightRestrictions", heightRestrictionInMeters: 4.4, street: "A9RA5C1623_I", start: 0.625 }),
    f([56.3593, 28.1431], { restrictionClass: "weightRestrictions", weightRestrictionInTons: 12 }),
    f([56.3593, 28.1431], { restrictionClass: "ietsAnders" })] });
  const { inc } = buildLV(list, KM, TOWNS, NOW);
  assert.deepEqual(inc.map(x => [x.road, x.sub, x.ev[0], x.slip, x.lorry]).slice(0, 2), [["A1", "Hoogtebeperking", "max. 4,2 m", false, true], ["A9", "Hoogtebeperking", "max. 4,4 m", true, true]]);
  assert.match(inc[0].name, /km 38,8/);
  assert.equal(inc[2].ev[0], "max. 12 t");
  assert.deepEqual(unknown, ["ietsAnders"]);
});
test("wegnummer: midden tussen twee paaltjes, en niets ver van een weg", () => {
  const a = post("A8", 30), b = post("A8", 31), r = roadLV(KM, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  assert.equal(r.road, "A8");
  assert.ok(Math.abs(r.km - 30.5) < 0.1);
  assert.equal(roadLV(KM, [57.4, 22.0].map((x, i) => i ? 20.9 : x)), null);
});
test("datums in opmerkingen blijven staan", () => assert.equal(noteLV("Slēgts līdz 2026-12-31, tel. 67021300"), "Slēgts līdz 2026-12-31,"));

// de hele ronde, met een nagemaakt portaal
const build = env => new Promise(ok => execFile(process.execPath, [path.join(__dirname, "build.js")], { env: { ...process.env, NODE_USE_ENV_PROXY: "", ...env } }, (e, out, err) => ok({ code: e ? e.code : 0, txt: out + err })));
test("ophalen: zonder sleutel, met sleutel, kopie, limiet en foute sleutel", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lv-")), asked = [], KEY = "geheimesleutel7300";
  let limit = false;
  const srv = http.createServer((q, r) => { let b = ""; q.on("data", d => b += d).on("end", () => {
    const id = JSON.parse(b).file_id; asked.push(id);
    if (limit) { r.statusCode = 429; return r.end("max_file_request_reached"); }
    if (id === 126) { r.statusCode = 403; return r.end("geheimesleutel126"); }
    r.end(q.headers["x-api-key"] === KEY ? feed(rec("RoadOrCarriagewayOrLaneManagement", CLOSED, [post("A7", 40)], { st: new Date(Date.now() - 6e5).toISOString() })) : "");
  }); });
  await new Promise(ok => srv.listen(0, "127.0.0.1", ok));
  const F = n => path.join(dir, n), read = f => JSON.parse(fs.readFileSync(F(f), "utf8"));
  const env = { LV_DEST: F("data.json"), LV_CACHE: F("cache.json"), TRANSPORTDATA_LV_ENV: F("k.env"), TRANSPORTDATA_LV_API: `http://127.0.0.1:${srv.address().port}/` };
  try {
    assert.equal((await build(env)).code, 0);
    assert.equal(read("data.json").static, true);
    fs.writeFileSync(F("k.env"), `LV_KEY_7300=${KEY}\n`);
    let r = await build(env);
    assert.equal(r.code, 0, r.txt);
    assert.deepEqual([read("data.json").static, read("data.json").inc.length, read("data.json").inc[0].road], [false, 1, "A7"]);
    await build(env);
    assert.deepEqual(asked, [7300]);                     // tweede ronde komt uit de kopie
    fs.appendFileSync(F("k.env"), "LV_KEY_126=geheimesleutel126\n");
    r = await build(env);
    assert.equal(r.code, 1);
    assert.match(r.txt, /ongevallen \(126\): HTTP 403/);
    assert.doesNotMatch(r.txt + fs.readFileSync(F("data.json")) + fs.readFileSync(F("cache.json")), /geheimesleutel/);
    limit = true;
    const c = read("cache.json"); c["7300"].next = 0; c["7300"].at -= 36e5; fs.writeFileSync(F("cache.json"), JSON.stringify(c));
    assert.match((await build(env)).txt, /429/);
    assert.equal(read("data.json").inc.length, 1);       // oude stand blijft, met zijn oude tijd
    assert.ok(Date.now() - Date.parse(read("data.json").gen) > 35e5);
    const d = read("cache.json"); d["7300"].at -= 3 * 36e5; fs.writeFileSync(F("cache.json"), JSON.stringify(d));
    await build(env);
    assert.deepEqual([read("data.json").static, read("data.json").inc.length], [true, 0]);
  } finally { srv.close(); fs.rmSync(dir, { recursive: true }); }
});
