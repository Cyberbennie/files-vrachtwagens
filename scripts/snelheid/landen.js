// Wettelijke maximumsnelheden voor vrachtwagens boven 3,5 t, per land. maak-snelheid.js maakt hier site/snelheid.json van.
// Alleen algemene limieten: wat geldt als er geen bord staat. Datum van nakijken: CHECKED.
// rij(vanTon, totEnMetTon, voertuig, [snelweg, autoweg, buiten de bebouwde kom, bebouwde kom], extra)
//   gewicht:  boven vanTon, tot en met totEnMetTon (null = geen bovengrens)
//   voertuig: ALLE | SOLO (zonder aanhanger) | COMBI (oplegger of aanhanger) | SOLO_OPL (zonder aanhanger of met oplegger) | AANH (met aanhanger)
//   autoweg:  autoweg of weg met gescheiden rijbanen. null = bestaat niet in dat land
//   extra:    region, from, until (jjjj-mm-dd, beide inclusief)
const CHECKED = "2026-12-29";
const ALLE = null, SOLO = ["solo"], COMBI = ["semi_trailer", "trailer"], SOLO_OPL = ["solo", "semi_trailer"], AANH = ["trailer"];
const rij = (min, max, vehicles, v, x = {}) => ({ min, max, vehicles, v, region: x.region || null, from: x.from || null, until: x.until || null });

const WEGCODE_BE = "2028-01-01", dagVoor = d => new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10);
const uk = (region, urban, zwaar) => [rij(3.5, 7.5, SOLO, [70, 60, 50, urban], { region }), rij(3.5, 7.5, COMBI, [60, 60, 50, urban], { region }), ...zwaar];

const LANDEN = {
  // RVV 1990 art. 20 en 22
  NL: { src: ["https://wetten.overheid.nl/BWBR0004825/2026-07-01#HoofdstukII_Paragraaf8_Artikel22"], rows: [rij(3.5, null, ALLE, [80, 80, 80, 50])] },
  // StVO § 3 lid 3 en § 18 lid 5
  DE: { src: ["https://www.gesetze-im-internet.de/stvo_2013/__3.html", "https://www.gesetze-im-internet.de/stvo_2013/__18.html"], note: "DE",
    rows: [rij(3.5, 7.5, SOLO, [80, 80, 80, 50]), rij(3.5, 7.5, COMBI, [80, 80, 60, 50]), rij(7.5, null, ALLE, [80, 80, 60, 50])] },
  // KB 1-12-1975 art. 11. Nieuwe wegcodes per gewest vanaf 1 januari 2028 (WEGCODE_BE; eerst 1 september 2026, daarna 1 juni 2027). Voor vrachtwagens verandert dan alleen Vlaanderen:
  // geen aparte 60 meer boven 7,5 t, dus 70 (Vlaams verkeersreglement art. 8 en 12). Brussel (art. 7 en 8) en Wallonië (art. 6 en 7) houden dezelfde limieten.
  // Uitstel: wegcode.be, 9 december 2026. In de besluiten zelf staat nog 1 juni 2027; schuift de datum weer, pas dan WEGCODE_BE aan.
  BE: { src: ["https://www.codedelaroute.be/fr/reglementation/1975120109~hra8v386pu", "https://www.codedelaroute.be/fr/download/drpqtvbz1c", "https://codex.vlaanderen.be/PrintDocument.ashx?id=1040219", "https://www.wegcode.be/nl/nieuws/inwerkingtreding-code-van-de-openbare-weg-uitgesteld-naar-1-januari-2028~rwhv37f9tm"],
    rows: [["flanders", 70, 50], ["brussels", 70, 30], ["wallonia", 90, 50]].flatMap(([region, licht, kom]) =>
      [rij(3.5, 7.5, ALLE, [90, 90, licht, kom], { region }), ...(region === "flanders"
        ? [rij(7.5, null, ALLE, [90, 90, 60, kom], { region, until: dagVoor(WEGCODE_BE) }), rij(7.5, null, ALLE, [90, 90, 70, kom], { region, from: WEGCODE_BE })]
        : [rij(7.5, null, ALLE, [90, 90, 60, kom], { region })])]) },
  // Code de la route R413-8
  FR: { src: ["https://content.preventionbtp.fr/pdf/droit_de_la_prevention/article-r413-8-du-code-de-la-route.pdf"], note: "FR",
    rows: [rij(3.5, 12, ALLE, [90, 90, 80, 50]), rij(12, null, SOLO, [90, 80, 80, 50]), rij(12, null, COMBI, [90, 80, 60, 50])] },
  // KDV 1967 § 58; 's nachts StVO § 42 lid 8
  AT: { src: ["https://www.oesterreich.gv.at/de/themen/mobilitaet/kfz/10/Seite.063300.html", "https://www.ris.bka.gv.at/Dokumente/Bundesnormen/NOR40276972/NOR40276972.html"], note: "AT",
    rows: [rij(3.5, null, ALLE, [80, 80, 70, 50])] },
  LU: { src: ["https://europa.eu/youreurope/citizens/travel/driving-abroad/road-rules-and-safety/luxembourg/index_fr.htm", "https://transports.public.lu/dam-assets/circulation-routiere/pdf-VITESSE.pdf"], rows: [rij(3.5, null, ALLE, [90, 90, 75, 50])] },
  // VRV art. 4a en 5
  CH: { src: ["https://www.lexfind.ch/tolv/260244/de"], rows: [rij(3.5, null, ALLE, [80, 80, 80, 50])] },
  // Codice della strada art. 142 lid 3, e, g en h
  IT: { src: ["https://www.brocardi.it/codice-della-strada/titolo-v/art142.html"],
    rows: [rij(3.5, 12, SOLO, [100, 80, 80, 50]), rij(3.5, 12, COMBI, [80, 70, 70, 50]), rij(12, null, ALLE, [80, 70, 70, 50])] },
  // Reglamento General de Circulación art. 48 en 50
  ES: { src: ["https://www.boe.es/buscar/act.php?id=BOE-A-2003-23514"], note: "ES", rows: [rij(3.5, null, ALLE, [90, 90, 80, 50])] },
  // Código da Estrada art. 27
  PT: { src: ["https://ansr.pt/sites/default/files/noticias-docs/Lei%20n.%C2%BA%2072-2013%20-%20Altera%20e%20Republica%20o%20C%C3%B3digo%20da%20Estrada.pdf"],
    rows: [rij(3.5, null, SOLO_OPL, [90, 80, 80, 50]), rij(3.5, null, AANH, [80, 70, 70, 40])] },
  // Færdselsloven § 43 lid 2
  DK: { src: ["https://www.lovguiden.dk/loven/f%C3%A6rdselsloven/43"], rows: [rij(3.5, null, ALLE, [80, 80, 80, 50])] },
  // Prawo o ruchu drogowym art. 20
  PL: { src: ["https://api.sejm.gov.pl/eli/acts/DU/1997/602/text/U/D19970602Lj.pdf"], rows: [rij(3.5, null, ALLE, [80, 80, 70, 50])] },
  // Zákon 361/2000 § 18
  CZ: { src: ["https://www.pracepropravniky.cz/zakony/o-provozu-na-pozemnich-komunikacich/paragraf-18/"], rows: [rij(3.5, null, ALLE, [80, 80, 80, 50])] },
  // Trafikförordning (1998:1276) 4 kap. 20 §
  SE: { src: ["https://data.riksdagen.se/dokument/sfs-1998-1276.html"], rows: [rij(3.5, null, SOLO, [90, 90, 80, 50]), rij(3.5, null, COMBI, [80, 80, 80, 50])] },
  // Trafikkregler § 13 nr. 4
  NO: { src: ["https://www.vegvesen.no/globalassets/kjoretoy/yrkestransport/truckersguide/donnadiesel_truckersguide_2021-web-en.pdf"], rows: [rij(3.5, null, ALLE, [80, 80, 80, 50])] },
  // In mph. Schotland: SSI 2026/366, vanaf 1 april 2027
  GB: { unit: "mph", src: ["https://www.gov.uk/speed-limits", "https://www.nidirect.gov.uk/articles/speed-limits-and-penalties-breaking-them", "https://www.legislation.gov.uk/ssi/2026/366/made"], note: "GB",
    rows: [
      ...uk("england", 30, [rij(7.5, null, ALLE, [60, 60, 50, 30], { region: "england" })]),
      ...uk("wales", 20, [rij(7.5, null, ALLE, [60, 60, 50, 20], { region: "wales" })]),
      ...uk("scotland", 30, [rij(7.5, null, ALLE, [60, 50, 40, 30], { region: "scotland", until: "2027-03-31" }), rij(7.5, null, ALLE, [60, 60, 50, 30], { region: "scotland", from: "2027-04-01" })]),
      ...uk("northern_ireland", 30, [rij(7.5, null, ALLE, [60, 50, 40, 30], { region: "northern_ireland" })]),
    ] },
  // Kelių eismo taisyklės 131
  LT: { src: ["https://reidasofficial.lt/keliu-eismo-taisykles/vaziavimo-greitis"], note: "LT", rows: [rij(3.5, null, ALLE, [90, 80, 80, 50])] },
  // Ceļu satiksmes noteikumi 101 en 103. Autoweg = ātrgaitas ceļš (bord 552)
  LV: { src: ["https://m.likumi.lv/doc.php?id=274865"], note: "LV", rows: [rij(3.5, 7.5, ALLE, [null, 120, 90, 50]), rij(7.5, null, ALLE, [null, 90, 90, 50])] },
  EE: { src: ["https://europa.eu/youreurope/citizens/travel/driving-abroad/road-rules-and-safety/estonia/index_et.htm"], rows: [rij(3.5, null, ALLE, [null, 90, 90, 50])] },
  // Tieliikennelaki 729/2018 § 99 en bijlage 5
  FI: { src: ["https://europa.eu/youreurope/citizens/travel/driving-abroad/road-rules-and-safety/finland/index_en.htm", "https://data.finlex.fi/api/media/statute/49525/mainPdf/main.pdf"], rows: [rij(3.5, null, ALLE, [80, 80, 80, 50])] },
  // Zákon 8/2009 § 16
  SK: { src: ["https://static.slov-lex.sk/pdf/SK/ZZ/2009/8/ZZ_2009_8_20260101.pdf"], rows: [rij(3.5, null, ALLE, [90, 90, 90, 50])] },
  // ZPrCP art. 46 t/m 48. Zonder aanhanger 90 op snelweg en autoweg als dat in de voertuigpapieren staat (note)
  SI: { src: ["https://pisrs.si/pregledPredpisa?id=ZAKO5793"], note: "SI", rows: [rij(3.5, null, SOLO, [80, 80, 80, 50]), rij(3.5, null, COMBI, [80, 80, 70, 50])] },
  // KRESZ (1/1975) 26. § (1) b): autópálya 80, andere wegen buiten de bebouwde kom 70 (ook autóút). Het plan voor een nieuwe KRESZ met hogere limieten was op 29-12-2026 nog niet aangenomen
  HU: { src: ["https://njt.jog.gov.hu/jogszabaly/1975-1-20-24"], note: "HU", rows: [rij(3.5, null, ALLE, [80, 70, 70, 50])] },
  // OUG 195/2002 art. 49 en 50 (wet 134/2022): C 110/100/90 (E-weg)/80, C1 (3,5 t tot 7,5 t) 90/85/80/70; met aanhanger of oplegger 10 km/u minder (art. 50 lid 2).
  // "Buiten de bebouwde kom" is hier de gewone weg; op E-wegen 10 km/u meer (note). Het hangt af van de trekker, niet van het totaalgewicht (note)
  RO: { src: ["https://legislatie.just.ro/Public/DetaliiDocument/255405", "https://colegu.eu/limite-de-viteza-romania/"], note: "RO",
    rows: [rij(3.5, 7.5, SOLO, [90, 85, 70, 50]), rij(3.5, 7.5, COMBI, [80, 75, 60, 50]), rij(7.5, null, SOLO, [110, 100, 80, 50]), rij(7.5, null, COMBI, [100, 90, 70, 50])] },
  // Zakon o sigurnosti prometa na cestama (NN 67/2008) art. 55: boven 3,5 t (geen bus) autocesta 90, andere wegen 80 (ook brza cesta); vergeleken met de EU-site Your Europe
  HR: { src: ["https://narodne-novine.nn.hr/eli/sluzbeni/2008/67/2224", "https://europa.eu/youreurope/citizens/travel/driving-abroad/road-rules-and-safety/croatia/index_en.htm"], rows: [rij(3.5, null, ALLE, [90, 80, 80, 50])] },
  // Закон за движението по пътищата чл. 21 (laatst gewijzigd ДВ 64/2025): C1 en C1E 100/100/80/50, C en CE 90/90/80/50. De indeling gaat op rijbewijscategorie (note).
  // De EU-site Your Europe noemt andere limieten (snelweg 100, met aanhanger 90 en 70 buiten de kom; gevaarlijke stoffen 90/50/40): wij volgen de wet en noemen de lagere in de note
  BG: { src: ["https://iisda.government.bg/adm_services/service_regulatory_file/39280_295023", "https://europa.eu/youreurope/citizens/travel/driving-abroad/road-rules-and-safety/bulgaria/index_en.htm"], note: "BG",
    rows: [rij(3.5, 7.5, ALLE, [100, 100, 80, 50]), rij(7.5, null, ALLE, [90, 90, 80, 50])] },
  // ν. 5209/2025 art. 24 (ΦΕΚ A' 100/13-6-2025): boven 3,5 t zonder aanhanger 85/80/80, met aanhanger of oplegger 80/70/70; binnen de bebouwde kom 30, of 50 op brede wegen (note)
  GR: { src: ["https://api.et.gr/apiLAW/1/2025/5209/pdf", "https://europa.eu/youreurope/citizens/travel/driving-abroad/road-rules-and-safety/greece/index_en.htm"], note: "GR",
    rows: [rij(3.5, null, SOLO, [85, 80, 80, 30]), rij(3.5, null, COMBI, [80, 70, 70, 30])] },
  // Zakon o bezbednosti saobraćaja na putevima art. 43, 44 en 45: tot en met 7,5 t zonder aanhanger 100/80/80, boven 7,5 t of met aanhanger of oplegger 90/70/70. Op paragraf.rs is de laatste wijziging nr. 19/2025
  RS: { src: ["https://www.pravno-informacioni-sistem.rs/viewAct/8b57d1e9-9b34-4fa0-9693-7ceb6da65486", "https://www.paragraf.rs/propisi/zakon_o_bezbednosti_saobracaja_na_putevima.html"],
    rows: [rij(3.5, 7.5, SOLO, [100, 80, 80, 50]), rij(3.5, 7.5, COMBI, [90, 70, 70, 50]), rij(7.5, null, ALLE, [90, 70, 70, 50])] },
  // S.I. 255/2022: categorie N2 en N3 (boven 3,5 t), ook met oplegger of aanhanger O3/O4 (boven 3,5 t): snelweg 90, andere wegen 80. Lichtere aanhanger, 60 op kleine landwegen en 30 in steden: zie note
  IE: { src: ["https://www.irishstatutebook.ie/eli/2022/si/255", "https://www.gov.ie/en/press-release/f1751-speed-limits-on-rural-local-roads-change-from-80kmh-to-60kmh", "https://www.gov.ie/ga/an-roinn-iompair/preaseisiuinti/minister-for-transport-directs-review-of-urban-speed-limits-to-enhance-road-safety"], note: "IE",
    rows: [rij(3.5, null, ALLE, [90, 80, 80, 50])] },
};
module.exports = { LANDEN, CHECKED };
