import { Html, OrbitControls, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type ComponentRef, useEffect, useMemo, useRef } from "react";
import { type Mesh, type MeshBasicMaterial, Vector3 } from "three";
import { resolve, type StationId, stationIds, stations } from "../data/stations";
import type { Hop } from "../data/traces";
import { step, useLive } from "../sim";
import { Glow } from "./Glow";
import { floorMaterial, palette, time } from "./materials";
import { Dust, models, Shield } from "./Models";
import { Conduits, TracePulse, Traffic } from "./Traffic";

interface Props {
  hop?: Hop;
  selected?: StationId;
  still: boolean;
  light: boolean;
  onSelect: (id?: StationId) => void;
  onSlow: () => void;
}

function Clock({ still }: { still: boolean }) {
  useFrame((_, delta) => {
    step(delta);
    if (!still) time.value += Math.min(delta, 0.1);
  }, -1);
  return null;
}

function Floor() {
  const material = useMemo(floorMaterial, []);
  const { trouble } = useLive();
  useFrame(() => { material.uniforms.uAlarm.value += ((trouble ? 1 : 0) - material.uniforms.uAlarm.value) * 0.05; });
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} material={material}><planeGeometry args={[110, 110]} /></mesh>;
}

function Marker({ radius }: { radius: number }) {
  const ring = useRef<Mesh>(null);
  useFrame(() => {
    const t = (time.value * 0.8) % 1;
    ring.current?.scale.setScalar(1 + t * 0.35);
    if (ring.current) (ring.current.material as MeshBasicMaterial).opacity = 1 - t;
  });
  const size = Math.max(radius, 1) + 0.35;
  return (
    <group position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh><ringGeometry args={[size, size + 0.06, 48]} /><meshBasicMaterial color={palette.neon} /></mesh>
      <mesh ref={ring}><ringGeometry args={[size, size + 0.05, 48]} /><meshBasicMaterial color={palette.neon} transparent /></mesh>
    </group>
  );
}

function Label({ id, active, dim, onSelect }: { id: StationId; active: boolean; dim: boolean; onSelect: (id: StationId) => void }) {
  const now = useLive();
  let detail = "";
  let warn = false;
  if (id === "catalog" || id === "order" || id === "user" || id === "worker") {
    const { ready, want } = now.pods[id];
    detail = ready < want ? `${ready} of ${want} pods` : `${ready} pods`;
    warn = ready < want && now.trouble;
  } else if (id === "dbA" || id === "dbB") {
    const index = id === "dbA" ? 0 : 1;
    warn = now.lostZone === index;
    detail = warn ? "down" : now.writer === index ? "writer" : now.failover ? "taking over" : "reader";
  } else if (id === "servers") detail = `${now.nodes.ready} running`;
  else if (id === "queue") detail = `${now.queue} waiting`;
  else if (id === "cache") { detail = now.cacheDown ? "off" : `${Math.round(now.hit * 100)}% hits`; warn = now.cacheDown; }
  return (
    <button type="button" className={`tag${active ? " active" : ""}${dim ? " dim" : ""}${warn ? " warn" : ""}`} onClick={(event) => { event.stopPropagation(); onSelect(id); }}>
      {stations[id].name}{detail && <span>{detail}</span>}
    </button>
  );
}

const HOME = { look: new Vector3(1.4, 0, 4), wide: new Vector3(0, 0.68, 0.73), tall: new Vector3(-0.6, 0.8, 0.02) };

/** Flies to the current step or station, and stops when the visitor takes over. */
function Camera({ hop, selected, still }: { hop?: Hop; selected?: StationId; still: boolean }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera, size } = useThree();
  const flying = useRef(true);
  const first = useRef(true);
  const goal = useMemo(() => ({ look: new Vector3(), eye: new Vector3() }), []);
  const aspect = size.width / size.height;

  useEffect(() => {
    const tall = aspect < 0.9;
    let distance: number;
    if (hop) {
      const [a, b] = [stations[resolve(hop.from)], stations[resolve(hop.to)]];
      goal.look.set((a.x + b.x) / 2, 1.2, (a.z + b.z) / 2);
      const span = Math.hypot((a.x - b.x) / Math.min(aspect, 1.5), a.z - b.z);
      distance = Math.max(18, span * 1.25 + 10);
      // Keep the action above the card at the bottom.
      goal.look.z += distance * (tall ? 0.16 : 0.055);
    } else if (selected) {
      goal.look.set(stations[selected].x, 1.5, stations[selected].z);
      distance = 19;
    } else {
      goal.look.copy(HOME.look);
      if (tall) goal.look.x -= 14;
      distance = tall ? Math.max(70, 44 / aspect) : Math.max(54, 84 / aspect);
    }
    const slope = tall && !hop && !selected ? HOME.tall : HOME.wide;
    goal.eye.copy(goal.look).addScaledVector(slope, distance);
    flying.current = true;
  }, [hop, selected, aspect, goal]);

  useFrame((_, delta) => {
    if (!flying.current || !controls.current) return;
    const ease = still || first.current ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * 2.6);
    first.current = false;
    controls.current.target.lerp(goal.look, ease);
    camera.position.lerp(goal.eye, ease);
    controls.current.update();
    if (camera.position.distanceTo(goal.eye) < 0.03) flying.current = false;
  });
  return <OrbitControls ref={controls} enableDamping minDistance={6} maxDistance={110} maxPolarAngle={1.42} onStart={() => { flying.current = false; }} />;
}

export default function Scene({ hop, selected, still, light, onSelect, onSlow }: Props) {
  const ends = hop && [resolve(hop.from), resolve(hop.to)];
  return (
    <Canvas
      flat
      dpr={light ? 1 : [1, 1.75]}
      gl={{ antialias: light }}
      camera={{ fov: 40, near: 0.5, far: 220, position: [0, 34, 36] }}
      onPointerMissed={() => onSelect(undefined)}
    >
      <color attach="background" args={[palette.background]} />
      <PerformanceMonitor onDecline={onSlow} />
      <Clock still={still} />
      <Floor />
      {!still && <Dust count={light ? 120 : 420} />}
      <Conduits dim={Boolean(hop)} />
      <Shield />
      {hop ? <TracePulse key={`${hop.title}${hop.from}`} hop={hop} still={still} /> : !still && <Traffic key={light ? 140 : 340} max={light ? 140 : 340} />}

      {/* The first Html element on the page renders empty, so give up a blank one. */}
      <Html aria-hidden />
      {stationIds.map((id) => {
        const { x, z, top, radius } = stations[id];
        const active = ends ? ends.includes(id) : selected === id;
        return (
          <group
            key={id}
            position={[x, 0, z]}
            onClick={(event) => { if (event.delta < 6) { event.stopPropagation(); onSelect(id); } }}
            onPointerOver={(event) => { event.stopPropagation(); document.body.style.cursor = "pointer"; }}
            onPointerOut={() => { document.body.style.cursor = ""; }}
          >
            {models[id]}
            {active && radius > 0 && <Marker radius={radius} />}
            <Html position={[0, top, 0]} zIndexRange={active ? [12, 11] : [10, 0]} style={{ pointerEvents: "none" }}>
              <Label id={id} active={active} dim={Boolean(ends) && !active} onSelect={onSelect} />
            </Html>
          </group>
        );
      })}

      <Camera hop={hop} selected={selected} still={still} />
      {!light && <Glow />}
    </Canvas>
  );
}
