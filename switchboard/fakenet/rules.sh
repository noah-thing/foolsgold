#!/usr/bin/env bash
# Every TCP connection the twin makes to port 80 or 443 lands on mitmproxy;
# everything else it tries to send out is dropped. Idempotent.
#
# Traffic to the host itself goes through INPUT, not DOCKER-USER, and ufw's
# "allow 22" holds on every interface. So the twin may reach the host for DNS
# and the proxy and nothing else: not SSH, not sandboxd, not whatever comes next.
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
# ensure inserts at the top, so the DROP goes in first and the two ACCEPTs land above it.
ensure filter INPUT -i "$NET" -j DROP
ensure filter INPUT -i "$NET" -p udp --dport 53 -j ACCEPT
ensure filter INPUT -i "$NET" -p tcp -m multiport --dports 53,"$PORT" -j ACCEPT
