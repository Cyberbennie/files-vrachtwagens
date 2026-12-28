#!/usr/bin/env bash
# Laat websites en apps op een ander adres site/tol.json lezen (CORS), alleen dat ene bestand.
# Gebruik op de server:  sudo bash /opt/files-vrachtwagens/deploy/tol.sh
set -euo pipefail
F=/etc/caddy/Caddyfile
REGEL='header /tol.json Access-Control-Allow-Origin "*"'
[ "$(id -u)" = 0 ] || { echo "Start dit met sudo."; exit 1; }
if grep -qF "$REGEL" "$F"; then echo "Staat al goed, niets veranderd."; exit 0; fi
grep -qE '^[[:space:]]*file_server[[:space:]]*$' "$F" || { echo "Kon de regel file_server niet vinden in $F. Niets veranderd."; exit 1; }
KOPIE="$F.voor-tol"
cp -p "$F" "$KOPIE"
sed -i -E "s|^([[:space:]]*)file_server[[:space:]]*\$|&\n\1$REGEL|" "$F"
if ! caddy validate --config "$F" --adapter caddyfile >/dev/null 2>&1 || ! systemctl reload caddy; then
  cp -p "$KOPIE" "$F"; systemctl reload caddy || true
  echo "Dat lukte niet. De oude instelling is teruggezet."; exit 1
fi
echo "KLAAR. Andere apps en websites kunnen https://trucktrafficinfo.com/tol.json nu lezen."
