import { useFrame } from "@react-three/fiber";
import { type ReactNode, useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, EdgesGeometry, type Group, type InstancedMesh, type LineBasicMaterial, type Mesh,
  type MeshBasicMaterial, Object3D, type ShaderMaterial, Vector3,
} from "three";
import type { StationId } from "../data/stations";
import { limits, live, NODE_SLOTS, type Service, sim, type Slot } from "../sim";
import { holo, palette, time } from "./materials";

const helper = new Object3D();
const tint = new Color();
const solid = holo(palette.green);
const bright = holo(palette.neon, { base: 0.28 });
const glass = holo(palette.green, { base: 0.03, rim: 0.7, alpha: 0.7, glass: true });
const hex = new CylinderGeometry(1, 1, 1, 6);
const hexEdges = new EdgesGeometry(hex);

/** Turns its contents at a steady speed around each axis. */
function Spin({ speed, children, ...rest }: { speed: [number, number, number]; children: ReactNode; position?: [number, number, number]; rotation?: [number, number, number] }) {
  const group = useRef<Group>(null);
  const start = useRef<Vector3 | null>(null);
  useFrame(() => {
    if (!group.current) return;
    start.current ??= new Vector3().setFromEuler(group.current.rotation);
    const { x, y, z } = start.current;
    group.current.rotation.set(x + time.value * speed[0], y + time.value * speed[1], z + time.value * speed[2]);
  });
  return <group ref={group} {...rest}>{children}</group>;
}

const Ring = ({ radius, tube = 0.04, colour = palette.green, opacity = 1 }: { radius: number; tube?: number; colour?: string; opacity?: number }) => (
  <mesh>
    <torusGeometry args={[radius, tube, 6, 64]} />
    <meshBasicMaterial color={colour} transparent={opacity < 1} opacity={opacity} />
  </mesh>
);

const HexPlate = ({ radius, height, y, material = solid }: { radius: number; height: number; y: number; material?: ShaderMaterial }) => (
  <group position={[0, y, 0]} scale={[radius, height, radius]}>
    <mesh geometry={hex} material={material} />
    <lineSegments geometry={hexEdges}><lineBasicMaterial color={palette.green} transparent opacity={0.7} /></lineSegments>
  </group>
);

/** Rings that grow and fade, for things that broadcast. */
function Waves({ count = 3, size = 2.4, speed = 0.45 }: { count?: number; size?: number; speed?: number }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    group.current?.children.forEach((child, i) => {
      const t = (time.value * speed + i / count) % 1;
      child.scale.setScalar(0.2 + t * size);
      ((child as Mesh).material as MeshBasicMaterial).opacity = (1 - t) * 0.7;
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: count }, (_, i) => (
        <mesh key={i}><torusGeometry args={[0.6, 0.02, 4, 48]} /><meshBasicMaterial color={palette.neon} transparent depthWrite={false} /></mesh>
      ))}
    </group>
  );
}

function Globe() {
  const points = useMemo(() => {
    const count = 1500;
    const data = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count;
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      const r = Math.sqrt(1 - y * y);
      // Overlapping waves group the dots into something like continents.
      const land = Math.sin(r * Math.cos(angle) * 4.1 + y * 2.3) + Math.sin(r * Math.sin(angle) * 3.7 - y * 3.1) > 0.15;
      const size = land ? 2.62 : 2.4;
      data.set([r * Math.cos(angle) * size, y * size, r * Math.sin(angle) * size], i * 3);
    }
    return new BufferGeometry().setAttribute("position", new BufferAttribute(data, 3));
  }, []);
  return (
    <group position={[0, 3.2, 0]}>
      <mesh material={solid}><sphereGeometry args={[2.32, 40, 28]} /></mesh>
      <Spin speed={[0, 0.16, 0]}>
        <points geometry={points}><pointsMaterial color={palette.neon} size={0.075} transparent opacity={0.95} /></points>
      </Spin>
      <Spin speed={[0, 0.5, 0]} rotation={[0.5, 0, 0.3]}><group rotation={[Math.PI / 2, 0, 0]}><Ring radius={3.1} tube={0.018} /></group><mesh position={[3.1, 0, 0]}><octahedronGeometry args={[0.16]} /><meshBasicMaterial color={palette.mint} /></mesh></Spin>
      <Spin speed={[0, -0.35, 0]} rotation={[-0.6, 0, -0.4]}><group rotation={[Math.PI / 2, 0, 0]}><Ring radius={3.4} tube={0.012} opacity={0.6} /></group><mesh position={[-3.4, 0, 0]}><octahedronGeometry args={[0.13]} /><meshBasicMaterial color={palette.mint} /></mesh></Spin>
    </group>
  );
}

/** The time a harmful request last hit the shield, and where. */
export const shieldHit = { at: -10, y: 0, z: 0 };

/** Firewall: a curved wall of hexagons between the customers and everything public. */
export function Shield() {
  const mesh = useRef<InstancedMesh>(null);
  const material = useMemo(() => holo("#ffffff", { base: 0.06, rim: 0.35, alpha: 0.9, glass: true }), []);
  const plates = useMemo(() => {
    const list: Vector3[] = [];
    for (let row = 0; row < 7; row++) {
      for (let column = 0; column < 11; column++) {
        const angle = -0.72 + (column + (row % 2) / 2) * 0.108;
        list.push(new Vector3(Math.cos(angle) * 8, 0.75 + row * 0.73, Math.sin(angle) * 8));
      }
    }
    return list;
  }, []);
  useLayoutEffect(() => {
    plates.forEach((plate, i) => {
      helper.position.copy(plate);
      helper.scale.set(0.46, 0.05, 0.46);
      helper.rotation.set(0, -Math.atan2(plate.z, plate.x), Math.PI / 2, "YXZ");
      helper.updateMatrix();
      mesh.current!.setMatrixAt(i, helper.matrix);
      mesh.current!.setColorAt(i, tint.set(palette.green));
    });
    helper.rotation.set(0, 0, 0, "XYZ");
  }, [plates]);
  useFrame(() => {
    const age = time.value - shieldHit.at;
    plates.forEach((plate, i) => {
      const shimmer = 0.35 + 0.65 * Math.max(0, Math.sin(time.value * 0.9 + plate.z * 0.5 + plate.y * 0.8));
      tint.set(palette.green).multiplyScalar(shimmer);
      const near = Math.hypot(plate.y - shieldHit.y, plate.z - shieldHit.z);
      if (age < 0.9 && near < 1.7) tint.set(palette.amber).multiplyScalar(4 * (1 - age / 0.9) * (1 - near / 1.7) + 0.3);
      mesh.current!.setColorAt(i, tint);
    });
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[hex, material, plates.length]} position={[-22, 0, 0]} frustumCulled={false} />;
}

function Gyroscope() {
  return (
    <group position={[0, 2.3, 0]}>
      <mesh material={bright}><icosahedronGeometry args={[0.55, 1]} /></mesh>
      <Spin speed={[0.9, 0.3, 0]}><Ring radius={1.05} tube={0.06} colour={palette.neon} /></Spin>
      <Spin speed={[-0.5, 0, 0.8]}><Ring radius={1.4} tube={0.05} /></Spin>
      <Spin speed={[0.3, -0.7, 0.2]}><Ring radius={1.75} tube={0.04} opacity={0.8} /></Spin>
      <HexPlate radius={0.8} height={0.3} y={-2.1} />
    </group>
  );
}

function Edge() {
  return (
    <group>
      <HexPlate radius={1.5} height={0.3} y={0.2} />
      <Spin speed={[0, 0.4, 0]} position={[0, 2, 0]}>
        <mesh material={bright} scale={[0.6, 0.6, 0.6]} geometry={hex} />
        {Array.from({ length: 6 }, (_, i) => (
          <group key={i} rotation={[0, (i * Math.PI) / 3, 0]}><group position={[1.35, 0, 0]}><mesh geometry={hex} material={solid} scale={[0.42, 0.8, 0.42]} /></group></group>
        ))}
      </Spin>
      <Spin speed={[0, -0.25, 0]} position={[0, 2, 0]} rotation={[Math.PI / 2, 0, 0]}><Ring radius={2} tube={0.02} /></Spin>
    </group>
  );
}

function Vault() {
  return (
    <group>
      <mesh position={[0, 1, 0]} material={glass}><cylinderGeometry args={[1.25, 0.9, 1.6, 6, 1, true]} /></mesh>
      {[0.35, 0.8, 1.25].map((y, i) => <HexPlate key={y} radius={0.72 + i * 0.12} height={0.24} y={y} material={i === 2 ? bright : solid} />)}
      <group position={[0, 1.8, 0]} rotation={[Math.PI / 2, 0, 0]}><Ring radius={1.25} tube={0.05} /></group>
    </group>
  );
}

function Identity() {
  return (
    <group position={[0, 1.9, 0]}>
      <Spin speed={[0, 0.8, 0]}><mesh material={bright} scale={[0.55, 0.85, 0.55]}><octahedronGeometry args={[1]} /></mesh></Spin>
      <Spin speed={[0, -0.4, 0]}>
        {[0, 1, 2].map((i) => <mesh key={i} rotation={[Math.PI / 2, 0, (i * Math.PI * 2) / 3]}><torusGeometry args={[1.25, 0.09, 6, 24, 1.6]} /><meshBasicMaterial color={palette.green} /></mesh>)}
      </Spin>
      <HexPlate radius={0.9} height={0.25} y={-1.7} />
    </group>
  );
}

function Name() {
  return (
    <group>
      <HexPlate radius={0.6} height={0.25} y={0.15} />
      <Spin speed={[0, 1, 0]} position={[0, 1.6, 0]}><mesh material={bright}><tetrahedronGeometry args={[0.6]} /></mesh></Spin>
      <group position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]}><Waves size={1.6} count={2} /></group>
    </group>
  );
}

const cell = new CylinderGeometry(0.44, 0.44, 0.46, 6);
const cellMaterial = holo("#ffffff", { base: 0.3, rim: 0.9 });

/** Position of one pod in its tower: seven to a layer, one in the middle and six around it. */
function cellPosition(i: number, target: Vector3) {
  const spot = i % 7;
  const angle = (spot * Math.PI) / 3 + Math.PI / 6;
  return target.set(spot === 6 ? 0 : Math.cos(angle) * 0.86, 0.5 + Math.floor(i / 7) * 0.56, spot === 6 ? 0 : Math.sin(angle) * 0.86);
}

function drawSlot(mesh: InstancedMesh, i: number, slot: Slot, flicker: boolean) {
  // Starting pods show as small blinking cells before they fill out.
  const starting = slot.on && slot.wait > 0;
  const size = starting ? 0.32 + 0.08 * Math.sin(time.value * 9 + i) : slot.size;
  helper.scale.setScalar(size < 0.02 ? 0 : size);
  helper.updateMatrix();
  mesh.setMatrixAt(i, helper.matrix);
  if (!slot.on && slot.size > 0.02 && flicker) tint.set(palette.amber).multiplyScalar(1.6);
  else if (starting) tint.set(palette.lime);
  else tint.set(i % 7 === 6 ? palette.neon : palette.green).multiplyScalar(0.85 + 0.25 * Math.sin(time.value * 2.2 + i * 1.7));
  mesh.setColorAt(i, tint);
}

/** One glowing cell for each pod. */
function Tower({ service }: { service: Service }) {
  const mesh = useRef<InstancedMesh>(null);
  const { max } = limits[service];
  useFrame(() => {
    if (!mesh.current) return;
    sim.pools[service].slots.forEach((slot, i) => {
      cellPosition(i, helper.position);
      drawSlot(mesh.current!, i, slot, sim.lostZone >= 0);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  });
  return (
    <group>
      <HexPlate radius={1.65} height={0.16} y={0.1} />
      <instancedMesh ref={mesh} args={[cell, cellMaterial, max]} frustumCulled={false} />
    </group>
  );
}

function Crystal() {
  const body = useMemo(() => holo(palette.neon, { base: 0.26, rim: 1.1 }), []);
  useFrame(() => {
    const goal = sim.cacheDown ? 0.05 : 0.26 + 0.1 * Math.sin(time.value * 5) * (sim.rate / 2000);
    body.uniforms.uBase.value += (goal - body.uniforms.uBase.value) * 0.12;
    body.uniforms.uColour.value.lerp(tint.set(sim.cacheDown ? palette.amber : palette.neon), 0.1);
  });
  return (
    <group position={[0, 2.4, 0]}>
      <Spin speed={[0, 0.5, 0]}><mesh material={body} scale={[0.85, 1.55, 0.85]}><octahedronGeometry args={[1]} /></mesh></Spin>
      <Spin speed={[0, -0.7, 0]}>
        {Array.from({ length: 7 }, (_, i) => {
          const angle = (i / 7) * Math.PI * 2;
          return <mesh key={i} material={body} position={[Math.cos(angle) * 1.45, Math.sin(angle * 2) * 0.6, Math.sin(angle) * 1.45]} scale={[0.13, 0.3, 0.13]}><octahedronGeometry args={[1]} /></mesh>;
        })}
      </Spin>
      <HexPlate radius={0.9} height={0.2} y={-2.2} />
    </group>
  );
}

function Gate() {
  return (
    <group position={[0, 1.8, 0]} rotation={[0, Math.PI / 2, 0]}>
      <Spin speed={[0, 0, 0.6]}>{[0, 1, 2, 3].map((i) => <mesh key={i} rotation={[0, 0, (i * Math.PI) / 2]}><torusGeometry args={[1.25, 0.12, 6, 20, 1.2]} /><meshBasicMaterial color={palette.green} /></mesh>)}</Spin>
      <Spin speed={[0, 0, -1]}>{[0, 1, 2].map((i) => <mesh key={i} rotation={[0, 0, (i * Math.PI * 2) / 3]}><torusGeometry args={[0.9, 0.05, 6, 20, 1.4]} /><meshBasicMaterial color={palette.neon} /></mesh>)}</Spin>
      <mesh material={glass}><circleGeometry args={[0.85, 32]} /></mesh>
    </group>
  );
}

function Reactor({ index }: { index: 0 | 1 }) {
  const discs = useRef<Group>(null);
  const body = useMemo(() => holo(palette.green, { base: 0.12 }), []);
  const core = useRef<MeshBasicMaterial>(null);
  useFrame(() => {
    const down = sim.lostZone === index;
    const writer = sim.writer === index;
    const taking = sim.failover > 0 && !down;
    tint.set(down ? palette.amber : palette.green);
    body.uniforms.uColour.value.lerp(tint, 0.1);
    body.uniforms.uBase.value = down ? 0.03 : writer ? 0.24 : 0.1;
    const load = 0.6 + 0.4 * Math.sin(time.value * (taking ? 14 : 2 + live.queries / 250));
    core.current?.color.set(down ? "#2a1a04" : writer || taking ? palette.neon : palette.deep).multiplyScalar(down ? 1 : load);
    discs.current?.children.forEach((child, i) => {
      if (!down) child.rotation.y = time.value * (i % 2 ? -0.6 : 0.6);
      child.position.y = 0.45 + i * 0.62 + (down ? 0 : Math.sin(time.value * 1.6 + i) * 0.05);
    });
  });
  return (
    <group>
      <mesh position={[0, 1.85, 0]}><cylinderGeometry args={[0.42, 0.42, 3.4, 20]} /><meshBasicMaterial ref={core} /></mesh>
      <group ref={discs}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} material={body}><cylinderGeometry args={[1.6 - (i % 2) * 0.25, 1.6 - (i % 2) * 0.25, 0.3, i % 2 ? 6 : 28]} /></mesh>
        ))}
      </group>
      <mesh position={[0, 1.95, 0]} material={glass}><cylinderGeometry args={[1.85, 1.85, 3.8, 32, 1, true]} /></mesh>
    </group>
  );
}

function Relay() {
  return (
    <group>
      <HexPlate radius={0.75} height={0.4} y={0.25} />
      <Spin speed={[0, 1.4, 0]} position={[0, 1.15, 0]}>{[0, 1, 2].map((i) => <mesh key={i} material={bright} rotation={[Math.PI / 2, 0, (i * Math.PI * 2) / 3]}><torusGeometry args={[0.55, 0.12, 5, 12, 1.3]} /></mesh>)}</Spin>
    </group>
  );
}

function Beacon() {
  return (
    <group>
      <mesh position={[0, 0.9, 0]} material={solid}><coneGeometry args={[0.8, 1.8, 6]} /></mesh>
      <mesh position={[0, 2, 0]} material={bright}><sphereGeometry args={[0.32, 20, 14]} /></mesh>
      <group position={[0, 2, 0]} rotation={[Math.PI / 2, 0, 0]}><Waves /></group>
    </group>
  );
}

const CAPSULES = 48;
/** Glass tube that holds one capsule for every 8 waiting messages. */
function Tube() {
  const mesh = useRef<InstancedMesh>(null);
  useFrame(() => {
    if (!mesh.current) return;
    const count = Math.min(CAPSULES, Math.ceil(sim.queue / 8));
    for (let i = 0; i < CAPSULES; i++) {
      const lane = i % 3;
      const angle = (lane * Math.PI * 2) / 3 + time.value * 0.4;
      helper.position.set(-2.7 + Math.floor(i / 3) * 0.36, Math.sin(angle) * 0.36, Math.cos(angle) * 0.36);
      helper.scale.setScalar(i < count ? 1 : 0);
      helper.rotation.set(0, 0, Math.PI / 2);
      helper.updateMatrix();
      mesh.current.setMatrixAt(i, helper.matrix);
    }
    helper.rotation.set(0, 0, 0);
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[0, 1.4, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]} material={glass}><cylinderGeometry args={[0.8, 0.8, 6, 28, 1, true]} /></mesh>
      {[-3, -1, 1, 3].map((x) => <group key={x} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]}><Ring radius={0.82} tube={0.05} /></group>)}
      <instancedMesh ref={mesh} args={[undefined, undefined, CAPSULES]} frustumCulled={false}>
        <capsuleGeometry args={[0.13, 0.12, 4, 10]} />
        <meshBasicMaterial color={palette.lime} />
      </instancedMesh>
    </group>
  );
}

function Dish() {
  return (
    <group>
      <mesh position={[0, 0.7, 0]} material={solid}><cylinderGeometry args={[0.16, 0.6, 1.4, 6]} /></mesh>
      <group position={[0, 1.9, 0]} rotation={[0, 0.75, 0.75]}>
        <mesh material={glass} rotation={[0, 0, Math.PI]} position={[0, 1.2, 0]}><sphereGeometry args={[1.7, 28, 10, 0, Math.PI * 2, 0, 0.85]} /></mesh>
        <mesh material={bright} position={[0, 0.7, 0]}><sphereGeometry args={[0.2, 14, 10]} /></mesh>
        <group position={[0, 1, 0]} rotation={[Math.PI / 2, 0, 0]}><Waves size={1.8} /></group>
      </group>
    </group>
  );
}

function Cage() {
  return (
    <group position={[0, 0.8, 0]}>
      <mesh material={glass}><boxGeometry args={[1.4, 1.3, 1.4]} /></mesh>
      {[-0.7, 0.7].flatMap((x) => [-0.7, 0, 0.7].map((z) => <mesh key={`${x}${z}`} position={[x, 0, z]} material={solid}><boxGeometry args={[0.08, 1.4, 0.08]} /></mesh>))}
    </group>
  );
}

const nodeMaterial = holo("#ffffff", { base: 0.14, rim: 0.7 });
/** Server blocks that rise out of the floor, three for each zone. */
function Servers() {
  const mesh = useRef<InstancedMesh>(null);
  const pads = useRef<Group>(null);
  useFrame(() => {
    if (!mesh.current) return;
    sim.nodes.slots.forEach((slot, i) => {
      const starting = slot.on && slot.wait > 0;
      const size = starting ? 0.15 + 0.06 * Math.sin(time.value * 8) : slot.size;
      helper.position.set(((i % 3) - 1) * 5 + (Math.floor(i / 3) - 1) * 1.35, size * 1.6, 0);
      helper.scale.set(size < 0.02 ? 0 : 1, Math.max(0.001, size), 1);
      helper.updateMatrix();
      mesh.current!.setMatrixAt(i, helper.matrix);
      const dying = !slot.on && slot.size > 0.02 && sim.lostZone >= 0;
      mesh.current!.setColorAt(i, tint.set(dying ? palette.amber : starting ? palette.lime : palette.green));
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    pads.current?.children.forEach((child, i) => ((child as Mesh).material as unknown as LineBasicMaterial).color.set(sim.lostZone === i ? palette.amber : palette.deep));
  });
  return (
    <group>
      <instancedMesh ref={mesh} args={[undefined, nodeMaterial, NODE_SLOTS]} frustumCulled={false}><boxGeometry args={[1.05, 3.2, 1.5]} /></instancedMesh>
      <group ref={pads}>
        {[0, 1, 2].map((i) => <mesh key={i} position={[(i - 1) * 5, 0.04, 0]}><boxGeometry args={[4.4, 0.08, 2.5]} /><meshBasicMaterial color={palette.deep} transparent opacity={0.45} /></mesh>)}
      </group>
    </group>
  );
}

/** Dust drifting upward. */
export function Dust({ count }: { count: number }) {
  const group = useRef<Group>(null);
  const geometry = useMemo(() => {
    const data = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) data.set([(Math.random() - 0.5) * 70, Math.random() * 18, (Math.random() - 0.5) * 60], i * 3);
    return new BufferGeometry().setAttribute("position", new BufferAttribute(data, 3));
  }, [count]);
  useFrame(() => { group.current?.children.forEach((child, i) => { child.position.y = ((time.value * 0.35 + i * 18) % 36) - 18; }); });
  return (
    <group ref={group}>
      {[0, 1].map((i) => <points key={i} geometry={geometry}><pointsMaterial color={palette.green} size={0.06} transparent opacity={0.45} blending={AdditiveBlending} depthWrite={false} /></points>)}
    </group>
  );
}

export const models: Record<StationId, ReactNode> = {
  customer: <Globe />, dns: <Name />, cdn: <Edge />, s3: <Vault />, auth: <Identity />, alb: <Gyroscope />,
  catalog: <Tower service="catalog" />, order: <Tower service="order" />, user: <Tower service="user" />, worker: <Tower service="worker" />,
  cache: <Crystal />, proxy: <Gate />, dbA: <Reactor index={0} />, dbB: <Reactor index={1} />, relay: <Relay />, topic: <Beacon />,
  queue: <Tube />, email: <Dish />, dlq: <Cage />, servers: <Servers />,
};
