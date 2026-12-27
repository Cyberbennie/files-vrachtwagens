// Test de omzetting voor Estland, zonder internet: node --test scripts/ee/test.js
// De voorbeelden hebben de vorm van de voorbeeldbestanden op tarktee.ee/#/en/datex; de waarden zijn deels verzonnen.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const { execFile } = require("child_process");
const { situationsEE, srtiEE, parkingsEE, buildEE, noteEE } = require("./convert.js");
const TOWNS = require("./plaatsen.json");
const NOW = Date.parse("2026-12-27T10:00:00Z"), at = min => new Date(NOW + min * 60e3).toISOString();
let n = 0;

const lin = (road, a, b, pts, name = "Jõhvi - Tartu - Valga") => `<linearWithinLinearElement><linearElement><roadName><values><value lang="et">${name}</value></values></roadName><roadNumber>${road}</roadNumber></linearElement>
  <fromPoint xsi:type="DistanceFromLinearElementStart"><distanceAlong>${a}</distanceAlong></fromPoint><toPoint xsi:type="DistanceFromLinearElementStart"><distanceAlong>${b}</distanceAlong></toPoint></linearWithinLinearElement>
  <linearExtension><linearLineStringExtension><gmlLineString srsName="EPSG:4258"><coordinates>${pts}</coordinates></gmlLineString></linearLineStringExtension></linearExtension>`;
const L3 = lin(3, 209965, 217943, "26.914277,58.060099 26.881030,58.060995 26.818696,58.089841"), LOC = lin(20154, 9508, 9541, "26.810476,57.872791 26.810299,57.872842", "Lelle - Vahastu");
const pnt = (lat, lon) => `<pointByCoordinates><pointCoordinates><latitude>${lat}</latitude><longitude>${lon}</longitude></pointCoordinates></pointByCoordinates>`;
const rec = (type, extra, loc = L3, x = {}) => `<situationRecord id="r${++n}" version="1" xsi:type="${type}">
  <source><sourceName><values><value lang="en">Estonian Road Administration</value></values></sourceName></source>
  <validity><validityStatus>definedByValidityTimeSpec</validityStatus><validityTimeSpecification><overallStartTime>${x.st || at(-60)}</overallStartTime>${x.en ? `<overallEndTime>${x.en}</overallEndTime>` : ""}</validityTimeSpecification></validity>
  ${x.com ? `<generalPublicComment><comment><values><value lang="et">${x.com}</value></values></comment></generalPublicComment>` : ""}<groupOfLocations xsi:type="Linear">${loc}</groupOfLocations>${extra}</situationRecord>`;
const sit = (...r) => `<situation id="s${++n}" version="1">${r.join("")}</situation>`;
const feed = (...s) => `<?xml version="1.0"?><d2LogicalModel xmlns="http://datex2.eu/schema/2/2_0"><payloadPublication lang="et" xsi:type="SituationPublication">${s.join("")}</payloadPublication></d2LogicalModel>`;
const lane = t => `<roadOrCarriagewayOrLaneManagementType>${t}</roadOrCarriagewayOrLaneManagementType>`;
const RCLM = "RoadOrCarriagewayOrLaneManagement", WORK = "<roadMaintenanceType>roadMarkingWork</roadMaintenanceType><roadMaintenanceType>installationWork</roadMaintenanceType>";
const veh = (type, x = "") => `<forVehiclesWithCharacteristicsOf><vehicleType>${type}</vehicleType>${x}</forVehiclesWithCharacteristicsOf>`;
const size = (k, v) => `<x><comparisonOperator>greaterThanOrEqualTo</comparisonOperator><${k}>${v}</${k}></x>`;
const srti = (...r) => ({ publicationTime: NOW, situation: r.map(x => ({ id: "j" + ++n, situationRecord: [{ id: "k" + n, situationRecordCreationTime: NOW - 6e5, validity: null, locationReference: { pointByCoordinates: { pointCoordinates: { latitude: 59.437, longitude: 24.7536 } } }, ...x }] })) });
const conv = (...s) => buildEE(situationsEE(feed(...s)), TOWNS, NOW);

test("één gebeurtenis met afsluiting, werk, snelheid en omleiding wordt één melding, op de plek van de afsluiting", () => {
  const com = { com: "Töid teostatakse &amp; sobiva ilma korral, tel +372 5123 4567.", en: at(600) }, detour = lin(2, 0, 5241, "26.0,58.5 26.1,58.6");
  const { inc } = conv(sit(rec("ReroutingManagement", "<reroutingItineraryDescription><values><value lang=\"et\">Ümbersõit on tähistatud.</value></values></reroutingItineraryDescription>", detour, com),
    rec("SpeedManagement", "<temporarySpeedLimit>50</temporarySpeedLimit>", L3, com), rec("MaintenanceWorks", WORK, L3, com), rec(RCLM, lane("roadClosed"), L3, com)));
  assert.equal(inc.length, 1);
  const x = inc[0];
  assert.deepEqual([x.cc, x.road, x.t, x.sub, x.cause, x.lorry, x.hw, x.en], ["EE", "3", "Afsluiting", "Weg dicht", "Wegwerkzaamheden", false, undefined, "2026-12-27T20:00:00Z"]);
  assert.match(x.name, /^\S.*, km 210–217,9 \(Jõhvi - Tartu - Valga\)$/);
  assert.equal(x.det, "Töid teostatakse & sobiva ilma korral. Ümbersõit on tähistatud.");
  assert.deepEqual(x.line[0], [58.0601, 26.9143]);
});
test("limieten vanaf een gewicht, hoogte en breedte; hoge viaducten en bromfietsen niet", () => {
  const { inc } = conv(sit(rec(RCLM, veh("lorry", size("grossVehicleWeight", "8.0") + size("vehicleHeight", 4.2) + size("vehicleWidth", 3.5)) + lane("other"))),
    sit(rec(RCLM, veh("anyVehicle", size("vehicleHeight", 5.5)) + lane("other"))), sit(rec(RCLM, veh("moped") + lane("roadClosed"))), sit(rec(RCLM, veh("agriculturalVehicle") + lane("roadClosed"))));
  assert.deepEqual(inc.map(x => [x.sub, x.ev.join(), x.lorry]), [["Gewichtsbeperking", "max. 8 t", true], ["Hoogtebeperking", "max. 4,2 m", true], ["Breedtebeperking", "max. 3,5 m", true]]);
  assert.ok(!("val" in inc[0]));
});
test("dicht voor vrachtwagens vanaf 8 t is een limiet, dicht voor alle vrachtwagens een verbod, hulpdiensten uitgezonderd is gewoon dicht", () => {
  const loc = i => lin(90 + i, 1000, 2000, "26.9,58.06 26.8,58.06");
  const { inc } = conv(sit(rec(RCLM, veh("lorry", size("grossVehicleWeight", 8)) + lane("roadClosed"), loc(0))), sit(rec(RCLM, veh("lorry") + lane("roadClosed"), loc(1))),
    sit(rec(RCLM, "<networkManagementExtension><exceptForVehiclesWithCharacteristicsOf><vehicleUsage>emergencyServices</vehicleUsage></exceptForVehiclesWithCharacteristicsOf></networkManagementExtension>" + lane("roadClosed"), loc(2))),
    sit(rec(RCLM, "<forVehiclesWithCharacteristicsOf><loadType>hazardousMaterials</loadType></forVehiclesWithCharacteristicsOf>" + lane("roadClosed"), loc(3))));
  assert.deepEqual(inc.map(x => [x.road, x.sub, x.lorry]), [["90", "Gewichtsbeperking", true], ["91", "Verboden voor vrachtwagens", true], ["92", "Weg dicht", false], ["93", "Verboden voor gevaarlijke stoffen", true]]);
});
test("lokale weg: werk niet, afsluiting wel; verlopen, nog niet begonnen en alleen een snelheid niet", () => {
  const { inc, stats } = conv(sit(rec("MaintenanceWorks", WORK, LOC)), sit(rec(RCLM, lane("roadClosed"), LOC)), sit(rec(RCLM, lane("roadClosed"), L3, { en: at(-1) })), sit(rec(RCLM, lane("roadClosed"), L3, { st: at(60) })), sit(rec("SpeedManagement", "<temporarySpeedLimit>50</temporarySpeedLimit>")));
  assert.deepEqual(inc.map(x => [x.road, x.sub, x.hw, x.line]), [["20154", "Weg dicht", false, null]]);
  assert.equal(stats.skipped, 4);
});
test("ongeval en obstakels uit beide lijsten, zonder dubbele", () => {
  const p = `<pointAlongLinearElement><linearElement><roadName><values><value lang="et">Tallinn - Narva</value></values></roadName><roadNumber>1</roadNumber></linearElement><distanceAlongLinearElement><distanceAlong>1500.0</distanceAlong></distanceAlongLinearElement></pointAlongLinearElement>`;
  const xml = situationsEE(feed(sit(rec("GeneralObstruction", "<obstructionType>unprotectedAccidentArea</obstructionType>", p + pnt(59.4371, 24.7537))), sit(rec("EnvironmentalObstruction", "<environmentalObstructionType>flooding</environmentalObstructionType>", p + pnt(59.5, 25.5))), sit(rec("IetsNieuws", "", p + pnt(59.4, 25.9)))));
  const tree = { pointByCoordinates: { pointCoordinates: { latitude: 58.3776, longitude: 26.729 } } };
  const js = srtiEE(srti({ obstructionType: [{ value: "UNPROTECTED_ACCIDENT_AREA" }], trafficConstrictionType: null }, { environmentalObstructionType: { value: "FALLEN_TREES" }, locationReference: tree },
    { obstructionType: [{ value: "OBSTRUCTION_ON_THE_ROAD" }], trafficConstrictionType: { value: "ROAD_BLOCKED" } }, { animalPresenceType: { value: "ANIMALS_ON_THE_ROAD" }, situationRecordCreationTime: NOW - 25 * 36e5 }));
  const { inc, stats } = buildEE([...js, ...xml], TOWNS, NOW);
  assert.deepEqual(inc.map(x => [x.road, x.t, x.sub, x.cause, x.ev.join()]), [["1", "Ongeval", "", "", ""], ["1", "Obstakel op de weg", "", "Water op de weg", ""], ["1", "Obstakel op de weg", "Verkeersmelding", "", ""],
    ["", "Obstakel op de weg", "", "Boom op de weg", ""], ["", "Obstakel op de weg", "", "Voorwerpen op de weg", "Weg dicht"]]);
  assert.equal(inc[0].name, "Tallinn, km 1,5 (Tallinn - Narva)");
  assert.deepEqual([inc[3].name, inc[3].st], ["Tartu", "2026-12-27T09:50:00Z"]);
  assert.deepEqual(stats.unknown, ["IetsNieuws"]);
});
test("weer: stations bij elkaar worden één melding, ook als het al dagen glad is; gewone regen niet", () => {
  const w = (lat, lon, x) => ({ situationRecordCreationTime: NOW - 48 * 36e5, locationReference: { pointByCoordinates: { pointCoordinates: { latitude: lat, longitude: lon } } }, ...x });
  const slip = { weatherRelatedRoadConditionType: [{ value: "SLIPPERY" }] }, env = v => ({ poorEnvironmentType: [{ value: v }] });
  const { inc, stats } = buildEE(srtiEE(srti(w(59.437, 24.7536, slip), w(59.36, 24.9, slip), w(58.3776, 26.729, slip), w(59.2814, 24.7857, env("VISIBILITY_REDUCED")), w(58.3776, 26.729, env("HEAVY_SNOWFALL")),
    w(58.3776, 26.729, env("STRONG_WINDS")), w(58.3776, 26.729, env("THUNDERSTORMS")), w(58.3776, 26.729, env("DENSE_FOG")), w(58.3776, 26.729, env("RAIN")))), TOWNS, NOW);
  assert.deepEqual(inc.map(x => x.sub).sort(), ["Gladheid", "Gladheid", "Harde wind", "Mist", "Slecht weer", "Slecht zicht", "Sneeuw"]);
  assert.ok(inc.every(x => x.t === "Obstakel op de weg" && !x.road));
  assert.match(inc.find(x => x.sub === "Gladheid").name, /^Tallinn, \S/);
  assert.equal(stats.skipped, 1);
});
const park = (name, lat, lon, n) => `<parkingRecord xsi:type="InterUrbanParkingSite" id="p"><parkingName><values><value lang="et">${name}</value></values></parkingName><parkingNumberOfSpaces>${n}</parkingNumberOfSpaces><parkingLocation xsi:type="Point">${pnt(lat, lon)}</parkingLocation>
  <parkingAccess><primaryRoad><nameOfRoad><values><value lang="et">Lelle - Vahastu</value></values></nameOfRoad><roadIdentifier><values><value lang="et">E20</value></values></roadIdentifier></primaryRoad></parkingAccess></parkingRecord>`;
test("parkings van Transpordiamet, zonder die bij de dichte grens", () => {
  assert.deepEqual(parkingsEE(feed(park("Märjamaa Circle K", 58.9, 24.43, 6), park("Koidula ooteala", 57.84, 27.6, 50))), [{ cc: "EE", p: [58.9, 24.43], name: "Märjamaa Circle K", road: "", pl: 6, guarded: false }]);
});
test("leeg antwoord mag, een andere pagina niet", () => {
  assert.deepEqual(situationsEE(feed()), []);
  assert.deepEqual(srtiEE({ publicationTime: 1, situation: null }), []);
  assert.throws(() => situationsEE("<html></html>"));
  assert.throws(() => srtiEE({ error: "x" }));
});
test("datums, maten en jaartallen in opmerkingen blijven staan", () => assert.equal(noteEE("Suletud 05.01.2026-31.12.2026, km 6500-7200, 7.5 t. Info 5123456 a@b.ee"), "Suletud 05.01.2026-31.12.2026, km 6500-7200, 7.5 t. Info"));

// de hele ronde, met een nagemaakte bron
const build = env => new Promise(ok => execFile(process.execPath, [path.join(__dirname, "build.js")], { env: { ...process.env, NODE_USE_ENV_PROXY: "", ...env } }, (e, out, err) => ok({ code: e ? e.code : 0, txt: out + err })));
test("ophalen: zonder sleutel, met sleutel, kopie, storing en foute sleutel", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ee-")), asked = [], KEY = "geheimesleutel-123";
  let mode = "ok";
  const srv = http.createServer((q, r) => {
    asked.push(q.url);
    if (mode === "403" || q.headers["x-datex-api-key"] !== KEY) { r.statusCode = 403; return r.end(KEY); }
    if (mode === "weg") { r.statusCode = 302; r.setHeader("Location", "/elders"); return r.end(); }
    r.end(q.url === "/restrictions" ? feed(sit(rec(RCLM, lane("roadClosed"), L3, { st: new Date(Date.now() - 6e5).toISOString() })))  : q.url === "/truckParkingSites" ? feed(park("Nieuw", 58.9, 24.43, 6), park("Veneküla veokiparkla", 59.43302, 24.91946, 104)) : JSON.stringify(srti()));
  });
  await new Promise(ok => srv.listen(0, "127.0.0.1", ok));
  const F = n => path.join(dir, n), read = f => JSON.parse(fs.readFileSync(F(f), "utf8"));
  const env = { EE_DEST: F("data.json"), EE_CACHE: F("cache.json"), TARKTEE_EE_ENV: F("k.env"), TARKTEE_EE_API: `http://127.0.0.1:${srv.address().port}/` };
  const old = ms => { const c = read("cache.json"); for (const id in c) { c[id].next = 0; c[id].at -= ms; } fs.writeFileSync(F("cache.json"), JSON.stringify(c)); };
  try {
    assert.equal((await build(env)).code, 0);
    assert.equal(read("data.json").static, true);
    assert.equal(asked.length, 0);
    fs.writeFileSync(F("k.env"), `EE_KEY=${KEY}\n`);
    const r = await build(env);
    assert.equal(r.code, 0, r.txt);
    assert.deepEqual([read("data.json").static, read("data.json").inc.length, read("data.json").inc[0].road], [false, 1, "3"]);
    assert.equal(asked.length, 8);
    assert.deepEqual(read("data.json").parkings.map(p => p.name), ["Nieuw"]);   // Veneküla staat al in de vaste lijst
    await build(env);
    assert.equal(asked.length, 8);                       // tweede ronde komt uit de kopie
    mode = "weg"; old(36e5);
    assert.equal((await build(env)).code, 1);
    assert.ok(!asked.includes("/elders"));               // de sleutel gaat nooit mee naar een ander adres
    assert.equal(read("data.json").inc.length, 1);       // oude stand blijft, met zijn oude tijd
    assert.ok(Date.now() - Date.parse(read("data.json").gen) > 35e5);
    mode = "403"; old(3 * 36e5);
    const f = await build(env);
    assert.match(f.txt, /beperkingen \(restrictions\): HTTP 403/);
    assert.doesNotMatch(f.txt + fs.readFileSync(F("data.json")) + fs.readFileSync(F("cache.json")), /geheimesleutel/);
    assert.deepEqual([read("data.json").static, read("data.json").inc.length], [true, 0]);
  } finally { srv.close(); fs.rmSync(dir, { recursive: true }); }
});
