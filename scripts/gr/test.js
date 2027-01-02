// node --test scripts/gr/test.js
const test = require("node:test"), assert = require("node:assert");
const { trafficGR, messagesGR, banGR, athensUTC, normGR, PERIODES } = require("./convert.js");
const punten = require("./punten.json");
const NOW = Date.parse("2027-01-02T11:28:00Z");

const E = punten.vds.filter(v => v[1] === "E").sort((a, b) => a[2] - b[2]), i0 = E.findIndex(v => v[2] > 20);
const xml = (f, ts = "2027-01-02T13:26:00") => "<oneMinuteData>" + E.map((v, i) => { const [s, o] = f(i - i0); return `<vdsData unitID="${v[0]}" timestamp="${ts}" speed="${s}" trafficFlow="900" occupancy="${o}" status="1"/>`; }).join("") + "</oneMinuteData>";

test("file: zeven trage meetpunten naast elkaar op de A6 richting Elefsina", () => {
  const { files, stats } = trafficGR(xml(i => i >= 0 && i < 7 ? [20, 40] : [88, 5]), punten, NOW);
  assert.strictEqual(stats.used, E.length); assert.strictEqual(files.length, 1);
  const f = files[0], km = E[i0 + 6][2] - E[i0][2];
  assert.strictEqual(f.road, "A6"); assert.match(f.name, /→ Elefsina$/); assert.strictEqual(f.cs, 20); assert.strictEqual(f.len, Math.round(km * 1000));
  assert.strictEqual(f.delay, Math.round(km * 3600 * (1 / 20 - 1 / 80))); assert.strictEqual(f.st, "2027-01-02T11:26:00Z");
  assert.ok(f.segs[0].p[0][1] > f.segs[0].p[6][1], "loopt in de rijrichting: van oost naar west");
});
test("geen file: een los meetpunt, lege weg (0), trage auto op lege weg, oude meting", () => {
  assert.strictEqual(trafficGR(xml(i => i === 0 ? [10, 50] : [88, 5]), punten, NOW).files.length, 0);
  assert.strictEqual(trafficGR(xml(i => i >= 0 && i < 7 ? [0, 0] : [88, 5]), punten, NOW).files.length, 0);
  assert.strictEqual(trafficGR(xml(i => i >= 0 && i < 7 ? [30, 3] : [88, 5]), punten, NOW).files.length, 0);
  const oud = trafficGR(xml(() => [10, 50], "2027-01-02T12:30:00"), punten, NOW);
  assert.deepStrictEqual([oud.files.length, oud.stats.newest], [0, 0]);
});

// regel zoals in latest.csv
const A1 = ["141+600", "Ε75/Α1", "ΑΘΗΝΑ", "<38.77>", "<22.78>"];
const row = (l1, l2, o = {}) => { const r = Array(25).fill(""); r[0] = o.op || "ΝΕΑ_ΟΔΟΣ"; r[1] = `<${o.file || "202701021317"}>`; r[2] = o.id || "VMS"; r[3] = `<${o.posted || "202701021200"}>`; l1.forEach((x, i) => r[4 + i] = x); l2.forEach((x, i) => r[12 + i] = x); (o.loc || A1).forEach((x, i) => r[20 + i] = x); return r.join(";"); };
const msg = (...rows) => messagesGR("\uFEFF" + rows.join("\r\n") + "\r\n", punten.a3, NOW).inc;

test("pech met Latijnse letters ertussen, Engelse tekst mee, vluchtstrook dicht", () => {
  const [x, ...rest] = msg(row(["ΠΡΟΣΟΧΗ !", "ΑΚΙΝΗΤΟΠΟΙΗMENO ΟΧΗΜΑ", "ΣΕ 18 ΧΛΜ", "ΛΕΑ ΚΛΕΙΣΤΗ"], ["STRANDED VEHICLE", "18 KM AHEAD"]));
  assert.strictEqual(rest.length, 0);
  assert.deepStrictEqual([x.road, x.name, x.t, x.sub, x.ev, x.st], ["A1", "km 142 → Athens", "Gestrand voertuig", "Voertuig met pech", ["Vluchtstrook dicht"], "2027-01-02T10:00:00Z"]);
  assert.match(x.det, /ΟΧΗΜΑ.* \/ STRANDED VEHICLE 18 KM AHEAD$/); assert.ok(!("at" in x) && !("to" in x));
});
test("soorten", () => {
  const k = (...l) => { const x = msg(row(l, []))[0]; return x && (x.sub || x.t); };
  assert.strictEqual(k("ΑΤΥΧΗΜΑ", "ΣΕ 2 ΧΛΜ"), "Ongeval");
  assert.strictEqual(k("ΠΡΟΣΟΧΗ ΕΡΓΑΣΙΕΣ", "6 ΧΛΜ ΜΕΤΑ ΤΟΝ", "ΚΟΜΒΟ ΑΜΜΟΤΟΠΟΥ", "Λ.Ε.Α. ΚΛΕΙΣΤΗ"), "Wegwerkzaamheden");
  assert.strictEqual(k("ΠΑΡΑΚΑΜΨΗ 2 ΛΩΡΙΔΩΝ", "ΜΕΤΑ ΤΟΝ Α/Κ ΒΑΓΙΩΝ"), "Rijstrook dicht");
  assert.strictEqual(k("ΚΙΝΗΣΗ ΣΕ ΜΙΑ ΛΩΡΙΔΑ ΣΤΗΝ", "ΕΙΣΟΔΟ ΕΓΝΑΤΙΑΣ ΟΔΟΥ"), "Rijstrook dicht");
  assert.strictEqual(k("ΠΡΟΣΟΧΗ !", "ΚΙΝΟΥΜΕΝΟ ΖΩΟ"), "Dieren op de weg");
  assert.strictEqual(k("ΚΛΕΙΣΤΟΣ ΔΡΟΜΟΣ"), "Weg dicht");
  assert.strictEqual(k("ΟΥΡΑ ΟΧΗΜΑΤΩΝ"), "Langzaam rijdend verkeer");
  for (const tip of [["ΚΑΛΗ ΧΡΟΝΙΑ", "ΚΑΛΑ ΚΑΙ ΑΣΦΑΛΗ", "ΤΑΞΙΔΙΑ"], ["ΜΗΝ ΟΔΗΓΕΙΤΕ ΣΤΗ ΛΕΑ"], ["ΤΗΡΩ ΑΠΟΣΤΑΣΗ"], ["ΟΔΗΓΩ ΣΤΟ ΧΙΟΝΙ"], ["ΥΨΗΛΟΣ ΚΙΝΔΥΝΟΣ ΠΥΡΚΑΓΙΑΣ"], [". ."]]) assert.strictEqual(k(...tip), undefined, tip[0]);
});
test("rijverbod op het bord: alleen op de dag zelf en tot het einde", () => {
  const t = ["ΑΠΑΓΟΡΕΥΣΗ", "ΚΥΚΛΟΦΟΡΙΑΣ", "ΦΟΡΤΗΓΩΝ>=3,5 Τ", "16:00-22:00"], w = ["ΠΡΟΣΟΧΗ ΕΡΓΑΣΙΕΣ"];
  assert.deepStrictEqual(msg(row(w, t)).map(x => [x.sub, x.lorry]), [["Wegwerkzaamheden", false], ["Verboden voor vrachtwagens", true]]);
  assert.strictEqual(msg(row(w, t, { posted: "202701011000" })).length, 1);
  assert.strictEqual(msg(row(w, [...t.slice(0, 3), "08:00-13:00"])).length, 1);
  assert.strictEqual(msg(row(["ΑΠΑΓΟΡΕΥΣΗ", "ΠΡΟΣΠΕΡΑΣΗΣ ΦΟΡΤΗΓΩΝ"], [])).length, 0);
});
test("A3: plek uit de kilometer; zelfde voorval op twee borden: het dichtstbijzijnde bord blijft", () => {
  const o = (id, x = {}) => ({ op: "ΚΕΝΤΡΙΚΗ_ΟΔΟΣ_Ε65", id, loc: [], ...x }), p = n => ["ΑΚΙΝΗΤΟΠΟΙΗΜΕΝΟ ΟΧΗΜΑ", `ΣΕ ${n} ΧΛΜ`];
  const r = msg(row(p(18), [], o("VMS-Ε(124.000)")), row(p(8), [], o("ΚΑΛΑΜΠΑΚΑ-Ε(134.000)")));
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].name, "km 134 → Egnatia"); assert.strictEqual(r[0].road, "A3");
  assert.deepStrictEqual(r[0].p, [39.6904, 21.6315]);
});
test("oud: vorige stand, .old, te oud bestand, te oude tekst", () => {
  const t = ["ΑΤΥΧΗΜΑ"];
  assert.strictEqual(msg(row(t, [], { file: "202701021302" }), row(["ΚΑΛΗ ΧΡΟΝΙΑ"], [])).length, 0);
  assert.strictEqual(msg(row(t, [], { id: "X.old" })).length, 0);
  assert.strictEqual(msg(row(t, [], { file: "202701021100" })).length, 0);
  assert.strictEqual(msg(row(t, [], { posted: "202612301200" })).length, 0);
});
test("rijverbod begin 2027", () => {
  assert.deepStrictEqual(banGR(NOW), { now: [], next: { k: "in", st: "2027-01-03T13:00:00Z", en: "2027-01-03T19:00:00Z" } });
  assert.deepStrictEqual(banGR(Date.parse("2027-01-06T14:00:00Z")), { now: [{ k: "in", st: "2027-01-06T13:00:00Z", en: "2027-01-06T19:00:00Z" }], next: null });
  for (const [d, a, b, k] of PERIODES) assert.ok(!isNaN(Date.parse(d)) && a < b && ["out", "in"].includes(k));
});
test("omrekenen gelijk aan Europe/Athens, ook rond de zomertijd", () => {
  for (const d of ["2027-01-03", "2027-03-27", "2027-03-28", "2027-07-02", "2027-10-30", "2027-10-31"]) for (const h of [9, 15.5, 22])
    assert.strictEqual(new Date(athensUTC(d, h)).toLocaleString("sv", { timeZone: "Europe/Athens" }), `${d} ${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}:00`);
});
test("normaliseren", () => { assert.strictEqual(normGR("Λ.Ε.Α. κλειστή!"), " ΛΕΑ ΚΛΕΙΣΤΗ "); assert.strictEqual(normGR("DRIVE SAFE"), " DRIVE SAFE "); });
test("echte regel van de A5: weg, kilometer en plek uit de goede kolommen", () => {
  const [x] = msg("ΝΕΑ_ΟΔΟΣ_ΙΟΝΙΑ;<202701021317>;AMPELIA-I0;<202701021157>;ΚΙΝΗΣΗ ΣΕ ΜΙΑ ΛΩΡΙΔΑ ΣΤΗΝ;ΕΙΣΟΔΟ ΕΓΝΑΤΙΑΣ ΟΔΟΥ;ΠΡΟΣ ΗΓΟΥΜΕΝΙΤΣΑ;;IO_1;NO_1.bmp;ΠΡΟΣΟΧΗ ΚΙΝΔΥΝΟΣ;;;;;;;NO_1.bmp;ΠΡΟΣΟΧΗ ΚΙΝΔΥΝΟΣ;;192+045;Ε55/Α5;ΙΩΑΝΝΙΝΑ;<39.529678>;<20.876652>");
  assert.deepStrictEqual([x.road, x.name, x.p, x.sub], ["A5", "km 192 → Ioannina", [39.5297, 20.8767], "Rijstrook dicht"]);
});
