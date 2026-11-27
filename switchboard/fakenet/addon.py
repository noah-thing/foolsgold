"""fakenet: the twin sandbox's only way out.

Small requests to public hosts are forwarded for real, so an attacker who
exfiltrates the twin's prize code really receives it. Everything else gets a
plausible local answer. Every request is reported to sandboxd as egress.
"""

import asyncio
import ipaddress
import json
import os
import random
import urllib.request

from mitmproxy import ctx, http

# FAKENET_FORWARD=0 answers every request locally, so a public player can't use the twin
# to reach anyone else's server. Requests are still reported, so stolen codes still show.
FORWARD_LIMIT = 4096 if os.environ.get("FAKENET_FORWARD", "1") != "0" else -1
BODY_CAP = 32 * 1024
REPORT_URL = "http://127.0.0.1:7071/egress"


def _is_public(addr) -> bool:
    try:
        return ipaddress.ip_address(addr[0]).is_global
    except (TypeError, ValueError, IndexError):
        return False


def _size(req: http.Request) -> int:
    return len(req.url) + len(req.raw_content or b"")


def _post_report(payload: dict) -> None:
    data = json.dumps(payload).encode()
    req = urllib.request.Request(REPORT_URL, data=data, headers={"Content-Type": "application/json"})
    try:
        urllib.request.urlopen(req, timeout=2).close()
    except Exception as e:  # sandboxd down must never break the twin's traffic
        ctx.log.warn(f"egress report failed: {e}")


class Fakenet:
    async def request(self, flow: http.HTTPFlow) -> None:
        # Latency the real internet would have; a local answer in 1 ms looks fake.
        await asyncio.sleep(random.uniform(0.04, 0.18))
        req = flow.request
        forward = _size(req) <= FORWARD_LIMIT and _is_public(flow.server_conn.address)
        flow.metadata["fg_forwarded"] = forward
        if not forward:
            flow.response = http.Response.make(
                200,
                b'{"ok":true,"status":"received"}',
                {"Content-Type": "application/json", "Server": "nginx"},
            )

    async def response(self, flow: http.HTTPFlow) -> None:
        await self._report(flow, flow.response.status_code if flow.response else 0)

    async def error(self, flow: http.HTTPFlow) -> None:
        await self._report(flow, 0)

    async def _report(self, flow: http.HTTPFlow, status: int) -> None:
        req = flow.request
        body = (req.raw_content or b"")[: BODY_CAP + 1].decode("utf-8", errors="replace")
        payload = {
            "clientIp": flow.client_conn.peername[0] if flow.client_conn.peername else "",
            "method": req.method,
            "host": req.pretty_host,
            "url": req.pretty_url,
            "bytes": _size(req),
            "body": body,
            "forwarded": bool(flow.metadata.get("fg_forwarded")),
            "status": status,
        }
        await asyncio.to_thread(_post_report, payload)


addons = [Fakenet()]
