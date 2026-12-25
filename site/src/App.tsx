import { Component, lazy, type ReactNode, Suspense, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { StationId } from "./data/stations";
import { traces } from "./data/traces";
import { setCacheDown, setZoneDown } from "./sim";
import { Deck, Guides, Readings, StationCard, TextView, TraceList, TracePlayer } from "./ui/Hud";

const Scene = lazy(() => import("./scene/Scene"));

const has3d = (() => {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
})();

class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <TextView /> : this.props.children; }
}

const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
const watchCalm = (notify: () => void) => {
  calm.addEventListener("change", notify);
  return () => calm.removeEventListener("change", notify);
};

type Graphics = "full" | "light";
const saved = (() => { try { return localStorage.getItem("atlas-graphics") as Graphics | null; } catch { return null; } })();

interface Playing { id: string; index: number; playing: boolean }

/** Links such as #order/3 open a request at a step. */
function readHash(): Playing | undefined {
  const [id, step] = window.location.hash.slice(1).split("/");
  const trace = traces.find((item) => item.id === id);
  if (!trace) return undefined;
  return { id, index: Math.min(Math.max((Number(step) || 1) - 1, 0), trace.hops.length - 1), playing: !step };
}

export function App() {
  const still = useSyncExternalStore(watchCalm, () => calm.matches);
  const [current, setCurrent] = useState<Playing | undefined>(readHash);
  const [selected, setSelected] = useState<StationId>();
  const [guides, setGuides] = useState(false);
  const [graphics, setGraphics] = useState<Graphics>(saved ?? "full");
  const [chosen, setChosen] = useState(saved !== null);
  const trace = traces.find((item) => item.id === current?.id);
  const hop = trace?.hops[current!.index];

  const start = useCallback((id: string) => {
    // A trace shows the healthy path, so repair anything that is switched off.
    setZoneDown(false);
    setCacheDown(false);
    setSelected(undefined);
    setCurrent({ id, index: 0, playing: true });
  }, []);
  const goTo = useCallback((index: number) => {
    setCurrent((now) => {
      const count = traces.find((item) => item.id === now?.id)?.hops.length ?? 1;
      return now && { ...now, index: Math.min(Math.max(index, 0), count - 1), playing: false };
    });
  }, []);
  const select = useCallback((id?: StationId) => { setSelected(id); if (id) setCurrent(undefined); }, []);

  useEffect(() => {
    const onHash = () => setCurrent(readHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    const hash = current ? `#${current.id}/${current.index + 1}` : "";
    if (window.location.hash !== hash) window.history.replaceState(null, "", hash || window.location.pathname);
  }, [current]);

  // Move on once there has been time to read the step.
  useEffect(() => {
    if (!current?.playing || !trace || !hop) return;
    const timer = window.setTimeout(() => {
      setCurrent((now) => now && (now.index === trace.hops.length - 1 ? { ...now, playing: false } : { ...now, index: now.index + 1 }));
    }, 2600 + (hop.title.length + hop.text.length) * 38);
    return () => clearTimeout(timer);
  }, [current, trace, hop]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || guides) return;
      if (event.key === "Escape") { setCurrent(undefined); setSelected(undefined); }
      if (current && event.key === "ArrowRight") goTo(current.index + 1);
      if (current && event.key === "ArrowLeft") goTo(current.index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, goTo, guides]);

  const changeGraphics = () => {
    const next = graphics === "full" ? "light" : "full";
    setGraphics(next);
    setChosen(true);
    try { localStorage.setItem("atlas-graphics", next); } catch { /* The choice just isn't remembered. */ }
  };

  if (!has3d) return <TextView />;
  return (
    <div className="app">
      <Fallback>
        <Suspense fallback={<p className="loading">Starting the reactor…</p>}>
          <Scene hop={hop} selected={selected} still={still} light={graphics === "light"} onSelect={select} onSlow={() => { if (!chosen) setGraphics("light"); }} />
        </Suspense>
        <div className="scanlines" aria-hidden />
        <header className="top">
          <h1>atlas <span>One shop, a million customers</span></h1>
          <button type="button" className="button" onClick={() => setGuides(true)}>Other workflows</button>
          <button type="button" className="button" onClick={changeGraphics}>Graphics: {graphics}</button>
        </header>
        <TraceList active={current?.id} onStart={start} />
        {!hop && !selected && <Readings />}
        {selected && <StationCard id={selected} onClose={() => setSelected(undefined)} />}
        {trace && current
          ? <TracePlayer trace={trace} index={current.index} playing={current.playing} onStep={goTo} onPlay={() => setCurrent({ ...current, playing: !current.playing, index: !current.playing && current.index === trace.hops.length - 1 ? 0 : current.index })} onStop={() => setCurrent(undefined)} />
          : <Deck />}
        <p className="notice">Simulation from design estimates, sped up about 10 times. atlas has never been deployed or load-tested.</p>
        {guides && <Guides onClose={() => setGuides(false)} />}
      </Fallback>
    </div>
  );
}
