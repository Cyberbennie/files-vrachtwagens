// Test de omzetting en het ophalen voor Engeland, zonder sleutel en zonder internet: node --test scripts/gb/test.js
// De voorbeelden hebben de vorm van echte antwoorden van National Highways (DATEX II 3.4, JSON); de waarden zijn verzonnen.
const { test, before, after } = require("node:test");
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
// Wales en Noord-Ierland staan in deze tests stil: lege feeds
const feeds = { url: "", asked: 0, answer: r => r.end(rss()) };
const rss = (...items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>${items.join("")}</channel></rss>`;
const feedServer = http.createServer((q, r) => { feeds.asked++; feeds.answer(r, q); });
before(() => new Promise(ok => feedServer.listen(0, "127.0.0.1", () => { feeds.url = "http://127.0.0.1:" + feedServer.address().port; ok(); })));
after(() => { feedServer.closeAllConnections(); feedServer.close(); });
function place(env) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "gb-")), f = n => path.join(d, n);
  if (env !== null) fs.writeFileSync(f("env"), env);
  Object.assign(process.env, { NATIONALHIGHWAYS_ENV: f("env"), GB_DEST: f("data.json"), GB_CACHE: f("cache.json"), GB_CACHE_REGIO: f("regio.json"), TRAFFICWALES: feeds.url, TRAFFICWATCHNI: feeds.url });
  const file = n => JSON.parse(fs.readFileSync(f(n), "utf8"));
  return { file, has: n => fs.existsSync(f(n)), run: () => { delete require.cache[require.resolve("./build.js")]; return require("./build.js").run(); },
    // net doen of er tijd voorbij is
    later: ms => { const c = file("cache.json"); for (const k of ["last", "hold"]) if (c[k]) c[k] -= ms; for (const k of ["unplanned", "signs", "planned"]) if (c[k]) for (const t of ["at", "tried", "next"]) c[k][t] -= ms; fs.writeFileSync(f("cache.json"), JSON.stringify(c)); } };
}
const live = () => { const t = Date.now(), iso = h => new Date(t + h * 3600e3).toISOString(); const r = rec("active", 0, 0, "carriagewayClosures", [part(A)]), b = Object.values(r)[0]; b.situationRecordVersionTime = iso(0); b.validity.validityTimeSpecification = { overallStartTime: iso(-1), overallEndTime: iso(1) }; return page(r); };

test("ophalen: standaard uit, ook met een sleutel", async () => {
  const s = await server((q, r) => r.end("{}")); process.env.NATIONALHIGHWAYS_API = s.url;
  try {
    for (const env of [null, `NATIONAL_HIGHWAYS_KEY=${KEY}\n`, `NATIONAL_HIGHWAYS_KEY=${KEY}\nNATIONAL_HIGHWAYS_AAN=nee\n`, "NATIONAL_HIGHWAYS_AAN=ja\n"]) { const p = place(env); await p.run(); assert.deepEqual(p.file("data.json").reg, [false, false, true, true], "Engeland uit, Wales en Noord-Ierland aan"); }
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
    assert.equal(p.file("data.json").reg[0], true); assert.equal(p.file("data.json").inc.length, 1);
    await p.run(); assert.equal(s.asked.length, 2, "binnen een minuut niet nog eens");
    p.later(2 * 60e3); await p.run(); assert.match(s.asked[2].url, /^\/dvms/);
    p.later(2 * 60e3); await p.run(); assert.match(s.asked[3].url, /closureType=planned/);
    down = true; p.later(6 * 60e3);
    await assert.rejects(p.run(), e => /HTTP 500/.test(e.message) && !e.message.includes(KEY));
    assert.equal(p.file("data.json").inc.length, 1, "laatste stand blijft staan");
    p.later(4 * 3600e3); await p.run().catch(() => {}); assert.equal(p.file("data.json").reg[0], false, "na 3 uur weg");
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

// ---------- Wales en Noord-Ierland ----------
const { parseWLS, parseNIR, buildRegio, inHours, uk } = require("./regio.js");
const AT = Date.parse("2026-12-26T19:30:00Z");
const wls = (title, text = "") => rss(`<item><title>${title}</title><description>Description: ${title}, Start time: 26/12/2026 16:13 , ${text}</description><pubDate>Sat, 26 Dec 2026 16:13:24 +0000</pubDate><guid isPermaLink="false">R1</guid><georss:point>53.216312 -4.186006</georss:point></item>`);
const showW = (title, now = AT, work = false, text) => buildRegio(parseWLS(wls(title, text), work), now);
const nir = (title, text, pub = "Sat, 26 Dec 2026 17:00:00 GMT") => rss(`<item><title>${title}</title><description><![CDATA[ ${text} ]]></description><pubDate>${pub}</pubDate><guid isPermaLink="false">T1</guid></item>`);
const GEO_NI = { roads: { A1: { "": [[54.3, -6.3]], "LISBURN ROAD": [[54.58, -5.95], [54.57, -5.96]] }, M1: { "": [[54.45, -6.45], [54.57, -5.97]] } }, junc: { M1: { 10: [54.46, -6.4] } }, places: { BELFAST: [[54.596, -5.93]], LISBURN: [[54.51, -6.04]] } };
const showN = (title, text, work = false, now = AT, pub) => buildRegio(parseNIR(nir(title, text, pub), work, GEO_NI), now);

test("Wales: echte berichten van 26 december", () => {
  const wind = showW("A55 : Both directions : Britannia Bridge : Speed limit 30 mph : Due to high winds : Until further notice", AT, false, "Expected end time:  27/12/2026 16:13").inc;
  assert.equal(wind.length, 1); assert.equal(wind[0].sub, "Harde wind"); assert.equal(wind[0].name, "Britannia Bridge"); assert.equal(wind[0].both, true); assert.equal(wind[0].st, "2026-12-26T16:13:00Z"); assert.equal(wind[0].en, "", "tot nader order");
  const t = "M48 : Both directions : Dewstoe overbridge to Crick overbridge : 20/10/26-31/03/27 2000-0600 : Improvement work : Lane closed :", end = "End Date:  31/03/2027 6:00";
  const work = showW(t, Date.parse("2026-12-26T21:00:00Z"), true, end).inc;
  assert.equal(work.length, 1); assert.equal(work[0].sub, "Rijstrook dicht"); assert.equal(work[0].cause, "Wegwerkzaamheden"); assert.equal(work[0].en, "2027-03-31T05:00:00Z", "zomertijd");
  assert.equal(showW(t, AT, true, end).inc.length, 0, "alleen tussen 20 en 6 uur"); assert.equal(showW(t, Date.parse("2027-04-01T21:00:00Z"), true, end).inc.length, 0, "voorbij");
});
test("Wales: soorten", () => {
  const one = x => { const r = showW("M4 : Eastbound : J24 Coldra : " + x); return r.files.length ? "File" : r.inc.map(i => [i.t, i.sub, i.cause, i.lorry].join("|"))[0]; };
  assert.equal(one("Road closed : Due to a collision"), "Afsluiting|Weg dicht|Ongeval|false");
  assert.equal(one("Lane closed : Due to broken down vehicle"), "Afsluiting|Rijstrook dicht|Gestrand voertuig|false");
  assert.equal(one("Exit slip road closed : Flooding"), "Afsluiting|Op- of afrit dicht|Overstroming|false");
  assert.equal(one("Closed to high sided vehicles : High winds"), "Afsluiting|Weg dicht|Harde wind|true");
  assert.equal(one("Collision"), "Ongeval|||false"); assert.equal(one("Congestion"), "File"); assert.equal(one("Road re-opened"), undefined); assert.equal(one("Now clear"), undefined);
});
test("Noord-Ierland: incidenten zonder coördinaten", () => {
  const closed = showN("Belfast - Lisburn Rd - Closed, Belfast", "Road users are advised that the A1 Lisburn Rd is currently closed due to a serious RTC. (17:01)").inc;
  assert.equal(closed.length, 1); assert.equal(closed[0].sub, "Weg dicht"); assert.equal(closed[0].cause, "Ongeval"); assert.deepEqual(closed[0].p, [54.58, -5.95]);
  assert.deepEqual(showN("M1 East Bound, M1, Craigavon", "A traffic collision on the M1 between J10 and J9").inc[0].p, [54.46, -6.4]);
  for (const s of ["the A1 Lisburn Rd has now been cleared and the road has been reopened. (17:45)", "the earlier traffic collision on the A1 has now been CLEARED. (14.30)", "The A1 Lisburn Rd has now reopened West bound"]) assert.equal(showN("A1, Belfast", s).inc.length, 0, s);
  assert.equal(showN("A1 Lisburn Road, Belfast", "Road closed", false, AT, "Fri, 25 Dec 2026 17:00:00 GMT").inc.length, 0, "ouder dan 12 uur");
  assert.equal(showN("Moyola Drive, Londonderry", "Security alert, road closed").inc.length, 0, "geen M- of A-weg");
});
test("Noord-Ierland: werk", () => {
  const w = (street, kind, dates, extra = "") => showN(`A0001, ${street}, BELFAST - ${kind}, A0001, ${street}, BELFAST`, `<div><p>Roadworks will operate ${dates}.<br></p><p><strong>Reason:</strong> Resurfacing<br></p>${extra}</div>`, true).inc;
  const long = "from 23:00 on Tue 27th Oct 2026 to 06:00 on Mon 18th Jan 2027", now = "from Mon 7th Sep 2026 to Fri 1st Jan 2027";
  assert.equal(w("LISBURN ROAD", "Lane closure", long).length, 0, "19:30 valt buiten 23-6 uur"); assert.equal(w("LISBURN ROAD", "Road closure", long).length, 1, "een dichte weg blijft staan");
  const x = w("LISBURN ROAD", "Lane closure", now)[0];
  assert.equal(x.road, "A1"); assert.equal(x.name, "Lisburn Road, Belfast"); assert.equal(x.det, "Resurfacing"); assert.equal(x.en, "2027-01-02T00:00:00Z"); assert.deepEqual(x.ev, ["Volgens planning"]);
  assert.equal(w("LISBURN ROAD", "Road closure", now, "<p>This is Footpath closure only.</p>").length, 0);
  assert.equal(w("LISBURN ROAD", "15 min Obstruction", now).length, 0); assert.equal(w("LISBURN ROAD", "Lane closure", "as follows:- 0700 - 1200").length, 0); assert.equal(w("LISBURN ROAD", "Road closure", "from Mon 4th Jan 2027 to Fri 8th Jan 2027").length, 0, "nog niet begonnen");
});
test("regio's: tijden en uitval", async () => {
  assert.equal(new Date(uk(2026, 7, 1, 12)).toISOString(), "2026-07-01T11:00:00.000Z"); assert.equal(inHours([1200, 360], Date.parse("2026-12-26T02:00:00Z")), true); assert.equal(inHours([570, 990], AT), false);
  const old = feeds.answer;
  try {
    const p = place(null), back = ms => { const c = p.file("regio.json"); for (const k in c) for (const t of ["at", "next"]) c[k][t] -= ms; fs.writeFileSync(process.env.GB_CACHE_REGIO, JSON.stringify(c)); };
    feeds.answer = (r, q) => q.url === "/incidents-events/rss.xml" ? r.end(wls("A55 : Both directions : Britannia Bridge : Road closed").replaceAll("26/12/2026 16:13", "01/01/2026 00:00")) : old(r);
    await p.run(); assert.equal(p.file("data.json").inc.length, 1); const n = feeds.asked; await p.run(); assert.equal(feeds.asked, n, "niet elke ronde ophalen");
    feeds.answer = r => { r.statusCode = 503; r.end(); };
    back(20 * 60e3); await assert.rejects(p.run(), /503/); assert.equal(p.file("data.json").inc.length, 1, "laatste stand blijft staan");
    back(3600e3); await assert.rejects(p.run(), /503/); assert.deepEqual(p.file("data.json").reg, [false, false, false, false]); assert.equal(p.file("data.json").static, true); assert.equal(p.file("data.json").inc.length, 0);
    feeds.answer = r => r.end("<html>storing</html>"); back(20 * 60e3); await assert.rejects(p.run(), /RSS/);
  } finally { feeds.answer = old; }
});
