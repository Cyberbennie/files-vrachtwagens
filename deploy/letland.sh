#!/usr/bin/env bash
# Letland (transportdata.gov.lv): de sleutels op de server zetten. Draaien als root:
#   bash deploy/letland.sh        vraagt per dataset om de sleutel (je ziet niet wat je plakt); alleen Enter = overslaan, wat er stond blijft staan
#   bash deploy/letland.sh weg    haalt alle sleutels weg; de site toont dan alleen de regels en de parkeerplaatsen
set -euo pipefail
F=${TRANSPORTDATA_LV_ENV:-/etc/files-vrachtwagens/transportdata-lv.env}
if [ "${1:-}" = weg ]; then rm -f "$F"; echo "Klaar. De sleutels zijn weg."; exit 0; fi
[ -z "${1:-}" ] || { echo "Gebruik: bash $0 [weg]"; exit 1; }
SETS="7300|Road_closures 126|Accidents_and_incidents 20|Unmanaged_blockage_of_a_road 17977|Road_works 44751|Weight_and_dimensions_restrictions 7301|Lane_closures 7299|Animals,_people,_obstacles"
install -d -m 755 "$(dirname "$F")"
TMP=$(mktemp "$F.XXXXXX"); trap 'rm -f "$TMP"' EXIT
N=0
for S in $SETS; do
  ID=${S%%|*}; NAME=${S#*|}
  KEY=$(sed -n "s/^LV_KEY_$ID=//p" "$F" 2>/dev/null || true)
  while :; do
    read -rsp "Sleutel voor \"${NAME//_/ }\"$([ -n "$KEY" ] && echo " (staat er al)"): " NEW </dev/tty; echo
    NEW=$(printf %s "$NEW" | tr -d '[:space:]')
    [ -n "$NEW" ] || break
    if [[ "$NEW" =~ ^[A-Za-z0-9_.~+/=-]{12,}$ ]]; then KEY=$NEW; break; fi
    echo "Dit ziet er niet uit als een sleutel. Probeer het nog eens, of druk op Enter om over te slaan."
  done
  if [ -n "$KEY" ]; then printf 'LV_KEY_%s=%s\n' "$ID" "$KEY" >> "$TMP"; N=$((N + 1)); fi
done
[ "$N" -gt 0 ] || { echo "Geen sleutels ingevuld. Er is niets veranderd."; exit 1; }
# alleen leesbaar voor root en de gebruiker files
chown root:files "$TMP"; chmod 640 "$TMP"; mv "$TMP" "$F"
echo "Klaar, $N sleutels bewaard. Kijk over een paar minuten met: tail -n 5 /opt/files-vrachtwagens/logs/lv.log"
