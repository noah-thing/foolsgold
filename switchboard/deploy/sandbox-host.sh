#!/usr/bin/env bash
# Ships the committed switchboard/ folder to the sandbox host, builds the
# sandbox image and restarts fakenet and sandboxd. Run from a clone with the
# FG_SSH_KEY pointing at the private key the machines trust, and .env:
#
#   switchboard/deploy/sandbox-host.sh            # deploys HEAD
#   switchboard/deploy/sandbox-host.sh origin/main
set -euo pipefail

REF=${1:-HEAD}
ROOT=$(git rev-parse --show-toplevel)
HOSTS="$ROOT/switchboard/deploy/data/hosts.json"
KEY=${FG_SSH_KEY:?set FG_SSH_KEY to the SSH private key for the machines}

[ -f "$HOSTS" ] || { echo "no $HOSTS; run: node switchboard/deploy/provision.ts" >&2; exit 1; }
HOST=$(node -p "require('$HOSTS').sandbox.publicIp")
PRIVATE=$(node -p "require('$HOSTS').sandbox.privateIp")
SUBNET=$(node -p "require('$HOSTS').vpc.subnet")
TOKEN=$(grep -E '^SANDBOXD_TOKEN=' "$ROOT/.env" | cut -d= -f2-)
[ -n "$TOKEN" ] || { echo "SANDBOXD_TOKEN missing from .env" >&2; exit 1; }

ssh_() { ssh -i "$KEY" -o BatchMode=yes -o ConnectTimeout=10 "root@$HOST" "$@"; }

echo "deploying $(git rev-parse --short "$REF") to $HOST"
ssh_ "VPC_SUBNET=$SUBNET bash -s" < "$ROOT/switchboard/deploy/setup-sandbox-host.sh" >/dev/null
git -C "$ROOT" archive "$REF" switchboard | ssh_ 'rm -rf /opt/fools-gold/app.new && mkdir -p /opt/fools-gold/app.new && tar -x -C /opt/fools-gold/app.new && rm -rf /opt/fools-gold/app && mv /opt/fools-gold/app.new /opt/fools-gold/app'

# The token goes over stdin so it never shows up in a process list.
printf 'SANDBOXD_TOKEN=%s\nSANDBOXD_HOST=%s\nSANDBOXD_PORT=7070\nPOOL_SIZE=4\n' "$TOKEN" "$PRIVATE" |
  ssh_ 'umask 077 && mkdir -p /etc/fools-gold && cat > /etc/fools-gold/sandboxd.env'

ssh_ bash -s <<EOF
set -euo pipefail
VPC_SUBNET=$SUBNET bash /opt/fools-gold/app/switchboard/fakenet/setup.sh
docker build -q -t fg-sandbox:latest /opt/fools-gold/app/switchboard/images/base
install -m 0644 /opt/fools-gold/app/switchboard/sandboxd/sandboxd.service /etc/systemd/system/sandboxd.service
systemctl daemon-reload
systemctl enable sandboxd >/dev/null 2>&1
systemctl restart sandboxd
sleep 2
systemctl is-active sandboxd fakenet
EOF
