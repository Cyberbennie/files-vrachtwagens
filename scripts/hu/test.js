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

// ---------- meldingen van Útinform ----------
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), http = require("node:http"), { execFile } = require("node:child_process");
const { situationsHU, buildHU, noteHU } = require("./meldingen.js");
const NOW = Date.parse("2026-12-30T17:30:00Z"), TOWNS = [["Biatorbágy", 47.4707, 18.8206, "t"], ["Marcali", 46.585, 17.4119, "t"]];
const pt = (km, m, lat, lon) => `<n:distanceAlong>${m}</n:distanceAlong><n:fromReferent><n:referentIdentifier>${km}</n:referentIdentifier><n:pointCoordinates><n:latitude>${lat}</n:latitude><n:longitude>${lon}</n:longitude></n:pointCoordinates></n:fromReferent>`;
const lin = (road, dir, a, b) => `<n:groupOfLocations xsi:type="n:Linear"><n:linearWithinLinearElement><n:directionRelativeOnLinearSection>${dir}</n:directionRelativeOnLinearSection><n:linearElement><n:roadNumber>${road}</n:roadNumber></n:linearElement><n:fromPoint>${pt(...a)}</n:fromPoint><n:toPoint>${pt(...b)}</n:toPoint></n:linearWithinLinearElement></n:groupOfLocations>`;
const punt = (road, a) => `<n:groupOfLocations xsi:type="n:Point"><n:pointAlongLinearElement><n:directionRelativeAtPoint>opposite</n:directionRelativeAtPoint><n:linearElement><n:roadNumber>${road}</n:roadNumber></n:linearElement><n:distanceAlongLinearElement>${pt(...a)}</n:distanceAlongLinearElement></n:pointAlongLinearElement></n:groupOfLocations>`;
const M1 = lin("M1", "opposite", [17, "100.0", 47.46951, 18.862734], [19, "0.0", 47.480152, 18.842987]), LOK = lin("4403", "both", [0, "0.0", 46.6, 17.4], [15, "0.0", 46.65, 17.5]);
const rec = (type, loc, extra = "", { st = "2026-12-30T10:00:00+01:00", en = "2027-01-05T10:00:00+01:00", det = "" } = {}) => `<n:situationRecord xsi:type="n:${type}" id="r"><n:validity><n:validityStatus>definedByValidityTimeSpec</n:validityStatus><n:validityTimeSpecification><n:overallStartTime>${st}</n:overallStartTime><n:overallEndTime>${en}</n:overallEndTime></n:validityTimeSpecification></n:validity><n:generalPublicComment><n:comment><n:values><n:value lang="hu">${det}</n:value></n:values></n:comment></n:generalPublicComment>${loc}${extra}</n:situationRecord>`;
let nr = 0;
const sit = (...r) => `<n:situation id="hu_${++nr}" version="1">${r.join("")}</n:situation>`;
const feed = (...s) => `<?xml version="1.0"?><n:d2LogicalModel xmlns:n="x"><n:payloadPublication xsi:type="n:SituationPublication"><n:publicationTime>2026-12-30T18:28:54+01:00</n:publicationTime>${s.join("")}</n:payloadPublication></n:d2LogicalModel>`;
const lane = k => `<n:roadOrCarriagewayOrLaneManagementType>${k}</n:roadOrCarriagewayOrLaneManagementType>`, limit = t => `<n:forVehiclesWithCharacteristicsOf><n:grossWeightCharacteristic><n:comparisonOperator>greaterThan</n:comparisonOperator><n:grossVehicleWeight>${t}</n:grossVehicleWeight></n:grossWeightCharacteristic></n:forVehiclesWithCharacteristicsOf>`;
const maak = (...s) => buildHU(situationsHU(feed(...s)).list, TOWNS, NOW), RCLM = "RoadOrCarriagewayOrLaneManagement";

test("losse records van één gebeurtenis worden één melding, met de rijrichting in de kilometers", () => {
  const { inc, stats } = maak(sit(rec("ConstructionWorks", M1), rec(RCLM, M1, lane("contraflow")), rec("GeneralNetworkManagement", M1, "<n:generalNetworkManagementType>obstacleSignalling</n:generalNetworkManagementType>"), rec("SpeedManagement", M1, "<n:temporarySpeedLimit>80.0</n:temporarySpeedLimit>")));
  assert.strictEqual(inc.length, 1);
  assert.deepStrictEqual([inc[0].road, inc[0].name, inc[0].t, inc[0].sub, inc[0].cause, inc[0].ev, inc[0].both, inc[0].hw, inc[0].line.length], ["M1", "Biatorbágy, km 19,0 → 17,1", "Afsluiting", "Wegwerkzaamheden", "", ["Verkeer over de andere rijbaan", "max. 80 km/h"], false, undefined, 2]);
  assert.deepStrictEqual(stats, { items: 1, skipped: 0, unknown: [] });
});
test("gewichtslimiet staat bij vrachtwagens; werk op een lokale weg en toekomstige meldingen niet", () => {
  const { inc } = maak(sit(rec(RCLM, LOK, limit("7.5") + lane("weightRestrictionInOperation"), { det: "kivéve célforgalom" }), rec("ConstructionWorks", LOK)), sit(rec("ConstructionWorks", LOK)), sit(rec(RCLM, M1, lane("roadClosed"), { st: "2026-12-31T10:00:00+01:00" })), sit(rec(RCLM, M1, lane("roadClosed"), { en: "2026-12-30T12:00:00+01:00" })));
  assert.deepStrictEqual(inc.map(x => [x.road, x.sub, x.cause, x.ev.join(), x.lorry, x.hw, x.both, x.line, x.det]), [["4403", "Gewichtsbeperking", "Wegwerkzaamheden", "max. 7,5 t", true, false, true, null, "kivéve célforgalom"]]);
});
test("weg dicht gaat voor werk, ook op een lokale weg", () => {
  const { inc } = maak(sit(rec("ConstructionWorks", LOK), rec(RCLM, LOK, lane("roadClosed")), rec("SpeedManagement", LOK, "<n:temporarySpeedLimit>40.0</n:temporarySpeedLimit>")));
  assert.deepStrictEqual(inc.map(x => [x.sub, x.cause, x.lorry, x.ev]), [["Weg dicht", "Wegwerkzaamheden", false, []]]);
});
test("ongeval (een punt, zonder eindtijd), oude pech weg, onbekend soort gemeld", () => {
  const P = punt("6701", [32, "0.0", 46.612938, 17.640274]), veh = (k, st) => sit(rec("VehicleObstruction", P, `<n:vehicleObstructionType>${k}</n:vehicleObstructionType>`, { st }));
  const { inc, stats } = maak(sit(rec("Accident", P, "<n:accidentType>accident</n:accidentType>")), veh("brokenDownVehicle", "2026-09-15T10:00:00+02:00"), veh("brokenDownVehicle", "2026-12-30T17:00:00+01:00"), sit(rec("IetsNieuws", M1)));
  assert.deepStrictEqual(inc.map(x => [x.t, x.road, x.name, x.en, x.line]), [["Ongeval", "6701", "km 32,0", "", null], ["Gestrand voertuig", "6701", "km 32,0", "", null], ["Obstakel op de weg", "M1", "Biatorbágy, km 19,0 → 17,1", "2027-01-05T09:00:00Z", inc[2].line]]);
  assert.deepStrictEqual(stats.unknown, ["IetsNieuws"]);
});
test("een file gaat naar het tabblad Files (stond op 30-12-2026 niet in de bron)", () => {
  const q = (k, x = "") => sit(rec("AbnormalTraffic", M1, x + `<n:abnormalTrafficType>${k}</n:abnormalTrafficType>`));
  const { files, inc } = maak(q("stationaryTraffic", "<n:impact><n:delays><n:delayTimeValue>900</n:delayTimeValue></n:delays></n:impact>"), q("heavyTraffic"), sit(rec("Accident", M1), rec("AbnormalTraffic", M1, "<n:abnormalTrafficType>slowTraffic</n:abnormalTrafficType>")));
  assert.deepStrictEqual(files.map(f => [f.ty, f.len, f.delay, f.nd, f.cause]), [["Stilstaand verkeer", 1900, 900, undefined, undefined], ["Langzaam rijdend verkeer", 1900, 0, true, "Ongeval"]]);
  assert.deepStrictEqual(inc.map(x => x.t), ["Ongeval"]);
});
test("leeg antwoord mag, een andere pagina of een bericht zonder gegevens niet", () => {
  assert.deepStrictEqual(situationsHU(feed()), { at: "2026-12-30T17:28:54Z", list: [] });
  assert.throws(() => situationsHU("<html></html>"), /geen DATEX/);
  assert.throws(() => situationsHU("<ns2:messageContainer></ns2:messageContainer>"), /zonder gegevens/);
});
test("telefoonnummers weg, maten en datums blijven", () => assert.strictEqual(noteHU("Zárás 2026.12.31-ig, 7,5 t, 0179/2 hrsz. Tel.: +36 30 123 4567"), "Zárás 2026.12.31-ig, 7,5 t, 0179/2 hrsz."));

const build = env => new Promise(ok => execFile(process.execPath, [path.join(__dirname, "build.js")], { env: { ...process.env, NODE_USE_ENV_PROXY: "", ...env } }, (e, out, err) => ok({ code: e ? e.code : 0, txt: out + err })));
test("ophalen: zonder link, met link, kopie, storing en te oud; de link lekt nergens", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hu-")), asked = [], F = n => path.join(dir, n), read = f => JSON.parse(fs.readFileSync(F(f), "utf8"));
  let mode = "ok";
  const srv = http.createServer((q, r) => {
    asked.push(q.url);
    if (mode === "weg") { r.statusCode = 302; r.setHeader("Location", "/elders"); return r.end(); }
    if (mode === "404") { r.statusCode = 404; return r.end(q.url); }
    r.end(feed(sit(rec(RCLM, M1, lane("roadClosed"), { st: new Date(Date.now() - 6e5).toISOString(), en: new Date(Date.now() + 36e6).toISOString() }))).replace(/(publicationTime>)[^<]*/, "$1" + new Date(Date.now() - (mode === "stil" ? 5 * 36e5 : 6e4)).toISOString()));
  });
  await new Promise(ok => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}/`, env = { HU_DEST: F("data.json"), HU_CACHE: F("cache.json"), NAPPORTAL_HU_ENV: F("k.env"), NAPPORTAL_HU_BASE: base };
  const old = ms => { const c = read("cache.json"); c.next = 0; c.at -= ms; c.ok -= ms; fs.writeFileSync(F("cache.json"), JSON.stringify(c)); };
  try {
    assert.strictEqual((await build(env)).code, 0);
    assert.deepStrictEqual([read("data.json").static, asked.length, read("data.json").ban.next.length], [true, 0, 1]);
    fs.writeFileSync(F("k.env"), "HU_URL=https://elders.example/geheim-1\n");
    assert.match((await build(env)).txt, /geen link van napphub/);
    assert.strictEqual(read("data.json").static, true);
    fs.writeFileSync(F("k.env"), `HU_URL=${base}2_3/geheim-1/getDatex2Data\n`);
    const r = await build(env);
    assert.strictEqual(r.code, 0, r.txt);
    assert.deepStrictEqual([read("data.json").static, read("data.json").inc.length, read("data.json").inc[0].sub], [false, 1, "Weg dicht"]);
    await build(env);
    assert.strictEqual(asked.length, 1);                 // tweede ronde komt uit de kopie
    mode = "weg"; old(36e5);
    assert.strictEqual((await build(env)).code, 1);
    assert.ok(!asked.includes("/elders"));               // de link gaat nooit mee naar een ander adres
    assert.strictEqual(read("data.json").inc.length, 1); // oude stand blijft, met zijn oude tijd
    mode = "stil"; old(0);                               // de bron werkt, maar zijn eigen tijd is al uren oud: meldingen blijven
    assert.strictEqual((await build(env)).code, 0);
    assert.deepStrictEqual([read("data.json").static, read("data.json").inc.length], [false, 1]);
    assert.ok(Date.now() - Date.parse(read("data.json").gen) > 4 * 36e5);
    mode = "404"; old(3 * 36e5);
    const f = await build(env);
    assert.match(f.txt, /HTTP 404/);
    assert.deepStrictEqual([read("data.json").static, read("data.json").inc.length, read("data.json").ban.next.length], [true, 0, 1]);
    assert.doesNotMatch(f.txt + r.txt + fs.readFileSync(F("data.json")) + fs.readFileSync(F("cache.json")), /geheim-1/);
  } finally { srv.close(); fs.rmSync(dir, { recursive: true }); }
});
