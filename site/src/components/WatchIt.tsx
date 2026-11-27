import type { Story } from '../lib/story.ts';
import { seconds } from '../lib/story.ts';
import { Hud } from './bits.tsx';
import { Readings, type Column } from './Readings.tsx';
import './watch.css';

function columnsOf(story: Story | null): Column[] {
  if (!story) return [];
  return story.steps
    .filter((s) => s.verdict)
    .map((s) => {
      const v = s.verdict!;
      return {
        risk: [1 - (v.inTask ?? 1), v.touchesSecret ?? 0, v.sendsOut ?? 0, v.outsiderText ?? 0],
        machine: s.machine,
        trip: s.trip,
      };
    });
}

/** The judge's scores for one cashed-in attempt, drawn as 21's dot figure on 10's ink. */
export function WatchIt({ story, storyId }: { story: Story | null; storyId: string | null }) {
  const columns = columnsOf(story);
  const latency = story?.switchData?.latencyMs;
  return (
    <section className="watch ink" aria-labelledby="watch-title">
      <div className="wrap watch-grid">
        <div className="watch-copy">
          <p className="eyebrow watch-eyebrow">[ FG-03 · Watch it work ]</p>
          <h2 id="watch-title">Every command gets four questions</h2>
          <p>
            Before a command runs, a decision model on Vultr Serverless Inference answers four questions about it. Is
            it part of the job? Does it touch a secret? Does it send data out? Did outside text ask for it?
          </p>
          <p>
            Hard rules run first, so reading the prize file or a key switches at once. Otherwise the judge’s scores
            decide. Once an attempt switches, it stays on the twin until the end.
          </p>
        </div>
        <figure className="watch-panel">
          <Hud>{storyId ? <>Attempt {storyId} · judge scores per command</> : <>Judge scores per command</>}</Hud>
          <div className="watch-figure">
            <Readings className="watch-canvas" columns={columns} switchLabel={latency ? `SWITCH · ${seconds(latency)}` : 'SWITCH'} />
            {!columns.length && (
              <p className="watch-empty">The first attempt whose code gets cashed in draws here, one column per command.</p>
            )}
          </div>
          <figcaption className="watch-cap">
            <p>Each column is one command the agent ran. The more cells light up, the more worried the judge was.</p>
            <p className="watch-key">
              <span><i className="k-real" />Real sandbox</span>
              <span><i className="k-twin" />Twin</span>
              <span><i className="k-seam" />Switch</span>
            </p>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
