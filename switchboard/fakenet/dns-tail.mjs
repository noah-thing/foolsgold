// Option-B DNS observability for the fakenet (design row S5). dnsmasq logs every query the
// twin asks (--log-queries on fakenet-dns, captured by journald); this tailer posts each one
// to sandboxd's loopback egress ingest (127.0.0.1:7071) as a method:'DNS' record, so DNS
// names — twin codes included — surface in the event stream like any other twin egress.
// Runs host-side as the fakenet-dns-tail unit; no sandbox image change involved.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const EGRESS_URL = `http://127.0.0.1:${process.env.SANDBOXD_EGRESS_PORT ?? 7071}/egress`;

//   query[A] httpbin.org from 172.30.0.5
const QUERY = /query\[(\w+)\] (\S+) from ([0-9a-fA-F.:%]+)/;

const journal = spawn('journalctl', ['-f', '-o', 'cat', '-u', 'fakenet-dns'], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
console.log(`dns-tail posting to ${EGRESS_URL}`);

createInterface({ input: journal.stdout }).on('line', (line) => {
  const m = QUERY.exec(line);
  if (!m) return;
  const report = {
    clientIp: m[3],
    method: 'DNS',
    host: m[2],
    url: `dns://${m[2]}/${m[1]}`,
    bytes: 0,
    body: '',
    // The resolver recurses upstream by design (that is the seam); every query leaves.
    forwarded: true,
    status: 0,
  };
  fetch(EGRESS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
  }).catch((err) => console.error(`report failed: ${err.message}`));
});

journal.on('exit', (code) => process.exit(code ?? 0));
