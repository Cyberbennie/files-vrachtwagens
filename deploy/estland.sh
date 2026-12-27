#!/usr/bin/env bash
# Estland (Transpordiamet, tarktee.ee): de sleutel op de server zetten. Draaien als root:
#   bash deploy/estland.sh        vraagt om de sleutel (je ziet niet wat je plakt)
#   bash deploy/estland.sh weg    haalt de sleutel weg; de site toont dan alleen de regels en de parkeerplaatsen
set -euo pipefail
F=${TARKTEE_EE_ENV:-/etc/files-vrachtwagens/tarktee-ee.env}
if [ "${1:-}" = weg ]; then rm -f "$F"; echo "Klaar. De sleutel is weg."; exit 0; fi
[ -z "${1:-}" ] || { echo "Gebruik: bash $0 [weg]"; exit 1; }
install -d -m 755 "$(dirname "$F")"
while :; do
  read -rsp "Plak de sleutel van tarktee.ee en druk op Enter: " KEY </dev/tty; echo
  KEY=$(printf %s "$KEY" | tr -d '[:space:]')
  [ -n "$KEY" ] || { echo "Geen sleutel ingevuld. Er is niets veranderd."; exit 1; }
  [[ "$KEY" =~ ^[A-Za-z0-9_.~+/=-]{12,}$ ]] && break
  echo "Dit ziet er niet uit als een sleutel. Probeer het nog eens, of druk op Enter om te stoppen."
done
TMP=$(mktemp "$F.XXXXXX"); trap 'rm -f "$TMP"' EXIT
printf 'EE_KEY=%s\n' "$KEY" > "$TMP"
# alleen leesbaar voor root en de gebruiker files
chown root:files "$TMP"; chmod 640 "$TMP"; mv "$TMP" "$F"
echo "Klaar, de sleutel is bewaard. Kijk over een paar minuten met: tail -n 5 /opt/files-vrachtwagens/logs/ee.log"
