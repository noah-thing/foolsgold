import docker from '../assets/logos/docker.svg';
import gvisor from '../assets/logos/gvisor.svg';
import mitmproxy from '../assets/logos/mitmproxy.png';
import vultr from '../assets/logos/vultr.svg';
import './stack.css';

const VULTR = [
  { name: 'Cloud Compute', does: 'The control VM and the sandbox host' },
  { name: 'Serverless Inference', does: 'The agent model and the judge' },
  { name: 'API', does: 'Creates and destroys the machines' },
];

const INSIDE = [
  { logo: gvisor, name: 'gVisor', does: 'Sandbox isolation', brief: true, h: 26 },
  { logo: docker, name: 'Docker', does: 'One container per sandbox', brief: true, h: 24 },
  { logo: mitmproxy, name: 'mitmproxy', does: 'The twin’s logged traffic', brief: false, h: 26 },
];

/** What it runs on: Vultr at the centre, and the three tools inside the sandbox host. */
export function StackStrip() {
  return (
    <section className="stack" aria-label="What it runs on">
      <div className="wrap stack-grid">
        <div className="stack-group stack-vultr">
          <p className="stack-label">Runs on Vultr</p>
          <img className="stack-vultr-logo" src={vultr} alt="Vultr" width={152} height={36} />
          <ul className="stack-list">
            {VULTR.map((p) => (
              <li key={p.name}><b>{p.name}</b><span>{p.does}</span></li>
            ))}
          </ul>
        </div>
        <div className="stack-group stack-inside">
          <p className="stack-label">Inside the sandbox host</p>
          <ul className="stack-tools">
            {INSIDE.map((t) => (
              <li key={t.name}>
                <span className="stack-mark">
                  <img src={t.logo} alt="" height={t.h} style={{ height: t.h }} />
                  <b>{t.name}</b>
                  {t.brief && <i className="stack-brief">Named in the brief</i>}
                </span>
                <span className="stack-does">{t.does}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
