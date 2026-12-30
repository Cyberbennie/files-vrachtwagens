#!/usr/bin/env bash
# Hongarije (Útinform via napportal.kozut.hu): de eigen link van het abonnement op de server zetten. Draaien als root:
#   bash deploy/hongarije.sh        vraagt om de link (je ziet niet wat je plakt)
#   bash deploy/hongarije.sh weg    haalt de link weg; de site toont dan alleen het rijverbod, de regels en de parkeerplaatsen
set -euo pipefail
F=${NAPPORTAL_HU_ENV:-/etc/files-vrachtwagens/napportal-hu.env}
if [ "${1:-}" = weg ]; then rm -f "$F"; echo "Klaar. De link is weg."; exit 0; fi
[ -z "${1:-}" ] || { echo "Gebruik: bash $0 [weg]"; exit 1; }
install -d -m 755 "$(dirname "$F")"
while :; do
  read -rsp "Plak de link van Útinform datex (v2.3) en druk op Enter: " URL </dev/tty; echo
  URL=$(printf %s "$URL" | tr -d '[:space:]')
  [ -n "$URL" ] || { echo "Geen link ingevuld. Er is niets veranderd."; exit 1; }
  [[ "$URL" =~ ^https://napphub\.kozut\.hu/[A-Za-z0-9_/-]*/2_3/[A-Za-z0-9-]+/getDatex2Data$ ]] && break
  if [[ "$URL" == */3_3/* ]]; then echo "Dit is een link voor v3.3. Neem de link van het abonnement met DATEX II v2.3."
  else echo "Dit is niet de link van Útinform. Hij begint met https://napphub.kozut.hu/ en eindigt op getDatex2Data. Probeer het nog eens, of druk op Enter om te stoppen."; fi
done
TMP=$(mktemp "$F.XXXXXX"); trap 'rm -f "$TMP"' EXIT
printf 'HU_URL=%s\n' "$URL" > "$TMP"
# alleen leesbaar voor root en de gebruiker files
chown root:files "$TMP"; chmod 640 "$TMP"; mv "$TMP" "$F"
echo "Klaar, de link is bewaard. Kijk over een paar minuten met: tail -n 5 /opt/files-vrachtwagens/logs/hu.log"
