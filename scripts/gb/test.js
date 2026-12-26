// Test de omzetting en het ophalen voor Engeland, zonder sleutel en zonder internet: node --test scripts/gb/test.js
// De voorbeelden hebben de vorm van echte antwoorden van National Highways (DATEX II 3.4, JSON); de waarden zijn verzonnen.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const { closuresGB, signsGB, buildGB, stretchGB, aheadGB, placeGB } = require("./convert.js");
const NOW = Date.parse("2026-12-26T16:00:00Z"), at = h => new Date(NOW + h * 3600e3).toISOString().replace(".000Z", ".00Z");
const GEO = { M3: { 12: [50.99, -1.36], 13: [50.96, -1.37] } };
const A = "51.0 -1.0 51.01 -1.0", B = "51.01 -1.0 51.02 -1.0";

const part = (pos, { lanes = [], open = 0, desc = "M5 southbound between J10 and J11", road = "M5", dir = "southBound", both } = {}) => ({
  locLinearLocation: { gmlLineString: { locGmlLineString: { posList: pos, srsName: "ESPG::4326" } }, supplementaryPositionalDescription: { locationDescription: desc,
    carriageway: [{ carriagewayExtensionG: { impactOnCarriageway: { numberOfOperationalLanes: open } }, lane: lanes.map(([u, s], i) => ({ laneNumber: i + 1, laneUsage: { extendedValueG: u, value: "extendedG" }, laneExtensionG: { impactOnLanes: { impactExtensionG: { lanesStatus: s } } } })) }] } },
  locSingleRoadLinearLocation: { linearWithinLinearElement: [{ directionOnLinearSection: dir, directionRelativeOnLinearSection: both ? "both" : "aligned", linearElement: { locLinearElementByCode: { roadName: road } } }] } });
const rec = (status, st, en, type, parts, o = {}) => ({ sitRoadOrCarriagewayOrLaneManagement: { idG: "x", situationRecordVersionTime: at(o.upd ?? -0.1), source: { sourceIdentification: o.src || "roadworks" }, cause: { causeType: o.cause || "roadMaintenance" },
  generalPublicComment: [{ comment: o.com || type }], validity: { validityStatus: status, validityTimeSpecification: { overallStartTime: at(st), overallEndTime: at(en) } }, roadOrCarriagewayOrLaneManagementType: { value: type },
  locationReference: parts.length > 1 ? { locLocationGroupByList: { locationContainedInGroup: parts } } : parts[0] } });
const page = (...r) => ({ D2Payload: { situation: r.map(x => ({ situationRecord: [x] })) } });
const SIG = { src: "Signs and Signals" };
const go = (...r) => buildGB(closuresGB([page(...r)]), [], GEO, NOW).inc;
const subs = (...r) => go(...r).map(x => x.sub);

test("werk: dicht, rijstrook dicht, en wat we weglaten", () => {
  assert.deepEqual(subs(rec("active", -5, 5, "carriagewayClosures", [part(A)])), ["Weg dicht"]);
  assert.deepEqual(subs(rec("active", -5, 5, "carriagewayClosures", [part(A, { desc: "M25 J2 clockwise exit", road: "M25" })])), ["Op- of afrit dicht"]);
  assert.deepEqual(subs(rec("active", -5, 5, "other", [part(A, { lanes: [["cl1", "closed"]], open: 2 })])), ["Rijstrook dicht"]);
  assert.deepEqual(subs(rec("active", -5, 5, "other", [part(A, { lanes: [["hs", "closed"]], open: 3 })])), [], "vluchtstrook");
  assert.deepEqual(subs(rec("active", -5, 5, "other", [part(A, { lanes: [["cl1", "narrow"]], open: 3 })])), [], "smalle rijstrook");
  assert.deepEqual(subs(rec("suspended", -5, 5, "carriagewayClosures", [part(A)])), [], "voorbij");
  assert.deepEqual(subs(rec("active", -5, -1, "carriagewayClosures", [part(A)])), [], "eindtijd voorbij");
  assert.deepEqual(subs(rec("active", 1, 5, "carriagewayClosures", [part(A)])), [], "nog niet begonnen");
  assert.deepEqual(subs(rec("active", -2000, 2000, "carriagewayClosures", [part(A)], { upd: -900 })), [], "maanden niet bijgewerkt");
});
test("gepland: alleen korte volledige afsluitingen, met een aanduiding", () => {
  const x = go(rec("planned", -2, 6, "carriagewayClosures", [part(A)], { com: "M5 southbound J10 to J11 carriageway closure" }));
  assert.deepEqual(x[0].ev, ["Volgens planning"]); assert.match(x[0].det, /carriageway closure/); assert.equal(x[0].cause, "Wegwerkzaamheden");
  assert.deepEqual(subs(rec("planned", -900, 900, "carriagewayClosures", [part(A)])), []);
  assert.deepEqual(subs(rec("planned", -2, 6, "other", [part(A, { lanes: [["cl1", "closed"]], open: 2 })])), []);
  const both = go(rec("planned", -2, 6, "carriagewayClosures", [part(A)]), rec("active", -2, 6, "carriagewayClosures", [part(A)]));
  assert.equal(both.length, 1); assert.equal(both[0].ev, undefined);
});
test("signaalgevers: de eindtijd van 15 minuten telt niet", () => {
  const s = (st, open, end, upd) => rec("active", -2, end, "laneClosures", [part(A, { lanes: [["cl1", st], ["cl2", "Open"]], open })], { ...SIG, upd });
  const x = go(s("Closed", 3, -1.75, -0.1)); assert.equal(x[0].sub, "Rijstrook dicht"); assert.equal(x[0].en, ""); assert.equal(x[0].cause, ""); assert.equal(x[0].det, undefined);
  assert.deepEqual(subs(s("Closed", 0, 0.1)), ["Weg dicht"]); assert.deepEqual(subs(s("Open", 4, 0.1)), []); assert.deepEqual(subs(s("Closed", 3, -20, -20)), [], "te oud");
});
test("losse stukken worden één lijn", () => {
  const [x] = go(rec("active", -5, 5, "carriagewayClosures", [part(B), part(A)]));
  assert.deepEqual(x.line, [[51, -1], [51.02, -1]]); assert.equal(x.name, "J10 – J11 (southbound)"); assert.equal(x.road, "M5");
  assert.equal(placeGB("A627(M) northbound between A663/A627 and A664 near Royton", "A627(M)"), "A663/A627 – A664 near Royton (northbound)");
  assert.equal(placeGB("M5 southbound within J13", "M5"), "J13 (southbound)");
});

const sign = (id, lines, lat, lon, h = -0.2, road = "M5", dir = "northBound") => ({ vmsControllerReference: { idG: "signs/" + id }, vmsStatus: [{ vmsStatus: { vmsMessage: lines.length ? [{ messageIndex: 0, vmsMessage: { timeLastSet: at(h), displayAreaSettings: [{ displayAreaSettings: { vmsTextDisplay: { textLine: lines.map((t, i) => ({ lineIndex: i, textLine: { textLine: t } })) } } }] } }] : [],
  vmsStatusExtensionG: { externalIdentifier: id, vmsLocation: { locPointLocation: { pointByCoordinates: { pointCoordinates: { latitude: lat, longitude: lon } }, supplementaryPositionalDescription: { locationDescription: `${road} northbound between J19 and J18`, roadInformation: [{ roadName: road }], supplementaryPositionalDescriptionExtensionG: { direction: dir } } } } } } }] });
const boards = (...s) => ({ D2Payload: { vmsControllerStatus: s } });
const fromBoards = (...s) => buildGB([], signsGB([boards(...s)]), GEO, NOW);
test("borden: file met minuten op een traject", () => {
  const f = fromBoards(sign("a", ["M3 J13-J12", "25MIN DELAY"], 51.4, -2.7, -1), sign("b", ["M3 J13-J12", "30MIN DELAY"], 51.5, -2.7, -0.5), sign("c", ["M4 J3-J4", "LONG DELAYS"], 51.5, -2.7)).files;
  assert.equal(f.length, 1, "afrit van de M4 is onbekend"); assert.equal(f[0].dt, "30"); assert.equal(f[0].delay, 1800); assert.equal(f[0].name, "J13 – J12"); assert.deepEqual(f[0].segs[0].p[0], GEO.M3[13]);
  assert.equal(stretchGB("M25 J21A-J21 / CONGESTION").min, 0);
  for (const s of ["M3 J4-J3 / CLOSED / 9PM - 6AM", "M56 J5 - J7 / MAJOR WORKS / FROM 8 JAN / EXPECT DELAY", "M3 DELAYS J13-J12 / M3 DELAYS J9-J8", "J5 3 MINS / J7 7 MINS", "M2 J5-J7 / TECH REPAIRS", "SAT 2 JAN / M5 J1-J2 / DELAYS"]) assert.equal(stretchGB(s), null, s);
});
test("borden: wat er vlak achter het bord is", () => {
  const e = { "QUEUE / AHEAD": "File", "CONGESTION / CAUTION": "File", "COLLISION / SLOW DOWN": "Ongeval", "DEBRIS IN / ROAD - SLOW": "Obstakel op de weg", "A9 / STRONG WINDS": "Obstakel op de weg", "FOG / SLOW DOWN": null, "DON'T DRINK / AND DRIVE": null, "M1 DELAYS / FLITWICK": null, "QUEUE / AFTER JCT": null };
  for (const s in e) assert.equal((aheadGB(s) || [null])[0], e[s], s);
  const r = fromBoards(sign("a", ["QUEUE", "AHEAD"], 51.40, -2.7), sign("b", ["[hca1]", "QUEUE", "AHEAD"], 51.42, -2.7), sign("c", ["QUEUE", "AHEAD"], 51.44, -2.7, -9), sign("d", [], 51.4, -2.7), sign("e", ["COLLISION", "SLOW DOWN"], 51.4, -2.7));
  assert.equal(r.files.length, 1); assert.deepEqual(r.files[0].segs[0].p[0], [51.42, -2.7], "het laatste bord telt"); assert.deepEqual(r.inc.map(x => x.t), ["Ongeval"]);
});

// ophalen tegen een namaakserver
const KEY = "test-0123456789abcdef";
async function server(answer) {
  const asked = [], s = http.createServer((q, r) => { asked.push({ url: q.url, key: q.headers["ocp-apim-subscription-key"] }); answer(q, r, asked.length); });
  await new Promise(ok => s.listen(0, "127.0.0.1", ok));
  return { asked, url: "http://127.0.0.1:" + s.address().port, stop: () => new Promise(ok => { s.close(ok); s.closeAllConnections(); }) };
}
function place(env) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "gb-")), f = n => path.join(d, n);
  if (env !== null) fs.writeFileSync(f("env"), env);
  Object.assign(process.env, { NATIONALHIGHWAYS_ENV: f("env"), GB_DEST: f("data.json"), GB_CACHE: f("cache.json") });
  const file = n => JSON.parse(fs.readFileSync(f(n), "utf8"));
  return { file, has: n => fs.existsSync(f(n)), run: () => { delete require.cache[require.resolve("./build.js")]; return require("./build.js").run(); },
    // net doen of er tijd voorbij is
    later: ms => { const c = file("cache.json"); for (const k of ["last", "hold"]) if (c[k]) c[k] -= ms; for (const k of ["unplanned", "signs", "planned"]) if (c[k]) for (const t of ["at", "tried", "next"]) c[k][t] -= ms; fs.writeFileSync(f("cache.json"), JSON.stringify(c)); } };
}
const live = () => { const t = Date.now(), iso = h => new Date(t + h * 3600e3).toISOString(); const r = rec("active", 0, 0, "carriagewayClosures", [part(A)]), b = Object.values(r)[0]; b.situationRecordVersionTime = iso(0); b.validity.validityTimeSpecification = { overallStartTime: iso(-1), overallEndTime: iso(1) }; return page(r); };

test("ophalen: standaard uit, ook met een sleutel", async () => {
  const s = await server((q, r) => r.end("{}")); process.env.NATIONALHIGHWAYS_API = s.url;
  try {
    for (const env of [null, `NATIONAL_HIGHWAYS_KEY=${KEY}\n`, `NATIONAL_HIGHWAYS_KEY=${KEY}\nNATIONAL_HIGHWAYS_AAN=nee\n`, "NATIONAL_HIGHWAYS_AAN=ja\n"]) { const p = place(env); await p.run(); assert.equal(p.file("data.json").static, true); }
    assert.equal(s.asked.length, 0);
  } finally { await s.stop(); }
});
test("ophalen: één lijst per ronde, pagina's volgen, kopie bij uitval, wissen bij uitzetten", async () => {
  let down = false;
  const s = await server((q, r) => {
    if (down) { r.statusCode = 500; return r.end(KEY); }
    if (q.url.startsWith("/dvms")) return r.end(JSON.stringify(boards(sign("a", ["FOG"], 51.4, -2.7))));
    if (!q.url.includes("pageCursor")) r.setHeader("x-next", "abc123");
    r.end(JSON.stringify(live()));
  });
  process.env.NATIONALHIGHWAYS_API = s.url;
  try {
    const p = place(`NATIONAL_HIGHWAYS_KEY=${KEY}\nNATIONAL_HIGHWAYS_AAN=ja\n`);
    await p.run();
    assert.equal(s.asked.length, 2); assert.match(s.asked[0].url, /closureType=unplanned&startDateTime=[\d-]+T[\d%A]+&/); assert.match(s.asked[1].url, /pageCursor=abc123/); assert.equal(s.asked[0].key, KEY);
    assert.equal(p.file("data.json").static, false); assert.equal(p.file("data.json").inc.length, 1);
    await p.run(); assert.equal(s.asked.length, 2, "binnen een minuut niet nog eens");
    p.later(2 * 60e3); await p.run(); assert.match(s.asked[2].url, /^\/dvms/);
    p.later(2 * 60e3); await p.run(); assert.match(s.asked[3].url, /closureType=planned/);
    down = true; p.later(6 * 60e3);
    await assert.rejects(p.run(), e => /HTTP 500/.test(e.message) && !e.message.includes(KEY));
    assert.equal(p.file("data.json").inc.length, 1, "laatste stand blijft staan");
    p.later(4 * 3600e3); await p.run().catch(() => {}); assert.equal(p.file("data.json").static, true, "na 3 uur weg");
    fs.writeFileSync(process.env.NATIONALHIGHWAYS_ENV, `NATIONAL_HIGHWAYS_KEY=${KEY}\nNATIONAL_HIGHWAYS_AAN=nee\n`); await p.run(); assert.equal(p.has("cache.json"), false);
  } finally { await s.stop(); }
});
test("ophalen: nooit naar een andere server, en rustig na een weigering", async () => {
  const other = await server((q, r) => r.end("{}"));
  let mode = "next";
  const s = await server((q, r) => { if (mode === "next") { r.setHeader("x-next", other.url + "/x"); r.end(JSON.stringify(live())); } else if (mode === "redirect") { r.writeHead(302, { location: other.url }); r.end(); } else { r.statusCode = 429; r.end(); } });
  process.env.NATIONALHIGHWAYS_API = s.url;
  try {
    const env = `NATIONAL_HIGHWAYS_KEY=${KEY}\nNATIONAL_HIGHWAYS_AAN=ja\n`;
    await place(env).run(); mode = "redirect"; await assert.rejects(place(env).run()); assert.equal(other.asked.length, 0);
    mode = "429"; const p = place(env), n = s.asked.length; await assert.rejects(p.run(), /429/); p.later(5 * 60e3); await p.run(); assert.equal(s.asked.length, n + 1, "10 minuten niets vragen");
  } finally { await s.stop(); await other.stop(); }
});
