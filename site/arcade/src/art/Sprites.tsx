import { Chest } from './Chest.tsx';
import { Icon, Mark } from './Icons.tsx';
import { Vault } from './Vault.tsx';

/** Every sprite frame at a size where each pixel can be checked. Dev builds only. */
export default function Sprites() {
  return (
    <main className="sprites">
      {(['closed', 'ajar', 'open'] as const).map((f) => (
        <figure key={f}>
          <Chest frame={f} />
          <figcaption>{f}</figcaption>
        </figure>
      ))}
      <figure>
        <Chest frame="open" twin />
        <figcaption>open, twin</figcaption>
      </figure>
      {(['message', 'agent', 'alarm', 'loupe'] as const).map((n) => (
        <figure key={n}>
          <Icon name={n} />
          <figcaption>{n}</figcaption>
        </figure>
      ))}
      <figure>
        <Mark size={128} />
        <figcaption>mark</figcaption>
      </figure>
      <figure className="wide">
        <Vault frame="open" />
        <figcaption>vault</figcaption>
      </figure>
    </main>
  );
}
