// Feiten over vrachtwagentol per land, zonder prijzen. De uitleg in 12 talen staat in site/i18n.js.
// maak-tol.js maakt hier site/tol.json van. Datum van nakijken: CHECKED.
// rule(systeem, wegen, gewicht, kastje, extra)
//   systeem: per_km | per_period (vignet: dag, week, maand, jaar) | per_section (tolpoort of traject)
//   wegen:   all_roads | main_roads (snelwegen en een deel van de andere wegen) | motorways | some_motorways | listed_roads (zie roads)
//   gewicht: null = alle voertuigen, of geen grens bekend; anders [ton, true als de grens zelf meetelt]
//   kastje:  required | optional | not_used
//   extra:   axles (vanaf zoveel assen, aanhanger meegeteld), from, until (jjjj-mm-dd, beide inclusief), status "draft" (nog niet definitief), roads, name
const CHECKED = "2026-12-28";
const rule = (system, scope, w, device, x = {}) => ({
  name: x.name || null, system, scope, roads: x.roads || null,
  min_weight_t: w ? w[0] : null, min_weight_included: w ? w[1] : null, min_axles: x.axles || null,
  device, valid_from: x.from || null, valid_until: x.until || null, status: x.status || "in_force",
});
const over = t => [t, false], vanaf = t => [t, true];

const LANDEN = {
  NL: { site: "https://www.vrachtwagenheffing.nl/", src: ["https://ondernemersplein.overheid.nl/heffing-voor-vrachtwagens-vanaf-3500-kg"],
    rules: [rule("per_km", "main_roads", over(3.5), "required", { name: "Vrachtwagenheffing", from: "2026-07-01" })] },
  DE: { site: "https://www.toll-collect.de/", src: ["https://www.wko.at/transport/maut-lkw-deutschland", "https://www.ihk.de/stuttgart/branchen/verkehrswirtschaft/gueterverkehr/merkblatt-maut-682528"],
    rules: [rule("per_km", "main_roads", over(3.5), "optional", { name: "Lkw-Maut" })] },
  BE: { site: "https://www.viapass.be/", src: ["https://viapass.be/en/who-is-it-for/", "https://viapass.be/en/faqs-and-resources/faqs/"],
    rules: [rule("per_km", "main_roads", over(3.5), "required", { name: "Viapass" })] },
  FR: { site: "https://www.autoroutes.fr/", src: ["https://www.eurotoll.eu/fr/nos-reseaux/telepeage-poids-lourds-france/alsace-reseau-r-pass/", "https://strasinfo.fr/2026/12/27/taxe-poids-lourds-r-pass-alsace-tarifs/"],
    rules: [rule("per_section", "some_motorways", null, "optional", { name: "Péage" }),
      rule("per_km", "listed_roads", over(3.5), "optional", { name: "R-Pass", from: "2027-01-01", roads: ["A35", "A36", "D83", "D502", "D504", "D1363"] })] },
  AT: { site: "https://www.go-maut.at/", src: ["https://www.usp.gv.at/themen/betrieb-und-umwelt/transport-und-verkehr/weitere-informationen-transport-und-verkehr/go-maut.html"],
    rules: [rule("per_km", "motorways", over(3.5), "required", { name: "GO-Maut" })] },
  LU: { site: "https://www.eurovignettes.eu/", src: ["https://guichet.public.lu/fr/entreprises/import-export/transit/transit-ue/e-vignette-poids-lourds.html", "https://trans.info/en/eurovignette-trucks-over-3-5-tonnes-2027-519706"],
    rules: [rule("per_period", "motorways", vanaf(12), "not_used", { name: "Eurovignette", until: "2027-03-25" }),
      rule("per_period", "motorways", over(3.5), "not_used", { name: "Eurovignette", from: "2027-03-26", status: "draft" })] },
  CH: { site: "https://www.bazg.admin.ch/de/schwerverkehrsabgabe-lsva", src: ["https://www.bazg.admin.ch/dam/en/sd-web/kpSj-tYrf6uC/r_15-02-02_%20bestimmungen_lsva%20iii%20v1.1%20E.pdf"],
    rules: [rule("per_km", "all_roads", over(3.5), "optional", { name: "LSVA" })] },
  IT: { site: "https://www.autostrade.it/", src: ["https://web.uta.com/en/tolls/italy"],
    rules: [rule("per_section", "some_motorways", null, "optional", { name: "Pedaggio" })] },
  ES: { site: "https://www.transportes.gob.es/", src: ["https://www.logifie.com/es/blog/spain-motorway-tolls-trucks-2027", "https://orain.eus/es/actualidad/economia/2025/10/22/la-diputacion-bizkaia-plantea-un-incremento-medio-del-35-en-tarifas-peajes-canon-vehiculos-pesados-en-2026/", "https://www.transportealdia.es/alava-regula-los-peajes-para-camiones-de-mas-de-35-toneladas-en-ocho-vias-de-alta-capacidad/"],
    rules: [rule("per_section", "some_motorways", null, "optional", { name: "Peaje" }),
      rule("per_section", "listed_roads", over(3.5), "optional", { name: "Gipuzkoa (Bidegi)", roads: ["N-1", "A-15"] }),
      rule("per_section", "listed_roads", null, "optional", { name: "Bizkaia (Interbiak)", roads: ["AP-8", "N-240", "N-636", "N-637", "BI-625"] })] },
  PT: { site: "https://www.portugaltolls.com/", src: ["https://transitoagora.pt/guia/portagens-portugal-guia", "https://antram.pt/conteudo/4425-isencao-de-portagens-na-a41-crep-a19-e-a8-para-pesados"],
    rules: [rule("per_section", "some_motorways", null, "optional", { name: "Portagens" })] },
  DK: { site: "https://vejafgifter.dk/", src: ["https://vejafgifter.dk/en"],
    rules: [rule("per_km", "main_roads", vanaf(12), "optional", { name: "KmToll", until: "2027-01-04" }),
      rule("per_km", "main_roads", over(3.5), "optional", { name: "KmToll", from: "2027-01-05" })] },
  PL: { site: "https://etoll.gov.pl/", src: ["https://etoll.gov.pl/"],
    rules: [rule("per_km", "main_roads", over(3.5), "optional", { name: "e-TOLL" }),
      rule("per_section", "listed_roads", null, "optional", { name: "A1, A2", roads: ["A1", "A2"] }),
      rule("per_section", "listed_roads", null, "optional", { name: "A4 Katowice–Kraków", roads: ["A4"], until: "2027-03-15" })] },
  CZ: { site: "https://myto.gov.cz/en", src: ["https://myto.gov.cz/en"],
    rules: [rule("per_km", "main_roads", over(3.5), "required", { name: "MYTO CZ" })] },
  SE: { site: "https://www.eurovignettes.eu/", src: ["https://www.skatteverket.se/foretag/skatterochavdrag/bilochtrafikiforetaget/vagavgiftforutlandskatungafordon.4.18e1b10334ebe8bc80004721.html", "https://trans.info/en/eurovignette-trucks-over-3-5-tonnes-2027-519706"],
    rules: [rule("per_period", "main_roads", vanaf(12), "not_used", { name: "Eurovignette", until: "2027-03-25" }),
      rule("per_period", "main_roads", over(3.5), "not_used", { name: "Eurovignette", from: "2027-03-26" })] },
  NO: { site: "https://www.autopass.no/en/user/compulsory-tag/", src: ["https://www.autopass.no/en/user/compulsory-tag/"],
    rules: [rule("per_section", "listed_roads", null, "required", { name: "AutoPASS" })] },
  GB: { site: "https://www.gov.uk/hgv-levy", src: ["https://www.gov.uk/hgv-levy"],
    rules: [rule("per_period", "all_roads", vanaf(12), "not_used", { name: "HGV levy" })] },
  LT: { site: "https://vialietuva.lt/en/via-toll-en", src: ["https://vialietuva.lt/en/via-toll-en"],
    rules: [rule("per_period", "main_roads", null, "not_used", { name: "Vignette", until: "2026-12-31" }),
      rule("per_km", "main_roads", null, "optional", { name: "Via Toll", from: "2027-01-01" })] },
  LV: { site: "https://www.lvvignette.eu/", src: ["https://www.lvvignette.eu/"],
    rules: [rule("per_period", "main_roads", over(3), "not_used", { name: "Vignette" })] },
  EE: { site: "https://teetasu.ee/", src: ["https://teetasu.ee/"],
    rules: [rule("per_period", "all_roads", over(3.5), "not_used", { name: "Teekasutustasu" })] },
  // toll_status "none_found": geen tol gevonden, maar niet door een officiële bron bevestigd
  FI: { site: null, src: [], rules: [] },
  SK: { site: "https://www.emyto.sk/", src: ["https://www.emyto.sk/en/changes-1-january-2027"],
    rules: [rule("per_km", "main_roads", over(3.5), "required", { name: "e-myto" })] },
  // Karawankentunnel (A2): aparte tol, zie tekst
  SI: { site: "https://www.darsgo.si/", src: ["https://www.gov.si/en/topics/tolls/", "https://tax-fin-lex.si/Dokument/Podrobnosti/3e2e1614-9fef-4622-802a-185dfd132794", "https://www.wko.at/transport/lkw-maut-slowenien"],
    rules: [rule("per_km", "motorways", over(3.5), "required", { name: "DarsGo" }), rule("per_section", "listed_roads", over(3.5), "required", { name: "Predor Karavanke", roads: ["A2"] })] },
  // Wet LXVII van 2013: 3. § en 6. § (betalen vooraf, met kastje of routeticket)
  HU: { site: "https://hu-go.hu/", src: ["https://njt.hu/jogszabaly/2013-67-00-00", "https://www.hu-go.hu/?language=eng", "https://www.utdij.hu/e-utdij/hu-go/"],
    rules: [rule("per_km", "main_roads", over(3.5), "optional", { name: "HU-GO" })] },
  // Wet 226/2023 art. 12 (begin in de wet uitgesteld; volgens CNAIR en vakmedia begonnen op 1-10-2026). Kastje van een SETRo-aanbieder: gepland vanaf 15-1-2027
  RO: { site: "https://etoll.ro/", src: ["https://legislatie.just.ro/Public/DetaliiDocument/272230", "https://www.loadhub.ro/en/tollro-guide/", "https://colegu.eu/tollro-taxa-pe-kilometru-camioane/"],
    rules: [rule("per_km", "main_roads", over(3.5), "optional", { name: "TollRo", from: "2026-10-01" })] },
  // Zakon o naplati cestarine (NN 156/2025) art. 15, 16 en 67: tot en met 28-2-2027 tolpoorten, daarna zonder tolpoorten en met een verplicht ENC-kastje boven 3,5 t
  HR: { site: "https://crolibertas.hr/", src: ["https://narodne-novine.nn.hr/eli/sluzbeni/2025/156/2346", "https://crolibertas.hr/en/toll-collection-act-adopted/"],
    rules: [rule("per_section", "motorways", null, "optional", { name: "Cestarina", until: "2027-02-28" }), rule("per_section", "motorways", over(3.5), "required", { name: "Crolibertas", from: "2027-03-01" })] },
  // Закон за пътищата, uitleg van het Nationaal Tolbureau: per km boven 3,5 t sinds 1-3-2020, met OBU, GPS-tracker of routekaart (маршрутна карта)
  BG: { site: "https://bgtoll.bg/", src: ["https://bgtoll.bg/dokumenti/tol-taksa"],
    rules: [rule("per_km", "main_roads", over(3.5), "optional", { name: "BGTOLL", from: "2020-03-01" })] },
  // Tolpoorten per tolvak, ook voor auto's; het Griekse kastje (e-PASS e.a.) werkt op alle tolwegen en is niet verplicht (aodos.gr)
  GR: { site: "https://www.aodos.gr/", src: ["https://www.aodos.gr/", "https://tollguru.com/toll-info/greece"],
    rules: [rule("per_section", "motorways", null, "optional", { name: "Diodia" })] },
  // Zakon o naknadama za korišćenje javnih dobara art. 197 en 198: categorie IV (4 of meer assen, boven 3,5 t) betaalt alleen met een TAG. De ringweg van Belgrado is alleen voor deze groep tolweg (sinds 1-4-2026)
  RS: { site: "https://toll4all.com/", src: ["https://www.pravno-informacioni-sistem.rs/viewAct/8301fae0-6c3f-46d0-94c7-03d64234dca1", "https://www.putevi-srbije.rs/index.php/sr/vesti-korporativne/01-04-26-pocela-naplata-putarine-za-vozila-iv-kategorije-na-obilaznici-oko-beograda"],
    rules: [rule("per_section", "motorways", null, "optional", { name: "Putarina" }), rule("per_section", "motorways", over(3.5), "required", { name: "Putarina (TAG)", axles: 4, from: "2026-01-01" })] },
  // Tien tolwegen per traject (tii.ie); M50 zonder tolpoorten (eFlow, betalen voor 20 uur de volgende dag); N18 = Limericktunnel. De Dublintunnel is gratis boven 3,5 t en staat daarom niet in roads
  IE: { site: "https://www.eflow.ie/", src: ["https://www.tii.ie/en/roads-tolling/tolling-information/tolling-faqs/", "https://www.tii.ie/en/roads-tolling/tolling-information/toll-locations-and-charges/", "https://www.tii.ie/en/roads-tolling/tolling-information/toll-locations-and-charges/dublin-port-tunnel"],
    rules: [rule("per_section", "listed_roads", null, "optional", { name: "Toll", roads: ["M1", "M3", "M4", "M6", "M7", "M8", "M50", "N18", "N25"] })] },
};
module.exports = { LANDEN, CHECKED };
