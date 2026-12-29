#!/usr/bin/env bash
# Laat websites en apps op een ander adres site/tol.json en site/snelheid.json lezen (CORS), alleen die twee bestanden.
# Gebruik op de server:  sudo bash /opt/files-vrachtwagens/deploy/tol.sh
set -euo pipefail
F=/etc/caddy/Caddyfile
[ "$(id -u)" = 0 ] || { echo "Start dit met sudo."; exit 1; }
NIEUW=()
for B in tol.json snelheid.json; do
  REGEL="header /$B Access-Control-Allow-Origin \"*\""
  grep -qF "$REGEL" "$F" || NIEUW+=("$REGEL")
done
[ ${#NIEUW[@]} -gt 0 ] || { echo "Staat al goed, niets veranderd."; exit 0; }
grep -qE '^[[:space:]]*file_server[[:space:]]*$' "$F" || { echo "Kon de regel file_server niet vinden in $F. Niets veranderd."; exit 1; }
KOPIE="$F.voor-tol"
cp -p "$F" "$KOPIE"
for REGEL in "${NIEUW[@]}"; do sed -i -E "s|^([[:space:]]*)file_server[[:space:]]*\$|&\n\1$REGEL|" "$F"; done
if ! caddy validate --config "$F" --adapter caddyfile >/dev/null 2>&1 || ! systemctl reload caddy; then
  cp -p "$KOPIE" "$F"; systemctl reload caddy || true
  echo "Dat lukte niet. De oude instelling is teruggezet."; exit 1
fi
echo "KLAAR. Andere apps en websites kunnen https://trucktrafficinfo.com/tol.json en /snelheid.json nu lezen."
