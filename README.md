# Files voor vrachtwagens

Een simpele website met actuele files, ongevallen, pechgevallen en afsluitingen in Nederland en op de Duitse Autobahnen, met apart de afsluitingen die alleen voor vrachtwagens gelden.

## Hoe het werkt
- Elke 10 minuten draait een GitHub-taak (`.github/workflows/update.yml`).
- Die haalt vier bestanden op bij [NDW open data](https://opendata.ndw.nu/) (DATEX II v3):
  `reistijden_meetgegevens`, `reistijden_configuratie_meetlocaties`, `actueel_beeld` en `tijdelijke_verkeersmaatregelen_afsluitingen`.
- `scripts/compute.js` rekent daaruit de files uit (trajecten waar je nu minstens 1,5x zo lang over doet als normaal) en verzamelt de meldingen.
- Het resultaat (`site/data.json`) wordt samen met de pagina op GitHub Pages gezet.
- Duitsland: `scripts/build-de.js` haalt files en afsluitingen op bij de [Autobahn API](https://verkehr.autobahn.de/o/autobahn/) van Die Autobahn GmbH des Bundes (JSON, geen account nodig) en `scripts/de.js` zet ze om naar `site/data-de.json`. `build.js` start dit los mee, hooguit elke ~4 minuten; een storing in Duitsland raakt Nederland niet.
- De pagina kijkt elke 2 minuten of er nieuwe gegevens zijn, en heeft een landkeuze (alle landen / Nederland / Duitsland).

## Instellen (eenmalig)
1. Repository op **public** zetten (gratis GitHub Pages werkt alleen bij publieke repositories).
2. Settings > Pages > Source: **GitHub Actions**.
3. Actions > "Files bijwerken" > Run workflow.

Let op: GitHub zet geplande taken stil als er 60 dagen niets aan de repository verandert. Dan krijg je een mail en zet je hem met één klik weer aan.

## Lokaal draaien
```
node scripts/build.js   # schrijft site/data.json (Node 20+)
```

## Eigen server (aanbevolen)
GitHub start geplande taken niet betrouwbaar. Op een eigen Ubuntu-server (22.04/24.04) ververst de site elke 2 minuten:
```
curl -fsSL https://raw.githubusercontent.com/Cyberbennie/files-vrachtwagens/main/deploy/setup.sh | bash
```
Het script installeert Node, Caddy (automatisch https via sslip.io) en twee systemd-timers (data elke 2 min, code elk uur). Logboek: `journalctl -u files-update -n 30`.
