// Tolbestand voor de routeplanner (konvoi.trucktrafficinfo.com): site/data-tol.json, met wegen en tarieven voor NL, BE, LU en DE.
// De opbouw is afgesproken met het project van de routeplanner en staat in de README ("Tolbestand voor de routeplanner").
// Tarief of wegenlijst veranderd? Pas het hier aan, zet GECONTROLEERD op de dag van nakijken en draai: node --test scripts/tol/test.js
const GECONTROLEERD = "2026-12-28";

const reeks = (van, tot) => Array.from({ length: tot - van + 1 }, (_, i) => van + i);
const ALLE_EURO = reeks(0, 6);
const lijst = s => s.trim().split(/\s+/);
const weg = (regio, x) => ({ regio, alles: false, snelwegen: false, letters: [], nummers: [], ...x });
// w = [bovenTon, totEnMetTon]; as = [assenVan, assenTot]
const regel = (regio, [van, tot], w, as, euro, co2, prijs, btw, bron) =>
  ({ regio, van, tot, bovenTon: w[0], totEnMetTon: w[1], assenVan: as[0], assenTot: as[1], euro, co2, prijs, btw, bron });
const GEEN_AS = [null, null];

// ---- Nederland: Wet vrachtwagenheffing. Wegen: "Wegvakken waar de vrachtwagenheffing wordt geheven" (RDW).
// Bijna elke weg telt maar voor een deel; de opbouw kent geen van-tot. Gemeentelijke straten zonder wegnummer ontbreken.
// N198, N419, N451 en N452 zijn korte stukken in de trajecten N212 en N207.
const NL_BRON = "https://www.vrachtwagenheffing.nl/dit-gaat-u-betalen";
const NL_WEGEN = lijst(`A1 A2 A4 A5 A6 A7 A8 A9 A10 A12 A13 A15 A16 A17 A18 A20 A22 A27 A28 A29 A30 A32 A35 A37 A38 A44 A50 A58 A59 A65 A67 A73 A74 A76 A77 A79
  A200 A205 A208 A256 A325 A326 A348 A838 N2 N11 N44 N50 N65 N198 N201 N207 N209 N212 N214 N221 N225 N230 N235 N237 N244 N246 N247 N260 N263 N268 N278 N279
  N280 N281 N282 N285 N321 N322 N323 N324 N325 N401 N419 N451 N452 N470 N640 N641 N781`);
const NL_TON = [[3.5, 11.999], [11.999, 17.999], [17.999, 32], [32, null]];
// per periode en gewicht: euro 0 t/m 6 bij CO2-klasse 1, daarna CO2-klasse 2 t/m 5
const NL_PRIJS = [
  [["2026-09-01", "2026-12-31"], [
    [0.211, 0.172, 0.164, 0.143, 0.126, 0.102, 0.088, 0.079, 0.071, 0.049, 0.019],
    [0.304, 0.244, 0.232, 0.206, 0.178, 0.145, 0.125, 0.113, 0.100, 0.069, 0.027],
    [0.337, 0.283, 0.269, 0.239, 0.205, 0.165, 0.141, 0.128, 0.114, 0.078, 0.028],
    [0.379, 0.318, 0.305, 0.271, 0.231, 0.183, 0.156, 0.143, 0.129, 0.087, 0.030]]],
  [["2027-01-01", "2027-12-31"], [
    [0.279, 0.226, 0.216, 0.189, 0.166, 0.135, 0.116, 0.106, 0.094, 0.064, 0.026],
    [0.401, 0.323, 0.306, 0.272, 0.235, 0.192, 0.165, 0.148, 0.132, 0.090, 0.036],
    [0.445, 0.375, 0.355, 0.316, 0.271, 0.218, 0.187, 0.169, 0.151, 0.103, 0.037],
    [0.499, 0.419, 0.402, 0.357, 0.305, 0.242, 0.206, 0.187, 0.169, 0.113, 0.040]]],
];
const nlTarieven = () => NL_PRIJS.flatMap(([per, rijen]) => rijen.flatMap((p, i) => p.map((prijs, k) => k < 7
  ? regel(null, per, NL_TON[i], GEEN_AS, [k], [1], prijs, null, NL_BRON)
  : regel(null, per, NL_TON[i], GEEN_AS, ALLE_EURO, [k - 5], prijs, null, NL_BRON))));

// ---- België: Viapass. Vlaanderen en Brussel zijn een belasting (geen btw), Wallonië is een vergoeding exclusief btw.
// Wegen Vlaanderen: bijlage 2 bij de Vlaamse Codex Fiscaliteit (lijst sinds 1-1-2024). Wegen Wallonië: het net van SOFICO
// (arrêté 29-4-2010, bijgewerkte bijlage). De kaart van Viapass (2024) toont ook de N91 bij Namen; die staat niet in de bijlage en zit er niet in. Vanaf 1 juli 2027 geldt in Wallonië een nieuwe lijst (arrêté 15-10-2026).
const BE_BRON = "https://www.viapass.be/en/rates/";
const VL_WEGEN = lijst(`R0 R1 R2 R4 R8 R14 R31 R32 R33 N1 N2 N3 N4 N5 N6 N7 N8 N9 N10 N12 N13 N14 N15 N16 N19 N19g N20 N28 N31 N32 N34 N34a N34f N34i N35 N36 N37
  N38 N42 N43 N44 N47 N49 N50 N58 N60 N70 N71 N73 N74 N75 N76 N80 N101 N101a N101b N111 N180 N186 N223 N320 N320a N350 N358 N376 N382 N424 N450 N456 N458
  N474 N713 N715 N722`);
const WA_WEGEN = lijst(`B501 B601 B602 B901 R0 R3 R3a R5 R5a R9 R24 R50 R52 N3 N4 N5 N5g N5j N5k N6 N7 N20 N25 N25a N29 N30 N40 N50 N53 N54 N54a N56 N58 N58a N60
  N62 N63 N63a N63b N65 N66 N80 N81 N82 N83 N89 N90 N90b N97 N224 N243 N246 N246a N257 N552 N568 N568a N588 N610 N684 N804 N830 N839 N912`);
const BE_TON = [[3.5, 11.999], [11.999, 32], [32, null]];
const BE_PRIJS = require("./be-tarieven.js");
const beTarieven = () => BE_PRIJS.flatMap(({ regio, van, tot, rijen }) => rijen.flatMap(([euro, co2, prijzen]) => prijzen.map((prijs, i) =>
  regel(regio, [van, tot], BE_TON[i], GEEN_AS, euro, co2, prijs, regio === "wallonie" ? false : null, BE_BRON))));

// ---- Luxemburg: Eurovignet per dag, vanaf 12 t. Vanaf 26 maart 2027 komen er nieuwe prijzen en geldt het ook boven 3,5 t: dan hier aanvullen (en vanafTon).
const LU_BRON = "https://www.eurovignettes.eu/portal/en/tariffs/tariffs";
const LU_PRIJS = [["1-3", [null, 3], [14, 12, 11, 9, 9, 8, 8, 7, 6, 5, 2]], ["4+", [4, null], [24, 21, 18, 16, 14, 14, 13, 12, 10, 8, 4]]];
const luTarieven = () => LU_PRIJS.flatMap(([, as, p]) => p.map((prijs, k) => k < 7
  ? regel(null, ["2026-01-01", "2027-03-25"], [11.999, null], as, [k], [1], prijs, null, LU_BRON)
  : regel(null, ["2026-01-01", "2027-03-25"], [11.999, null], as, ALLE_EURO, [k - 5], prijs, null, LU_BRON)));

// ---- Duitsland: alle Autobahnen en Bundesstraßen (BFStrMG § 1), prijs = som van de vier delen in Anlage 1 BFStrMG, in cent.
// CO2-klasse 2 t/m 4 bestaat alleen voor Euro 6. Klasse 5 (zonder uitstoot) is tot en met 30 juni 2031 vrij.
// Niet in de opbouw te vangen: Euro 2 en 3 met roetfilter vallen een klasse gunstiger uit; de A6 (Franse grens - Saarbrücken-Fechingen) en de A5
// (Zwitserse/Franse grens - Müllheim/Neuenburg) zijn vrij.
const DE_BRON = "https://www.gesetze-im-internet.de/bfstrmg/";
const DE_KLASSEN = [ // ton, assen, infrastructuur, lucht per euroklasse 0-6, geluid, CO2 [euro 0-1, 2-3, 4-5, 6, klasse 2, 3, 4]
  [[3.5, 7.499], GEEN_AS, 5.2, [10.2, 10.2, 9.8, 7.9, 5.5, 4.3, 1.1], 1.4, [8.0, 8.0, 8.0, 7.4, 7.0, 6.7, 3.7]],
  [[7.499, 11.999], GEEN_AS, 6.6, [11.4, 11.4, 11.3, 8.8, 5.9, 4.3, 1.5], 1.6, [8.0, 8.0, 8.0, 8.0, 7.6, 7.2, 4.0]],
  [[11.999, 18], GEEN_AS, 10.7, [12.3, 12.3, 12.1, 10.1, 6.3, 5.2, 1.5], 1.6, [10.4, 10.4, 10.0, 10.0, 9.6, 9.0, 5.0]],
  [[18, null], [null, 3], 14.1, [16.9, 16.9, 16.4, 13.4, 8.0, 6.2, 2.2], 1.6, [15.8, 13.8, 13.4, 12.4, 11.8, 11.1, 6.3]],
  [[18, null], [4, 4], 15.5, [18.7, 18.7, 18.2, 14.9, 8.7, 6.2, 2.3], 1.2, [15.8, 13.8, 13.4, 13.4, 12.8, 12.0, 6.8]],
  [[18, null], [5, null], 15.5, [18.7, 18.7, 18.2, 14.9, 8.7, 6.2, 2.3], 1.2, [16.2, 16.2, 16.0, 15.8, 15.0, 14.2, 7.9]],
];
const deTarieven = () => DE_KLASSEN.flatMap(([ton, as, infra, lucht, geluid, co2]) => {
  const euro = (e, c) => Math.round((infra + lucht[e] + geluid + c) * 10) / 1000, per = ["2024-07-01", null];
  return [...ALLE_EURO.map(e => regel(null, per, ton, as, [e], [1], euro(e, co2[[0, 0, 1, 1, 2, 2, 3][e]]), null, DE_BRON)),
    ...[2, 3, 4].map(k => regel(null, per, ton, as, [6], [k], euro(6, co2[k + 2]), null, DE_BRON)),
    regel(null, ["2026-01-01", "2031-06-30"], ton, as, ALLE_EURO, [5], 0, null, DE_BRON)];
});

const landen = () => ({
  NL: { soort: "km", vanafTon: 3.5, wegen: [weg(null, { nummers: NL_WEGEN })], tarieven: nlTarieven() },
  BE: { soort: "km", vanafTon: 3.5, wegen: [
    weg("brussel", { alles: true, snelwegen: true }),
    weg("vlaanderen", { snelwegen: true, letters: ["A"], nummers: VL_WEGEN }),
    weg("wallonie", { snelwegen: true, letters: ["A"], nummers: WA_WEGEN })], tarieven: beTarieven() },
  LU: { soort: "dag", vanafTon: 12, wegen: [weg(null, { snelwegen: true, nummers: lijst("A1 A3 A4 A6 A7 A13 B7 B40") })], tarieven: luTarieven() },
  DE: { soort: "km", vanafTon: 3.5, wegen: [weg(null, { snelwegen: true, letters: ["A", "B"] })], tarieven: deTarieven() },
});
const maakPlanner = () => ({ versie: 1, gen: new Date().toISOString().replace(/\.\d+Z$/, "Z"), gecontroleerd: GECONTROLEERD, landen: landen() });
module.exports = { maakPlanner };
