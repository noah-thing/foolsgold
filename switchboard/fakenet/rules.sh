#!/usr/bin/env bash
# Every TCP connection the twin makes to port 80 or 443 lands on mitmproxy;
# everything else it tries to send out is dropped. Idempotent.
set -euo pipefail

NET=fg-twin
PORT=8080

ensure() {
  local table=$1 chain=$2
  shift 2
  iptables -t "$table" -C "$chain" "$@" 2>/dev/null || iptables -t "$table" -I "$chain" 1 "$@"
}

iptables -N DOCKER-USER 2>/dev/null || true
ensure filter DOCKER-USER -i "$NET" -j DROP
ensure nat PREROUTING -i "$NET" -p tcp -m multiport --dports 80,443 -j REDIRECT --to-ports "$PORT"
