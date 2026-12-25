import { useEffect, useRef } from "react";
import { guides } from "../data/guides";
import { type StationId, stations } from "../data/stations";
import type { Trace } from "../data/traces";
import { traces } from "../data/traces";
import { limits, RATES, type Service, services, setCacheDown, setTraffic, setZoneDown, useLive } from "../sim";
import { Close, Next, Pause, Play, Previous } from "./Icons";

const number = new Intl.NumberFormat("en");

export function TraceList({ active, onStart }: { active?: string; onStart: (id: string) => void }) {
  return (
    <nav className="traces" aria-label="Follow a request">
      <h2>Follow a request</h2>
      <div>
        {traces.map((trace) => <button key={trace.id} type="button" aria-pressed={active === trace.id} onClick={() => onStart(trace.id)}>{trace.name}</button>)}
      </div>
    </nav>
  );
}

const Meter = ({ name, value, share, warn }: { name: string; value: string; share: number; warn?: boolean }) => (
  <div className={`meter${warn ? " warn" : ""}`}>
    <dt>{name}</dt><dd>{value}</dd>
    <i><b style={{ width: `${Math.min(100, Math.max(1.5, share * 100))}%` }} /></i>
  </div>
);

const serviceNames: Record<Service, string> = { catalog: "Catalog pods", order: "Order pods", user: "User pods", worker: "Email workers" };

export function Readings() {
  const now = useLive();
  return (
    <section className="readings" aria-label="Live system">
      <h2>Live system</h2>
      <dl>
        {services.map((name) => {
          const { ready, want } = now.pods[name];
          return <Meter key={name} name={serviceNames[name]} value={ready < want ? `${ready} of ${want}` : `${ready}`} share={ready / limits[name].max} warn={ready < want && now.trouble} />;
        })}
        <Meter name="Servers" value={now.nodes.ready < now.nodes.want ? `${now.nodes.ready} of ${now.nodes.want}` : `${now.nodes.ready}`} share={now.nodes.ready / 9} warn={now.zoneDown && now.nodes.ready < now.nodes.want} />
        <Meter name="Cache hits" value={`${Math.round(now.hit * 100)}%`} share={now.hit} warn={now.hit < 0.5} />
        <Meter name="Database queries" value={`${number.format(Math.round(now.queries / 10) * 10)}/s`} share={now.queries / 3000} warn={now.queries > 1800} />
        <Meter name="Emails waiting" value={number.format(now.queue)} share={now.queue / 400} />
        <Meter name="Product requests failing" value={`${Math.round(now.failing * 100)}%`} share={now.failing} warn={now.failing > 0.01} />
      </dl>
    </section>
  );
}

export function Deck() {
  const now = useLive();
  const presets: [string, number][] = [["Normal", RATES.normal], ["Peak", RATES.peak], ["Sale", RATES.sale]];
  return (
    <section className="deck" aria-label="Controls">
      <p className={now.trouble ? "status warn" : "status"} aria-live="polite">{now.status}</p>
      <div className="deck-row">
        <div className="traffic">
          <label htmlFor="traffic">Traffic <output>{number.format(Math.round(now.rate))} requests a second</output></label>
          <input id="traffic" type="range" min={RATES.normal} max={RATES.sale} step={20} value={now.target} onChange={(event) => setTraffic(Number(event.target.value))} style={{ "--fill": `${((now.target - RATES.normal) / (RATES.sale - RATES.normal)) * 100}%` } as React.CSSProperties} />
        </div>
        <div className="group" role="group" aria-label="Traffic presets">
          {presets.map(([name, rate]) => <button key={name} type="button" aria-pressed={now.target === rate} onClick={() => setTraffic(rate)}>{name}</button>)}
        </div>
        <div className="group break" role="group" aria-label="Break something">
          <button type="button" aria-pressed={now.zoneDown} onClick={() => setZoneDown(!now.zoneDown)}>{now.zoneDown ? "Restore zone" : "Lose a zone"}</button>
          <button type="button" aria-pressed={now.cacheDown} onClick={() => setCacheDown(!now.cacheDown)}>{now.cacheDown ? "Restore cache" : "Turn off cache"}</button>
        </div>
      </div>
    </section>
  );
}

const kinds = { request: "Request", response: "Response", event: "Message", work: "Inside the pod" };
const place = (stop: string) => (stop === "writer" ? "Database writer" : stop === "reader" ? "Database reader" : stations[stop as StationId].name);

interface PlayerProps { trace: Trace; index: number; playing: boolean; onStep: (index: number) => void; onPlay: () => void; onStop: () => void }

export function TracePlayer({ trace, index, playing, onStep, onPlay, onStop }: PlayerProps) {
  const hop = trace.hops[index];
  const last = index === trace.hops.length - 1;
  const total = trace.hops.slice(0, index + 1).reduce((sum, item) => sum + (item.ms ?? 0), 0);
  return (
    <section className={`player ${hop.kind}`} aria-label={trace.name}>
      <header>
        <strong>{trace.name}</strong>
        <span>Step {index + 1} of {trace.hops.length}</span>
        <div>
          <button type="button" className="icon" aria-label="Previous step" disabled={index === 0} onClick={() => onStep(index - 1)}><Previous /></button>
          <button type="button" className="icon" aria-label={playing ? "Pause" : "Play"} onClick={onPlay}>{playing ? <Pause /> : <Play />}</button>
          <button type="button" className="icon" aria-label="Next step" disabled={last} onClick={() => onStep(index + 1)}><Next /></button>
          <button type="button" className="icon" aria-label="Back to live traffic" onClick={onStop}><Close /></button>
        </div>
      </header>
      <div className="hop" aria-live="polite">
        <p className="route"><b>{kinds[hop.kind]}</b> {hop.from === hop.to ? place(hop.from) : `${place(hop.from)} to ${place(hop.to)}`}</p>
        <h2>{hop.title}</h2>
        <p>{hop.text}</p>
        <code>{hop.wire}</code>
      </div>
      <footer>
        <ol>
          {trace.hops.map((item, i) => (
            <li key={i}><button type="button" className={`${item.kind}${i <= index ? " done" : ""}`} aria-label={`Step ${i + 1}: ${item.title}`} aria-current={i === index ? "step" : undefined} onClick={() => onStep(i)} /></li>
          ))}
        </ol>
        <p>{total > 0 && <><b>{total} ms</b> so far (example timing). </>}{trace.goal}</p>
      </footer>
    </section>
  );
}

export function StationCard({ id, onClose }: { id: StationId; onClose: () => void }) {
  const station = stations[id];
  return (
    <aside className="card" aria-label={station.name}>
      <button type="button" className="icon close" aria-label="Close" onClick={onClose}><Close /></button>
      <h2>{station.name}</h2>
      <p>{station.text}</p>
      <h3>If it fails</h3>
      <p>{station.failure}</p>
      <h3>In the repository</h3>
      <p><code>{station.source}</code></p>
    </aside>
  );
}

export function Guides({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="guides" onClose={onClose} aria-labelledby="guides-title">
      <header>
        <h2 id="guides-title">Other workflows</h2>
        <button type="button" className="icon" aria-label="Close" onClick={() => dialog.current?.close()}><Close /></button>
      </header>
      {guides.map((guide) => (
        <details key={guide.id} name="guide">
          <summary>{guide.name} <span>{guide.summary}</span></summary>
          <ol>{guide.steps.map(([title, text]) => <li key={title}><b>{title}</b> {text}</li>)}</ol>
        </details>
      ))}
    </dialog>
  );
}

/** For browsers that can't show 3D graphics. */
export function TextView() {
  return (
    <div className="text-view">
      <h2>The 3D view can't run in this browser</h2>
      <p>You can still read how each request travels. To see it in 3D, turn on hardware acceleration or try another browser.</p>
      {traces.map((trace) => (
        <section key={trace.id}>
          <h3>{trace.name}</h3>
          <ol>{trace.hops.map((hop, i) => <li key={i}><b>{place(hop.from)} to {place(hop.to)}:</b> {hop.text} <code>{hop.wire}</code></li>)}</ol>
        </section>
      ))}
    </div>
  );
}
