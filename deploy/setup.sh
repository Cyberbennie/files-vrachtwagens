#!/usr/bin/env bash
# Installeert de file-website op een verse Ubuntu-server (22.04 of 24.04).
# Gebruik (als root):  curl -fsSL https://raw.githubusercontent.com/Cyberbennie/files-vrachtwagens/main/deploy/setup.sh | DOMAIN=jouwdomein.nl bash
# DOMAIN is optioneel; zonder domein krijg je een adres als 1-2-3-4.sslip.io
set -euo pipefail
REPO=https://github.com/Cyberbennie/files-vrachtwagens
DIR=/opt/files-vrachtwagens

echo "== 1/5 Pakketten installeren"
export DEBIAN_FRONTEND=noninteractive
apt-get -o DPkg::Lock::Timeout=600 update -q
apt-get -o DPkg::Lock::Timeout=600 install -y -q git curl ca-certificates nodejs caddy

echo "== 2/5 Code ophalen"
id files >/dev/null 2>&1 || useradd --system --home "$DIR" --shell /usr/sbin/nologin files
if [ -d "$DIR/.git" ]; then git -C "$DIR" pull -q; else git clone -q "$REPO" "$DIR"; fi
chown -R files:files "$DIR"
git config --system --add safe.directory "$DIR"

echo "== 3/5 Automatische update instellen (elke 2 minuten)"
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
HEAP=$(( MEM_MB > 3000 ? 2048 : 1200 ))
cat > /etc/systemd/system/files-update.service <<UNIT
[Unit]
Description=NDW ophalen en files berekenen
After=network-online.target
[Service]
Type=oneshot
User=files
WorkingDirectory=$DIR
ExecStart=/usr/bin/node --max-old-space-size=$HEAP scripts/build.js
TimeoutStartSec=110
UNIT
cat > /etc/systemd/system/files-update.timer <<UNIT
[Unit]
Description=Files elke 2 minuten bijwerken
[Timer]
OnBootSec=30s
OnUnitActiveSec=2min
AccuracySec=10s
[Install]
WantedBy=timers.target
UNIT
cat > /etc/systemd/system/files-code.service <<UNIT
[Unit]
Description=Nieuwste code van GitHub ophalen
[Service]
Type=oneshot
User=files
WorkingDirectory=$DIR
ExecStart=/usr/bin/git pull -q --ff-only
UNIT
cat > /etc/systemd/system/files-code.timer <<UNIT
[Unit]
Description=Elk uur nieuwe code ophalen
[Timer]
OnBootSec=5min
OnUnitActiveSec=1h
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now files-update.timer files-code.timer

echo "== 4/5 Webserver met https instellen"
IP=$(curl -4 -fsS https://api.ipify.org || hostname -I | awk '{print $1}')
HOST="${IP//./-}.sslip.io"
SITES="$HOST"
if [ -n "${DOMAIN:-}" ]; then SITES="$DOMAIN, www.$DOMAIN, $HOST"; fi
cat > /etc/caddy/Caddyfile <<CADDY
$SITES {
	root * $DIR/site
	file_server
	encode gzip
	header Cache-Control "no-cache"
	header /tol.json Access-Control-Allow-Origin "*"
	header /snelheid.json Access-Control-Allow-Origin "*"
}
CADDY
systemctl restart caddy

echo "== 5/5 Eerste keer files berekenen (duurt ongeveer 30 seconden)"
systemctl start files-update.service || true
if [ -s "$DIR/site/data-nl.json" ]; then echo "Gegevens staan klaar."; else echo "Let op: eerste berekening mislukt. Kijk met: journalctl -u files-update -n 30"; fi

echo
echo "KLAAR. Je website: https://$HOST/"
if [ -n "${DOMAIN:-}" ]; then echo "Zodra de DNS van $DOMAIN naar $IP wijst, werkt ook: https://$DOMAIN/"; fi
echo "(Het https-certificaat wordt de eerste minuut nog aangemaakt.)"
