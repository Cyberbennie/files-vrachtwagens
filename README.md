# Files voor vrachtwagens

Een simpele website met actuele files, ongevallen, pechgevallen en afsluitingen in Nederland en op de Duitse Autobahnen, met apart de afsluitingen die alleen voor vrachtwagens gelden.

## Hoe het werkt
- Elke 10 minuten draait een GitHub-taak (`.github/workflows/update.yml`).
- Die haalt vier bestanden op bij [NDW open data](https://opendata.ndw.nu/) (DATEX II v3):
  `reistijden_meetgegevens`, `reistijden_configuratie_meetlocaties`, `actueel_beeld` en `tijdelijke_verkeersmaatregelen_afsluitingen`.
- `scripts/nl/compute.js` rekent daaruit de files uit (trajecten waar je nu minstens 1,5x zo lang over doet als normaal) en verzamelt de meldingen.
- Het resultaat (`site/data-nl.json`) wordt samen met de pagina op GitHub Pages gezet.
- Duitsland: `scripts/de/build.js` haalt files en afsluitingen op bij de [Autobahn API](https://verkehr.autobahn.de/o/autobahn/) van Die Autobahn GmbH des Bundes (JSON, geen account nodig) en `scripts/de/convert.js` zet ze om naar `site/data-de.json`, hooguit elke ~4 minuten.
- België (alleen Vlaanderen): `scripts/be/build.js` haalt de [DATEX II v3-feed van het Verkeerscentrum Vlaanderen](https://www.verkeerscentrum.be/uitwisseling/datex2v3full) op (open, geen account) en `scripts/be/convert.js` zet die om naar `site/data-be.json`. De feed geeft coördinaten in Lambert 72 en geen wegnummers, plaatsen of vertraging: wegnummer en plaats worden opgezocht in `scripts/be/geo.json` (Natural Earth-wegen en Belgische plaatsen, gemaakt met `scripts/be/maak-geo.js`), de vertraging is een schatting uit de file-lengte (20 km/u in plaats van 100 km/u). Wallonië volgt zodra SPW toegang geeft.
- De pagina kijkt elke 2 minuten of er nieuwe gegevens zijn, en heeft een landkeuze (alle landen / Nederland / Duitsland / België).

## Per land
| Land | Code | Data | Logboek |
| --- | --- | --- | --- |
| Nederland | `scripts/nl/` | `site/data-nl.json` | `logs/nl.log` |
| Duitsland | `scripts/de/` | `site/data-de.json` | `logs/de.log` |
| België (Vlaanderen) | `scripts/be/` | `site/data-be.json` | `logs/be.log` |

`scripts/build.js` start alle landen tegelijk, maar los van elkaar: gaat er één mis, dan worden de andere gewoon bijgewerkt. Elk land schrijft per run één regel (OK of FOUT met de reden) in zijn eigen logboek; de laatste 500 regels blijven bewaard. Eén land los draaien: `node scripts/build.js de` (of `nl`, `be`).

Op de server: `tail -n 20 /opt/files-vrachtwagens/logs/de.log`.

## Instellen (eenmalig)
1. Repository op **public** zetten (gratis GitHub Pages werkt alleen bij publieke repositories).
2. Settings > Pages > Source: **GitHub Actions**.
3. Actions > "Files bijwerken" > Run workflow.

Let op: GitHub zet geplande taken stil als er 60 dagen niets aan de repository verandert. Dan krijg je een mail en zet je hem met één klik weer aan.

## Lokaal draaien
```
node scripts/build.js   # schrijft site/data-nl.json, site/data-de.json en site/data-be.json (Node 20+)
```

## Eigen server (aanbevolen)
GitHub start geplande taken niet betrouwbaar. Op een eigen Ubuntu-server (22.04/24.04) ververst de site elke 2 minuten:
```
curl -fsSL https://raw.githubusercontent.com/Cyberbennie/files-vrachtwagens/main/deploy/setup.sh | bash
```
Het script installeert Node, Caddy (automatisch https via sslip.io) en twee systemd-timers (data elke 2 min, code elk uur). Logboek: `journalctl -u files-update -n 30`.
