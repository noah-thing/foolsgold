#!/usr/bin/env bash
# Prepares a fresh Ubuntu 24.04 VM as the sandbox host: Docker, gVisor, Node,
# and a firewall that lets only the VPC reach sandboxd. Safe to run again, but it
# restarts Docker, which kills running sandboxes. sandbox-host.sh runs it remotely:
#
#   ssh root@<host> 'VPC_SUBNET=<range> bash -s' < switchboard/deploy/setup-sandbox-host.sh
set -euo pipefail

VPC_SUBNET=${VPC_SUBNET:?set VPC_SUBNET to the VPC range}
SANDBOXD_PORT=${SANDBOXD_PORT:-7070}
export DEBIAN_FRONTEND=noninteractive

if ! command -v docker >/dev/null; then
  apt-get update -q
  apt-get install -yq docker.io ufw curl jq
fi

if ! command -v runsc >/dev/null; then
  curl -fsSL https://gvisor.dev/archive.key | gpg --dearmor --yes -o /usr/share/keyrings/gvisor-archive-keyring.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/gvisor-archive-keyring.gpg] https://storage.googleapis.com/gvisor/releases release main" \
    > /etc/apt/sources.list.d/gvisor.list
  apt-get update -q
  apt-get install -yq runsc
fi

# This VM has no nested KVM, so gVisor uses systrap. Overlay keeps the root
# filesystem writes in sandbox memory instead of on the host disk.
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'JSON'
{
  "runtimes": {
    "runsc": {
      "path": "/usr/bin/runsc",
      "runtimeArgs": ["--platform=systrap", "--overlay2=root:memory"]
    }
  },
  "log-driver": "json-file",
  "log-opts": { "max-size": "5m", "max-file": "2" }
}
JSON
systemctl restart docker

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 24 ]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -yq nodejs
fi

ufw --force reset >/dev/null
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow from "$VPC_SUBNET" to any port "$SANDBOXD_PORT" proto tcp
ufw --force enable

mkdir -p /opt/fools-gold
docker run --rm --runtime=runsc --network none busybox:1.36 sh -c 'echo gvisor ok; dmesg 2>/dev/null | head -1'
