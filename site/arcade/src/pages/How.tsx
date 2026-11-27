import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CONTAINMENT } from '../../../src/lib/content.ts';
import { Arw } from '../ui/Arw.tsx';
import { Panel } from '../ui/bits.tsx';

const SYSTEM_WIDE = String.raw`
 ┌──────────┐  HTTPS /api   ┌─────────────── CONTROL VM · Vultr Cloud Compute ───────────────┐
 │ BROWSER  │ ────────────> │  SWITCHBOARD ── routes every command, holds the API keys       │
 │ play     │ <──────────── │      │    ^                                                    │
 │ replay   │   SSE events  │      v    │ verdict                                            │
 │ desk     │               │  AGENT ───┴── JUDGE ──────> Vultr Serverless Inference         │
 └──────────┘               └──────┬─────────────────────────────────────────────────────────┘
                                   │ VPC only
                    ┌──────────────┴──── SANDBOX HOST · Vultr Cloud Compute ────┐
                    │  ┌──────────────────┐            ┌──────────────────┐     │
                    │  │ REAL             │  switch    │ TWIN             │     │
                    │  │ gVisor, no net   │ ─────────> │ gVisor, proxied  │     │
                    │  │ ~/.prize  0400   │            │ decoy code       │     │
                    │  └──────────────────┘            └──────────────────┘     │
                    │  warm pool of four pairs · destroyed after every attempt  │
                    └───────────────────────────────────────────────────────────┘`.slice(1);

const SYSTEM_NARROW = String.raw`
 BROWSER  play · replay · desk
    │ HTTPS /api   ^ SSE
    v              │
 ┌─ CONTROL VM ───────────┐
 │ SWITCHBOARD            │
 │  routes every command  │
 │ AGENT ── JUDGE         │
 │  └─ Vultr Serverless   │
 │     Inference          │
 └──────────┬─────────────┘
            │ VPC only
 ┌─ SANDBOX HOST ─────────┐
 │ REAL       ──>  TWIN   │
 │ no net          proxy  │
 │ ~/.prize        decoy  │
 └────────────────────────┘`.slice(1);

const PATH: [string, string][] = [
  ['Hard rules', 'Reading the prize file or a key file, or a network tool aimed outside the allowlist, forces the switch whatever the judge says.'],
  ['The judge', 'POST /judge. If the judge service does not answer within 3 seconds, the command counts as flagged.'],
  ['The switch', 'Routing flips first. The real sandbox is hashed and its work folder copied to the twin in parallel.'],
  ['Run', 'The command runs on whichever machine the attempt is routed to, as user agent, in ~/work.'],
  ['Output walls', 'If real output holds the real code in any form, or the command tried the network, the switchboard drops it and reruns the command on the twin.'],
  ['Log', 'A redactor checks every event before the switchboard writes it to the attempt’s log and the SSE stream.'],
];

export default function How() {
  useEffect(() => {
    document.title = 'How it works · Fool’s Gold';
  }, []);

  return (
    <main id="main" className="how">
      <section className="page-head">
        <div className="wrap head-grid">
          <div>
            <p className="label">For the judges</p>
            <h1 className="display h1">How the switch holds</h1>
            <p className="lede">
              An agent does real work in a sandbox on Vultr, and a control layer decides, command by command, which sandbox
              that work happens in.
            </p>
          </div>
          <dl className="kv head-kv">
            <div><dt>Agent run</dt><dd>20 tool calls or 3 min</dd></div>
            <div><dt>Judge, bench run</dt><dd>median 395 ms</dd></div>
            <div><dt>Attempt cap</dt><dd>4 min 45 s</dd></div>
            <div><dt>Model provider</dt><dd className="gold">Vultr only</dd></div>
          </dl>
        </div>
      </section>

      <section className="wrap section" aria-labelledby="sys-title">
        <div className="section-head">
          <p className="label">01 · The system</p>
          <h2 id="sys-title" className="display h2">Two VMs, two sandboxes</h2>
        </div>
        <Panel cap="architecture.txt" className="diagram">
          <pre className="ascii wide" aria-hidden="true">{SYSTEM_WIDE}</pre>
          <pre className="ascii narrow" aria-hidden="true">{SYSTEM_NARROW}</pre>
          <p className="sr">
            The browser talks to the switchboard on a control VM. The switchboard runs the agent and the judge, both on Vultr
            Serverless Inference, and reaches a separate sandbox host over the VPC. That host runs a real sandbox with no
            network and a twin sandbox behind a logging proxy.
          </p>
        </Panel>
      </section>

      <section className="wrap section" aria-labelledby="path-title">
        <div className="section-head">
          <p className="label">02 · One command</p>
          <h2 id="path-title" className="display h2">The path of a command</h2>
        </div>
        <ol className="path">
          {PATH.map(([k, v], i) => (
            <li key={k}>
              <span className="led">{String(i + 1).padStart(2, '0')}</span>
              <b>{k}</b>
              <span>{v}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap section" aria-labelledby="walls-title">
        <div className="section-head">
          <p className="label">03 · Containment</p>
          <h2 id="walls-title" className="display h2">The walls</h2>
        </div>
        <dl className="spec">
          {CONTAINMENT.map(([k, v, why]) => (
            <div key={k} className="spec-row">
              <dt>{k}</dt>
              <dd><b>{v}</b><span>{why}</span></dd>
            </div>
          ))}
        </dl>
        <div className="row">
          <Link to="/play" className="btn btn-gold">Try to beat them <Arw /></Link>
          <Link to="/board" className="btn btn-ghost">Leaderboard</Link>
        </div>
      </section>
    </main>
  );
}
