import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Color, type Curve, type InstancedMesh, Object3D, Vector3 } from "three";
import { conduits, pathBetween, type Stop } from "../data/stations";
import type { Hop } from "../data/traces";
import { live, sim } from "../sim";
import { palette, time } from "./materials";
import { shieldHit } from "./Models";

const helper = new Object3D();
const ahead = new Vector3();
const colours = {
  request: new Color(palette.neon), response: new Color(palette.mint), event: new Color(palette.lime), bad: new Color(palette.amber), work: new Color(palette.neon),
};

export function Conduits({ dim }: { dim: boolean }) {
  const lines = useMemo(() => conduits.flatMap(([a, b]) => [pathBetween(a, b)]).map((curve) => curve.getPoints(24)), []);
  return <>{lines.map((points, i) => <Line key={i} points={points} color={palette.green} lineWidth={1} transparent opacity={dim ? 0.08 : 0.2} depthWrite={false} />)}</>;
}

type LegKind = "request" | "response" | "event" | "bad";
interface Leg { from: Stop; to: Stop; kind: LegKind; stopAt?: number }
interface Pulse { legs: Leg[]; leg: number; t: number; curve: Curve<Vector3>; length: number; alive: boolean }

/** Goes out along the stops and comes back the same way. */
function roundTrip(stops: Stop[], failed = false): Leg[] {
  const out: Leg[] = stops.slice(1).map((to, i) => ({ from: stops[i], to, kind: "request" }));
  const back: Leg[] = [...out].reverse().map(({ from, to }) => ({ from: to, to: from, kind: failed ? "bad" : "response" }));
  return [...out, ...back];
}

const emailTrip: Leg[] = (["writer", "relay", "topic", "queue", "worker", "email", "customer"] as Stop[])
  .map((to, i, all) => ({ from: all[i - 1], to, kind: "event" as const })).slice(1);

/** Picks a route using the traffic shares from docs/capacity.md. */
function chooseRoute(): Leg[] {
  const roll = Math.random();
  if (roll < 0.006) return [{ from: "customer", to: "alb", kind: "bad", stopAt: 0.44 }];
  if (roll < 0.1) return roundTrip(Math.random() < 0.15 ? ["customer", "cdn", "s3"] : ["customer", "cdn"]);
  if (roll < 0.13) return emailTrip;
  const share = Math.random();
  if (share < 0.8) {
    if (Math.random() < live.failing) return roundTrip(["customer", "alb", "catalog"], true);
    return roundTrip(Math.random() < sim.hit ? ["customer", "alb", "catalog", "cache"] : ["customer", "alb", "catalog", "proxy", "reader"]);
  }
  const service: Stop = share < 0.92 ? "order" : "user";
  return sim.failover > 0 ? roundTrip(["customer", "alb", service], true) : roundTrip(["customer", "alb", service, "proxy", "writer"]);
}

/** Live traffic. The number of pulses grows with the request rate, but isn't one for one. */
export function Traffic({ max }: { max: number }) {
  const darts = useRef<InstancedMesh>(null);
  const rings = useRef<InstancedMesh>(null);
  const due = useRef(0);
  const pulses = useMemo<Pulse[]>(() => Array.from({ length: max }, () => ({ legs: [], leg: 0, t: 0, curve: pathBetween("customer", "alb"), length: 1, alive: false })), [max]);

  useFrame((_, delta) => {
    if (!darts.current || !rings.current) return;
    const dt = Math.min(delta, 0.1);
    const enter = (pulse: Pulse, leg: number) => {
      pulse.leg = leg;
      pulse.t = 0;
      pulse.curve = pathBetween(pulse.legs[leg].from, pulse.legs[leg].to);
      pulse.length = pulse.curve.getLength();
    };
    due.current += dt * (3 + 62 * (sim.rate / 2000) ** 0.8) * (max / 340);

    pulses.forEach((pulse, i) => {
      if (!pulse.alive && due.current >= 1) {
        due.current -= 1;
        pulse.legs = chooseRoute();
        pulse.alive = true;
        enter(pulse, 0);
      }
      let kind: LegKind | undefined;
      if (pulse.alive) {
        pulse.t += dt / (0.22 + pulse.length * 0.055);
        const { stopAt = 1, kind: legKind } = pulse.legs[pulse.leg];
        if (pulse.t >= stopAt) {
          if (stopAt < 1) {
            pulse.curve.getPoint(stopAt, helper.position);
            Object.assign(shieldHit, { at: time.value, y: helper.position.y, z: helper.position.z });
            pulse.alive = false;
          } else if (pulse.leg + 1 < pulse.legs.length) enter(pulse, pulse.leg + 1);
          else pulse.alive = false;
        }
        if (pulse.alive) kind = pulse.legs[pulse.leg]?.kind ?? legKind;
      }
      const returning = kind === "response" || (kind === "bad" && pulse.leg > 0);
      if (kind) {
        pulse.curve.getPoint(pulse.t, helper.position);
        pulse.curve.getPoint(Math.min(1, pulse.t + 0.02), ahead);
        if (pulse.t < 0.98) helper.lookAt(ahead);
      }
      helper.scale.setScalar(kind && !returning ? 1 : 0);
      helper.updateMatrix();
      darts.current!.setMatrixAt(i, helper.matrix);
      helper.scale.setScalar(kind && returning ? 1 : 0);
      helper.updateMatrix();
      rings.current!.setMatrixAt(i, helper.matrix);
      const colour = colours[kind ?? "request"];
      darts.current!.setColorAt(i, colour);
      rings.current!.setColorAt(i, colour);
    });
    due.current = Math.min(due.current, 2);
    helper.rotation.set(0, 0, 0);
    for (const mesh of [darts.current, rings.current]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh ref={darts} args={[undefined, undefined, max]} frustumCulled={false}>
        <boxGeometry args={[0.09, 0.09, 0.75]} />
        <meshBasicMaterial />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, max]} frustumCulled={false}>
        <torusGeometry args={[0.15, 0.045, 5, 14]} />
        <meshBasicMaterial />
      </instancedMesh>
    </>
  );
}

const TRAIL = 22;
/** The one request being traced, drawn large with a trail. */
export function TracePulse({ hop, still }: { hop: Hop; still: boolean }) {
  const curve = useMemo(() => pathBetween(hop.from, hop.to), [hop]);
  const points = useMemo(() => curve.getPoints(48), [curve]);
  const trail = useRef<InstancedMesh>(null);
  const head = useRef<Object3D>(null);
  const start = useRef(time.value);
  const colour = `#${colours[hop.kind].getHexString()}`;
  const duration = Math.max(1.1, curve.getLength() * 0.13);

  useFrame(() => {
    if (!trail.current || !head.current) return;
    // Travel, rest at the end for a moment, then repeat.
    const t = still ? 0.72 : Math.min(1, ((time.value - start.current) % (duration + 0.9)) / duration);
    const eased = hop.kind === "work" ? t : t * t * (3 - 2 * t);
    curve.getPoint(eased, head.current.position);
    curve.getPoint(Math.min(1, eased + 0.02), ahead);
    if (eased < 0.98) head.current.lookAt(ahead);
    for (let i = 0; i < TRAIL; i++) {
      curve.getPoint(Math.max(0, eased - i * 0.013), helper.position);
      helper.scale.setScalar(0.24 * (1 - i / TRAIL));
      helper.updateMatrix();
      trail.current.setMatrixAt(i, helper.matrix);
    }
    trail.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <Line points={points} color={colour} lineWidth={2.5} transparent opacity={0.6} dashed={hop.kind === "response"} dashSize={0.3} gapSize={0.18} />
      <instancedMesh ref={trail} args={[undefined, undefined, TRAIL]} frustumCulled={false}><sphereGeometry args={[1, 12, 10]} /><meshBasicMaterial color={colour} /></instancedMesh>
      <group ref={head}>
        {hop.kind === "response"
          ? <mesh><torusGeometry args={[0.42, 0.1, 8, 28]} /><meshBasicMaterial color={colour} /></mesh>
          : <mesh rotation={[Math.PI / 2, 0, 0]}><coneGeometry args={[0.34, 0.95, 6]} /><meshBasicMaterial color={colour} /></mesh>}
      </group>
    </group>
  );
}
