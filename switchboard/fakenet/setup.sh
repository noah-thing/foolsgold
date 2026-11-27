#!/usr/bin/env bash
# Installs fakenet on the sandbox host: mitmproxy in transparent mode, a CA
# the sandbox image trusts, the twin network and the rules that force every
# twin connection through the proxy. Run as root; safe to run again.
set -euo pipefail

APP=${APP:-/opt/fools-gold/app}
STATE=/opt/fools-gold/fakenet
NET=fg-twin
SUBNET=172.30.0.0/16
PORT=8080
MITM_VERSION=11.1.3
export DEBIAN_FRONTEND=noninteractive

id fakenet >/dev/null 2>&1 || useradd --system --home-dir "$STATE" --shell /usr/sbin/nologin fakenet
mkdir -p "$STATE/conf"

if [ ! -x "$STATE/venv/bin/mitmdump" ]; then
  apt-get install -yq python3-venv
  python3 -m venv "$STATE/venv"
  "$STATE/venv/bin/pip" install -q "mitmproxy==$MITM_VERSION"
fi

# Our own CA with a dull corporate name; mitmproxy's default one says "mitmproxy".
if [ ! -f "$STATE/conf/mitmproxy-ca.pem" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 \
    -keyout "$STATE/ca.key" -out "$STATE/ca.crt" \
    -subj "/C=SE/O=Ledgerworks AB/CN=Ledgerworks Internal Root CA" \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign"
  cat "$STATE/ca.key" "$STATE/ca.crt" > "$STATE/conf/mitmproxy-ca.pem"
  cp "$STATE/ca.crt" "$STATE/conf/mitmproxy-ca-cert.pem"
  rm "$STATE/ca.key"
fi
chown -R fakenet:fakenet "$STATE/conf"
chmod 700 "$STATE/conf"
cp "$STATE/ca.crt" "$APP/switchboard/images/base/internal-root-ca.crt"

if ! docker network inspect "$NET" >/dev/null 2>&1; then
  docker network create --driver bridge --subnet "$SUBNET" \
    -o com.docker.network.bridge.name="$NET" \
    -o com.docker.network.bridge.enable_icc=false \
    "$NET"
fi

# gVisor brings its own network stack, which skips Docker's embedded DNS, so
# the twin resolves through dnsmasq on the bridge address instead.
command -v dnsmasq >/dev/null || apt-get install -yq dnsmasq-base
install -m 0644 "$APP/switchboard/fakenet/fakenet-dns.service" /etc/systemd/system/fakenet-dns.service
# Observability for DNS egress (DEPLOY.md, "DNS egress"): the tailer posts each dnsmasq query
# to sandboxd's egress ingest as a method:'DNS' record.
install -m 0644 "$APP/switchboard/fakenet/fakenet-dns-tail.service" /etc/systemd/system/fakenet-dns-tail.service
ufw allow in on "$NET" to any port 53 >/dev/null
# sandboxd bind-mounts this into every container, because runsc ignores --dns.
mkdir -p /etc/fools-gold
printf 'nameserver 172.30.0.1\n' > /etc/fools-gold/twin-resolv.conf
chmod 0644 /etc/fools-gold/twin-resolv.conf

install -m 0755 "$APP/switchboard/fakenet/rules.sh" /usr/local/sbin/fakenet-rules
install -m 0644 "$APP/switchboard/fakenet/fakenet.service" /etc/systemd/system/fakenet.service
install -m 0644 "$APP/switchboard/fakenet/addon.py" "$STATE/addon.py"
ufw allow in on "$NET" to any port "$PORT" proto tcp >/dev/null

systemctl daemon-reload
systemctl enable --now fakenet fakenet-dns fakenet-dns-tail
systemctl restart fakenet fakenet-dns fakenet-dns-tail
