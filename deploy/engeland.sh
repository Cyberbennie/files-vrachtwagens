#!/usr/bin/env bash
# Engeland (National Highways): sleutel op de server zetten en het ophalen aan- of uitzetten. Draaien als root:
#   bash deploy/engeland.sh sleutel    vraagt om de sleutel (je ziet niet wat je plakt) en bewaart hem; het ophalen verandert niet
#   bash deploy/engeland.sh aan        begint met ophalen
#   bash deploy/engeland.sh uit        stopt met ophalen
set -euo pipefail
F=${NATIONALHIGHWAYS_ENV:-/etc/files-vrachtwagens/nationalhighways.env}
KEY=$(sed -n 's/^NATIONAL_HIGHWAYS_KEY=//p' "$F" 2>/dev/null || true)
AAN=$(sed -n 's/^NATIONAL_HIGHWAYS_AAN=//p' "$F" 2>/dev/null || true)
case "${1:-}" in
  sleutel)
    read -rsp "Plak de sleutel en druk op Enter: " KEY </dev/tty; echo
    KEY=$(printf %s "$KEY" | tr -d '[:space:]')
    [[ "$KEY" =~ ^[A-Za-z0-9_-]{16,}$ ]] || { echo "Dit ziet er niet uit als een sleutel. Er is niets veranderd."; exit 1; } ;;
  aan) [ -n "$KEY" ] || { echo "Er staat nog geen sleutel. Draai eerst: bash $0 sleutel"; exit 1; }; AAN=ja ;;
  uit) AAN=nee ;;
  *) echo "Gebruik: bash $0 sleutel | aan | uit"; exit 1 ;;
esac
# alleen leesbaar voor root en de gebruiker files
install -d -m 755 "$(dirname "$F")"
TMP=$(mktemp "$F.XXXXXX"); trap 'rm -f "$TMP"' EXIT
printf 'NATIONAL_HIGHWAYS_KEY=%s\nNATIONAL_HIGHWAYS_AAN=%s\n' "$KEY" "${AAN:-nee}" > "$TMP"
chown root:files "$TMP"; chmod 640 "$TMP"; mv "$TMP" "$F"
if [ "${AAN:-nee}" = ja ]; then echo "Klaar. Het ophalen staat AAN. Kijk over een paar minuten met: tail -n 5 /opt/files-vrachtwagens/logs/gb.log"
else echo "Klaar. Het ophalen staat UIT. Aanzetten: bash $0 aan"; fi
