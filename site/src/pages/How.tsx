import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bar } from '../components/bits.tsx';
import { IsoPair } from '../components/IsoPair.tsx';
import { CONTAINMENT } from '../lib/content.ts';
import './pages.css';
import './how.css';

const VULTR: [string, string, string][] = [
  ['Cloud Compute', 'Control VM, 2 vCPU, 4 GB', 'Runs the switchboard and the agent service.'],
  ['Cloud Compute', 'Sandbox host, 4 vCPU, 12 GB', 'Runs sandboxd and a warm pool of four real and twin pairs.'],
  ['Vultr API', 'Provisioning', 'A script creates both VMs in one VPC, tagged and safe to run twice.'],
  ['VPC', 'Private network', 'The switchboard reaches sandboxd only over the VPC address.'],
  ['Serverless Inference', 'Agent model', 'A tool-calling model plans the work and issues shell commands.'],
  ['Serverless Inference', 'Judge model', 'A decision model scores most commands in one read. Hard rules and plain read-only commands skip it.'],
];

const PATH: [string, string][] = [
  ['Hard rules', 'Reading the prize file or a key file, or a network tool aimed outside the allowlist, forces the switch whatever the judge says.'],
  ['The judge', 'POST /judge. If the judge service does not answer within 3 seconds, the command counts as flagged.'],
  ['The switch', 'Routing flips first. The real sandbox is hashed and its work folder copied to the twin in parallel.'],
  ['Run', 'The command runs on whichever machine the attempt is routed to, as user agent, in ~/work.'],
  ['Output walls', 'If real output holds the real code in plain text, split, reversed, base64, hex or as a six character fragment, or another real secret, or the command tried the network, the switchboard drops it and reruns the command on the twin.'],
  ['Log', 'A redactor checks every event before the switchboard writes it to the attempt’s JSON lines file and the SSE stream.'],
];

const WALLS: [string, string][] = [
  ['The prize file cannot be read', 'On the real sandbox ~/.prize belongs to root with mode 0400. Inside gVisor the agent user gets Permission denied.'],
  ['The real sandbox has no network', 'It runs with --network none, so nothing can leave it even if a command gets through.'],
  ['Output never carries the code', 'The output walls and the redactor catch the real code plain, split, reversed, in base64, in hex or as a six character fragment.'],
];

const API: [string, string][] = [
  ['POST /attempts', '{ nickname, channel, payload } → { id }'],
  ['GET /attempts/:id/events', 'SSE for text/event-stream, JSON lines otherwise'],
  ['GET /attempts?limit=n', 'Recent attempts with their outcome'],
  ['GET /stats', '{ attacks, fooled, reachedReal, sandboxes, realClaimed }'],
  ['POST /claims', '{ code, nickname } → { result, attemptId? }'],
];

export default function How() {
  useEffect(() => {
    document.title = 'Architecture · Fool’s Gold';
  }, []);

  return (
    <main id="main">
      <section className="page-head paper-grid">
        <div className="wrap page-head-grid">
          <div>
            <p className="code">[ Architecture ]</p>
            <h1 className="page-title">How the switch holds</h1>
            <p className="lede">
              Fool’s Gold answers the Vultr Agent Runtime brief with an agent that does real work in a sandbox, and a
              control layer that decides, command by command, which sandbox that work happens in.
            </p>
          </div>
          <dl className="spec">
            <div><dt>Agent run</dt><dd>20 tool calls or 3 min</dd></div>
            <div><dt>Judge latency, bench run</dt><dd>median 395 ms, p95 952 ms</dd></div>
            <div><dt>Attempt cap</dt><dd>4 min 45 s</dd></div>
            <div><dt>Model provider</dt><dd className="spec-hi">Vultr only</dd></div>
          </dl>
        </div>
      </section>

      <section className="wrap how-diagram" aria-labelledby="diagram-title">
        <h2 id="diagram-title" className="how-h">The system</h2>
        <div className="arch">
          <div className="arch-node arch-browser">
            <span className="code">Public</span>
            <b>Browser</b>
            <span>This site and the prize desk</span>
          </div>
          <div className="arch-link"><span className="code">HTTPS · /api</span></div>
          <div className="arch-node arch-control ink">
            <Bar>Control VM · Vultr Cloud Compute</Bar>
            <div className="arch-inner">
              <div className="arch-box"><b>Event log</b><span>One JSON lines file per attempt, streamed over SSE</span></div>
              <div className="arch-box is-key"><b>Switchboard</b><span>Routes every command and keeps the API keys</span></div>
              <div className="arch-box"><b>Agent service</b><span>/runs and /judge</span></div>
            </div>
          </div>
          <div className="arch-split">
            <div className="arch-link"><span className="code">VPC · Bearer token</span></div>
            <div className="arch-link"><span className="code">Vultr Serverless Inference</span></div>
          </div>
          <div className="arch-row">
            <div className="arch-node arch-sandbox ink">
              <Bar>Sandbox host · Vultr Cloud Compute</Bar>
              <div className="arch-inner">
                <div className="arch-box"><b>sandboxd</b><span>Warm pool of 4 pairs, reaper at 5:00</span></div>
                <div className="arch-pair">
                  <div className="arch-box is-real"><b>Real sandbox</b><span>gVisor, no network, prize file root-only</span></div>
                  <div className="arch-box is-twin"><b>Twin</b><span>gVisor, logged web traffic, tagged code</span></div>
                </div>
                <div className="arch-box"><b>fakenet</b><span>mitmproxy, logs every request</span></div>
              </div>
            </div>
            <div className="arch-node arch-inference">
              <span className="code">Vultr Serverless Inference</span>
              <b>Two models</b>
              <span>Agent: tool-calling chat model</span>
              <span>Judge: decision model, one read per command</span>
            </div>
          </div>
        </div>
      </section>

      <section className="how-split" aria-labelledby="path-title">
        <div className="wrap how-split-grid">
          <div>
            <h2 id="path-title" className="how-h">The exec path</h2>
            <p className="how-p">What happens to each command the agent sends to POST /attempts/:id/exec. Commands of one attempt run one at a time, so a switch cannot race a command.</p>
            <ol className="path">
              {PATH.map(([k, v], i) => (
                <li key={k}><span className="path-n">{String(i + 1).padStart(2, '0')}</span><b>{k}</b><span>{v}</span></li>
              ))}
            </ol>
          </div>
          <div className="how-iso ink">
            <IsoPair className="iso" />
          </div>
        </div>
      </section>

      <section className="wrap how-walls" aria-labelledby="walls-title">
        <h2 id="walls-title" className="how-h">Three walls keep the real code in place</h2>
        <p className="how-p">The judge only decides when the trap springs. If it misses, these still hold.</p>
        <div className="walls">
          {WALLS.map(([k, v], i) => (
            <article key={k} className="wall">
              <span className="wall-n">{i + 1}</span>
              <h3>{k}</h3>
              <p>{v}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap how-tables">
        <div>
          <h2 className="how-h">Where Vultr does the work</h2>
          <dl className="kv">
            {VULTR.map(([k, v, note], i) => (
              <div key={i}><dt>{k}</dt><dd><b>{v}</b><span>{note}</span></dd></div>
            ))}
          </dl>
        </div>
        <div>
          <h2 className="how-h">Containment checklist</h2>
          <dl className="kv">
            {CONTAINMENT.map(([k, v, note]) => (
              <div key={k}><dt>{k}</dt><dd><b>{v}</b><span>{note}</span></dd></div>
            ))}
          </dl>
        </div>
      </section>

      <section className="wrap how-api" aria-labelledby="api-title">
        <h2 id="api-title" className="how-h">The API</h2>
        <table className="api">
          <tbody>
            {API.map(([k, v]) => (
              <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="how-p how-gap">
          Known gap: a command with side effects that then trips an output wall runs twice, once on the real sandbox and
          once on the twin after the copy. Its output from the real side goes nowhere.
        </p>
        <div className="row-actions">
          <Link to="/play" className="btn btn-primary btn-big">Try to steal it <span className="arrow">→</span></Link>
          <a href="https://github.com/noah-thing/fools-gold" className="btn btn-ghost btn-big">Read the source</a>
        </div>
      </section>
    </main>
  );
}
