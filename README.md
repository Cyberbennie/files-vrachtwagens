# Files voor vrachtwagens

Een simpele website met actuele files, ongevallen, pechgevallen en afsluitingen in Nederland en op de Duitse Autobahnen, met apart de afsluitingen die alleen voor vrachtwagens gelden.

## Hoe het werkt
- Elke 10 minuten draait een GitHub-taak (`.github/workflows/update.yml`).
- Die haalt vier bestanden op bij [NDW open data](https://opendata.ndw.nu/) (DATEX II v3):
  `reistijden_meetgegevens`, `reistijden_configuratie_meetlocaties`, `actueel_beeld` en `tijdelijke_verkeersmaatregelen_afsluitingen`.
- `scripts/nl/compute.js` rekent daaruit de files uit (trajecten waar je nu minstens 1,5x zo lang over doet als normaal) en verzamelt de meldingen.
- Het resultaat (`site/data-nl.json`) wordt samen met de pagina op GitHub Pages gezet.
- Duitsland: `scripts/de/build.js` haalt files en afsluitingen op bij de [Autobahn API](https://verkehr.autobahn.de/o/autobahn/) van Die Autobahn GmbH des Bundes (JSON, geen account nodig) en `scripts/de/convert.js` zet ze om naar `site/data-de.json`, hooguit elke ~4 minuten.
- België (alleen Vlaanderen): `scripts/be/build.js` haalt de [DATEX II v3-feed van het Verkeerscentrum Vlaanderen](https://www.verkeerscentrum.be/uitwisseling/datex2v3full) op (open, geen account) en `scripts/be/convert.js` zet die om naar `site/data-be.json`. De feed geeft coördinaten in Lambert 72 en geen wegnummers, plaatsen of vertraging: het wegnummer komt van het dichtstbijzijnde kilometerpaaltje uit de open data van AWV (`scripts/be/wegen-vl.js`, ~83.000 referentiepunten langs alle A-, R- en N-wegen, één keer per week opgehaald in `cache/`), de plaats uit `scripts/be/geo.json` (Belgische plaatsen; ook grove wegenkaart als reserve, gemaakt met `scripts/be/maak-geo.js`), de vertraging is een schatting uit de file-lengte (20 km/u in plaats van 100 km/u).
- Wallonië: er is geen open live bron (de feed van SPW vraagt een account). `scripts/wal/build.js` haalt hooguit elke 6 uur vaste open gegevens op bij [SPW](https://geoservices.wallonie.be/arcgis/rest/services/MOBILITE) en `scripts/wal/convert.js` maakt er `site/data-wal.json` van: de snelwegparkings met het aantal vrachtwagenplaatsen (op de kaart bij het tabblad Vrachtwagen) en, van half oktober tot half april, de wegvakken waar gelede vrachtwagens > 13 m bij zware sneeuw niet op mogen. De site meldt dat er voor Wallonië nog geen live data is.
- Frankrijk (alleen nationale wegen ZONDER tol): `scripts/fr/build.js` haalt de open DATEX II-meldingen van [Bison Futé](https://transport.data.gouv.fr/datasets/evenements-routiers-sur-le-reseau-routier-national-non-concede) op (Licence Ouverte 2.0, geen account): één keer per uur het volledige overzicht (`content.xml`), daartussen alleen de kleine updatebestanden (stand in `cache/fr-state.json`). `scripts/fr/convert.js` maakt er `site/data-fr.json` van, met wegnummer en plaats uit de feed en een geschatte vertraging uit de file-lengte. Ook het rijverbod voor vrachtwagens > 7,5 t (weekend, feestdagen en de extra zaterdagen; die laatste elk jaar bijwerken in `EXTRA` in `convert.js`) en, één keer per week, de vrachtwagenparkings van Bison Futé (`site/parkings-fr.json`). Tolsnelwegen (Vinci, APRR, Sanef, ...) zitten er niet in: daar is geen open data van, en de site zegt dat.
- Oostenrijk (alleen snelwegen A en S): `scripts/at/build.js` haalt de DATEX II-feeds van [ASFINAG](https://contentportal.asfinag.at/data) op (CC BY 4.0 ASFINAG, gratis, met een abonnementssleutel per dataset uit een ASFINAG-klantaccount): ongeplande meldingen elke ronde, geplande meldingen (werken, ~12 MB) hooguit elke 10 minuten, vrachtwagenparkings één keer per dag. `scripts/at/live.js` zet ze om. **De sleutels staan niet in GitHub** maar in `/etc/files-vrachtwagens/asfinag.env` op de server (`ASFINAG_UNPLANNED=`, `ASFINAG_PLANNED=`, `ASFINAG_PARKING=`, `ASFINAG_PARKING_DYN=` voor de live bezetting, elke ronde); ontbreekt dat bestand, dan toont de site alleen de rijverboden. `scripts/at/convert.js` maakt (zonder iets op te halen) het rijverbod voor vrachtwagens > 7,5 t in het weekend en op feestdagen (StVO § 42), de eerstvolgende doseerdag bij Kufstein-Nord (lijst `DOSE`, elk jaar bijwerken uit de [Dosierkalender van Land Tirol](https://www.tirol.gv.at/verkehr/verkehrs-und-seilbahnrecht/lkw-dosierung/)) en een punt bij de Luegbrücke (A13) met een verwijzing naar de [rijverbod-kalender van ASFINAG](https://www.asfinag.at/luegbruecke). `logs/at.log` waarschuwt als de doseerkalender bijna afloopt.
- Luxemburg (snelwegen A1, A3, A4, A6, A7, A13 en B40): `scripts/lu/build.js` haalt elke ronde de open DATEX II-feeds van CITA (Administration des ponts et chaussées, via [data.public.lu](https://data.public.lu/fr/organizations/administration-des-ponts-et-chaussees/), CC0, geen account) op: meldingen (`situationrecord36`), de snelheid per meetpunt (`trafficstatus_a1` ... `_b40`; CITA geeft zelf geen files, `scripts/lu/convert.js` maakt ze: onder 50 km/u = langzaam, vertraging geschat t.o.v. 90 km/u) en de live bezetting van de vrachtwagenparkings (`parking_dynamic.xml`, alleen Berchem; de lijst met 6 parkings komt 1x per dag uit `parking_static.xml`). Het rijverbod > 7,5 t op zon- en feestdagen (règlement grand-ducal 19-7-1997, apart richting Frankrijk en richting Duitsland) wordt uitgerekend, daarvoor wordt niets opgehaald.
- Zwitserland (A- en H-wegen): `scripts/ch/build.js` haalt de DATEX II-gegevens van ASTRA op ([Verkehrsdaten-Plattform VDP, opentransportdata.swiss](https://opentransportdata.swiss/), gratis, met een token per API): de meldingen (één keer per uur alles, daartussen alleen de wijzigingen) en de snelheid op de meetpunten langs de snelwegen (elke ronde). `scripts/ch/convert.js` maakt er files van (gemeld, en berekend: onder 50 km/u = langzaam, bij een grenspost onder 20 km/u, vertraging geschat t.o.v. 80 km/u), afsluitingen en tijdelijke beperkingen in hoogte, breedte en gewicht. ASTRA noemt alleen plaatscodes; `scripts/ch/tmc.js` leest daarvoor de open RDS-TMC-tabel (1x per maand opgehaald). **De tokens staan niet in GitHub** maar in `/etc/files-vrachtwagens/astra.env` op de server (`ASTRA_SITUATIONS=` en `ASTRA_COUNTERS=`); ontbreekt dat bestand, dan toont de site alleen het rijverbod en de vrachtwagenparkings (open bestand). Trek de tokens niet in: een nieuw token kan alleen via opendata@sbb.ch. De toegang geldt 6 maanden en is te verlengen. Voorwaarden: bron vermelden («Datenquelle: Verkehrsdaten-Plattform (VDP) ASTRA») en de ruwe gegevens niet doorgeven; die staan daarom alleen in `cache/`. Komt er een nieuwe jaargang van de codetabel of de parkinglijst, dan de link bovenin `scripts/ch/build.js` aanpassen.
- Italië (tolsnelwegen A, raccordi RA en staatswegen SS): `scripts/it/build.js` haalt elke ronde de open nieuwsfeed van [CCISS](https://www.cciss.it/) op (`/rss`, geen account), het verkeerscentrum van het Italiaanse ministerie en het nationale toegangspunt voor verkeersdata. De feed geeft alleen de nieuwste 100 berichten, zonder coördinaten en zonder file-lengte. `scripts/it/convert.js` houdt daarom de stand bij (`cache/it-meldingen.json`) en zoekt de plaats op aan de hand van de namen van afritten en plaatsen in `scripts/it/geo.json` (OpenStreetMap via Overture Maps, ODbL, gemaakt met `scripts/it/maak-geo.py`). Files staan zonder minuten op de site (`nd: true`). De vrachtwagenparkings komen 1x per maand uit de Excel-lijst van CCISS. Het rijverbod > 7,5 t staat in `BAN_DAYS` in `convert.js`: **elk jaar in december bijwerken** met het nieuwe besluit van het ministerie (2027: DM 282 van 11-12-2026); `logs/it.log` waarschuwt als de kalender bijna afloopt.
- Spanje: `scripts/es/build.js` haalt drie open bronnen op, zonder account: [DGT](https://nap.dgt.es/) (DATEX II v3.7, elke ronde, heel Spanje behalve Catalonië en Baskenland), de [Servei Català de Trànsit](https://datos.gob.es/es/catalogo/a09002970-incidencias-viarias-en-las-carreteras-de-cataluna) (`incidenciesGML.xml`, elke ~4 minuten) en [Open Data Euskadi](https://opendata.euskadi.eus/) (JSON-API, elke ~4 minuten, bergpassen elk uur). Valt er één uit, dan blijft zijn laatste stand hooguit een uur staan. DGT geeft bijna geen files; die komen vooral uit Catalonië (vertraging geschat uit de lengte). Pechgevallen zijn grotendeels V16-lampen, alleen op de hoofdwegen. Rijverboden > 7,5 t gelden in Spanje per weg, rijrichting en tijd: de maandkalender (Excel) van [DGT](https://www.dgt.es/conoce-el-estado-del-trafico/restricciones-a-la-circulacion/) wordt 2x per dag automatisch opgezocht. De regels van Catalonië, Baskenland en Navarra en de wegen die altijd verboden zijn staan vast in `scripts/es/convert.js` (`REGIO`, `catES`, `VAST`): **elk jaar in februari bijwerken** met de nieuwe besluiten in de BOE; `logs/es.log` waarschuwt. De regels voor N-121-A, NA-1210 en N-121-B in Navarra gelden zolang de tunnels van Belate dicht zijn.
- De pagina kijkt elke 2 minuten of er nieuwe gegevens zijn, en heeft een landkeuze (alle landen / Nederland / Duitsland / België (Vlaanderen) / België (Wallonië) / Frankrijk / Oostenrijk / Luxemburg / Zwitserland / Italië / Spanje).

## Per land
| Land | Code | Data | Logboek |
| --- | --- | --- | --- |
| Nederland | `scripts/nl/` | `site/data-nl.json` | `logs/nl.log` |
| Duitsland | `scripts/de/` | `site/data-de.json` | `logs/de.log` |
| België (Vlaanderen) | `scripts/be/` | `site/data-be.json` | `logs/be.log` |
| België (Wallonië) | `scripts/wal/` | `site/data-wal.json` | `logs/wal.log` |
| Frankrijk (zonder tolwegen) | `scripts/fr/` | `site/data-fr.json`, `site/parkings-fr.json` | `logs/fr.log` |
| Oostenrijk (snelwegen) | `scripts/at/` | `site/data-at.json` | `logs/at.log` |
| Luxemburg (snelwegen) | `scripts/lu/` | `site/data-lu.json` | `logs/lu.log` |
| Zwitserland (A- en H-wegen) | `scripts/ch/` | `site/data-ch.json` | `logs/ch.log` |
| Italië | `scripts/it/` | `site/data-it.json` | `logs/it.log` |
| Spanje | `scripts/es/` | `site/data-es.json` | `logs/es.log` |

`scripts/build.js` start alle landen tegelijk, maar los van elkaar: gaat er één mis, dan worden de andere gewoon bijgewerkt. Elk land schrijft per run één regel (OK of FOUT met de reden) in zijn eigen logboek; de laatste 500 regels blijven bewaard. Eén land los draaien: `node scripts/build.js de` (of `nl`, `be`, `wal`, `fr`, `at`).

Op de server: `tail -n 20 /opt/files-vrachtwagens/logs/de.log`.

## Instellen (eenmalig)
1. Repository op **public** zetten (gratis GitHub Pages werkt alleen bij publieke repositories).
2. Settings > Pages > Source: **GitHub Actions**.
3. Actions > "Files bijwerken" > Run workflow.

Let op: GitHub zet geplande taken stil als er 60 dagen niets aan de repository verandert. Dan krijg je een mail en zet je hem met één klik weer aan.

## Codes en maten voor de app en de routeplanner
`scripts/codes.js` voegt in elk databestand (`site/data-*.json`) aan elke file en melding een vaste `code` toe, en waar bekend de maat als getal in `max`. De oude velden blijven staan; de site gebruikt die. Bouw de app op `code` en `max`, niet op de Nederlandse teksten.
```
{ "t": "Afsluiting", "sub": "Hoogtebeperking", "com": "4,38 m", "code": "height_limit", "max": { "height": 4.38 }, ... }
```
- Dicht: `road_closed`, `carriageway_closed`, `tunnel_closed`, `lane_closed`, `ramp_closed` (op- of afrit, verbindingsweg of parallelbaan: de snelweg zelf is open), `closure_other`, `roadworks`.
- Maten: `height_limit`, `width_limit`, `length_limit` (meter), `weight_limit` (ton). `max` heeft `height`, `width`, `length` of `weight`. Geeft de bron geen maat, dan ontbreekt `max`. In Duitsland kan `max.width` ook bij een andere code staan.
- Alleen waarschuwen: `snow_chains`, `winter_ban_possible`, `extra_ban_possible`, `truck_metering`.
- Overig: `accident`, `breakdown`, `obstacle`, `wrong_way_driver`, `queue`, `other`. Files: `stationary`, `queue`, `slow`.
- `lorry: true` betekent nog steeds: geldt alleen voor vrachtwagens.

Testen: `node --test scripts/codes.test.js`

## Lokaal draaien
```
node scripts/build.js   # schrijft site/data-nl.json, site/data-de.json, site/data-be.json, site/data-wal.json, site/data-fr.json en site/data-at.json (Node 20+)
```

## Eigen server (aanbevolen)
GitHub start geplande taken niet betrouwbaar. Op een eigen Ubuntu-server (22.04/24.04) ververst de site elke 2 minuten:
```
curl -fsSL https://raw.githubusercontent.com/Cyberbennie/files-vrachtwagens/main/deploy/setup.sh | bash
```
Het script installeert Node, Caddy (automatisch https via sslip.io) en twee systemd-timers (data elke 2 min, code elk uur). Logboek: `journalctl -u files-update -n 30`.

## "Nieuw"-knopje (wat is er veranderd)
Rechtsboven op de site staat een knopje **Nieuw** met een belletje. Klik je erop, dan zie je een lijst met de laatste wijzigingen. De lijst staat in `site/updates.js`.
- Iets nieuws op de site? Zet een nieuw blok **bovenaan** `UPDATES` in `site/updates.js`, met een nieuwe `id` (datum + letter, bv. `2026-12-16a`) en de tekst per taal (talen zonder tekst tonen de Engelse).
- Bezoekers die de nieuwste wijziging nog niet gezien hebben, zien een rood bolletje bij het knopje. Na openen verdwijnt het (onthouden in de browser).
- Wie de site open heeft staan, krijgt binnen 10 minuten na de update een rode balk "De site is bijgewerkt" met een knop om te vernieuwen.
- Vergeet niet het `?v=` nummer in `site/index.html` op te hogen.
