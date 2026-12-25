import { useSyncExternalStore } from "react";

/**
 * A simple model of how atlas reacts to traffic. Rates and limits come from docs/capacity.md.
 * How long pods, servers and failovers take is a guess, shown at SPEED times real time.
 */
export const SPEED = 10;
export const RATES = { normal: 60, peak: 600, sale: 2000 };

export type Service = "catalog" | "order" | "user" | "worker";
export const services: Service[] = ["catalog", "order", "user", "worker"];
export const limits: Record<Service, { min: number; max: number; cpu: number }> = {
  catalog: { min: 6, max: 40, cpu: 0.5 },
  order: { min: 3, max: 15, cpu: 0.5 },
  user: { min: 3, max: 12, cpu: 0.5 },
  worker: { min: 2, max: 20, cpu: 0.25 },
};
const SHARE = { catalog: 0.8, order: 0.12, user: 0.08 };
const POD_RATE = 100; // requests/s per pod at the 60% CPU target
const POD_FULL = POD_RATE / 0.6; // requests/s when a pod has no CPU left
const NODE_CPU = 2.9;
const RELAY_CPU = 0.2;
const WORKER_RATE = 20;
const MESSAGES_PER_WORKER = 100;
const CATALOG_QUERY_LIMIT = 2000; // display guess: the docs say a limit exists, not its value
export const NODE_SLOTS = 9;

const POD_START = 25 / SPEED;
const NODE_START = 60 / SPEED;
const SCALE_DOWN_WAIT = 50 / SPEED;
const FAILOVER = 60 / SPEED;

/** One pod or server position. Position i is in zone i % 3. */
export interface Slot { on: boolean; wait: number; size: number }
interface Pool { slots: Slot[]; want: number; cool: number }

const pool = (count: number, start: number): Pool => ({
  slots: Array.from({ length: count }, (_, i) => ({ on: i < start, wait: 0, size: i < start ? 1 : 0 })),
  want: start,
  cool: 0,
});

export const sim = {
  target: RATES.normal,
  rate: RATES.normal,
  /** Zone that is switched off, or -1. */
  lostZone: -1,
  cacheDown: false,
  hit: 0.9,
  queue: 0,
  /** Which database holds the writer. Database 0 is in zone 0, database 1 in zone 1. */
  writer: 0,
  failover: 0,
  pools: {
    catalog: pool(limits.catalog.max, limits.catalog.min),
    order: pool(limits.order.max, limits.order.min),
    user: pool(limits.user.max, limits.user.min),
    worker: pool(limits.worker.max, limits.worker.min),
  } as Record<Service, Pool>,
  nodes: pool(NODE_SLOTS, 3),
};

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const ready = (item: Pool) => item.slots.filter((slot) => slot.on && slot.wait <= 0).length;
const messageRate = () => (sim.rate <= 600 ? (sim.rate / 600) * 1.3 : 1.3 + ((sim.rate - 600) / 1400) * 42.7);

/** Turns positions on and off to match what the pool wants. */
function settle(item: Pool, needed: number, startTime: number, dt: number) {
  if (needed >= item.want) {
    item.want = needed;
    item.cool = 0;
  } else {
    item.cool += dt;
    if (item.cool > SCALE_DOWN_WAIT) { item.want = needed; item.cool = 0; }
  }
  // Keep what is already running, then fill free positions in the zones that work.
  const usable = item.slots.filter((_, i) => i % 3 !== sim.lostZone);
  const chosen = new Set([...usable.filter((slot) => slot.on), ...usable.filter((slot) => !slot.on)].slice(0, item.want));
  item.slots.forEach((slot) => {
    const wanted = chosen.has(slot);
    if (wanted && !slot.on) slot.wait = startTime;
    slot.on = wanted;
    const goal = slot.on && slot.wait <= 0 ? 1 : 0;
    slot.size += (goal - slot.size) * Math.min(1, dt * 4);
  });
}

export function step(delta: number) {
  const dt = Math.min(delta, 0.1);
  sim.rate += (sim.target - sim.rate) * Math.min(1, dt * 1.2);
  sim.hit += ((sim.cacheDown ? 0 : 0.9) - sim.hit) * Math.min(1, dt * (sim.cacheDown ? 4 : 0.5));

  for (const name of ["catalog", "order", "user"] as const) {
    const { min, max } = limits[name];
    settle(sim.pools[name], clamp(Math.ceil((sim.rate * SHARE[name]) / POD_RATE - 0.02), min, max), POD_START, dt);
  }
  const worked = ready(sim.pools.worker) * WORKER_RATE * SPEED * dt;
  sim.queue = Math.max(0, sim.queue + messageRate() * SPEED * dt - worked);
  settle(sim.pools.worker, clamp(Math.ceil(sim.queue / MESSAGES_PER_WORKER), limits.worker.min, limits.worker.max), POD_START, dt);

  const asked = services.reduce((sum, name) => sum + sim.pools[name].slots.filter((slot) => slot.on).length * limits[name].cpu, RELAY_CPU);
  settle(sim.nodes, clamp(Math.ceil(asked / NODE_CPU), 3, NODE_SLOTS), NODE_START, dt);
  for (const slot of sim.nodes.slots) if (slot.on && slot.wait > 0) slot.wait -= dt;

  // A new pod starts only when a running server has room for it.
  const room = ready(sim.nodes) * NODE_CPU;
  let used = services.reduce((sum, name) => sum + ready(sim.pools[name]) * limits[name].cpu, RELAY_CPU);
  for (const name of services) {
    for (const slot of sim.pools[name].slots) {
      if (!slot.on || slot.wait <= 0) continue;
      used += limits[name].cpu;
      if (used <= room + 0.01) slot.wait -= dt;
    }
  }

  if (sim.failover > 0) {
    sim.failover -= dt;
    if (sim.failover <= 0) sim.writer = 1 - sim.writer;
  }

  sinceShare += dt;
  if (sinceShare > 0.2) { sinceShare = 0; share(); }
}

export function setTraffic(rate: number) { sim.target = rate; share(); }
export function setCacheDown(down: boolean) { sim.cacheDown = down; share(); }
/** Switches off the zone that holds the database writer, which is the hardest case. */
export function setZoneDown(down: boolean) {
  if (down) { sim.lostZone = sim.writer; sim.failover = FAILOVER; } else {
    // If the zone returns before the failover ends, the old writer simply carries on.
    sim.lostZone = -1;
    sim.failover = 0;
  }
  share();
}

function snapshot() {
  const catalogRate = sim.rate * SHARE.catalog;
  const pods = Object.fromEntries(services.map((name) => [name, { ready: ready(sim.pools[name]), want: sim.pools[name].want }])) as Record<Service, { ready: number; want: number }>;
  const nodes = { ready: ready(sim.nodes), want: sim.nodes.want };
  const catalogQueries = catalogRate * (1 - sim.hit) * 2;
  const orders = messageRate() / 2.2;
  const tooBusy = Math.max(0, 1 - (pods.catalog.ready * POD_FULL) / catalogRate);
  const tooManyQueries = Math.max(0, 1 - CATALOG_QUERY_LIMIT / Math.max(1, catalogQueries));
  const queries = Math.min(catalogQueries, CATALOG_QUERY_LIMIT) + sim.rate * SHARE.order * 2 + sim.rate * SHARE.user + orders * 8;
  const missing = (names: Service[]) => names.reduce((sum, name) => sum + Math.max(0, pods[name].want - pods[name].ready), 0);
  const waiting = missing(services);
  const waitingApi = missing(["catalog", "order", "user"]);
  const count = (pods: number, kind: string) => `${pods} ${kind} pod${pods === 1 ? " is" : "s are"} starting`;

  let status = "Everything is healthy.";
  let trouble = false;
  if (sim.failover > 0) {
    status = "A zone is down and took the database writer with it. Orders pause while the reader takes over.";
    trouble = true;
  } else if (sim.lostZone >= 0 && waitingApi > 0) {
    status = `The reader is now the writer. ${count(waitingApi, "replacement")} in the other two zones.`;
    trouble = true;
  } else if (tooBusy > 0.02) {
    status = nodes.ready < nodes.want
      ? "Traffic rose faster than pods can start. New servers are on the way."
      : "Traffic rose faster than pods can start. Some product requests fail for now.";
    trouble = true;
  } else if (tooManyQueries > 0) {
    status = "Without the cache, the database is flooded. catalog-service turns some requests away to protect ordering.";
    trouble = true;
  } else if (sim.cacheDown) {
    status = "The cache is off, so every product read goes to the database.";
    trouble = true;
  } else if (sim.lostZone >= 0) {
    status = "Two zones are carrying all the traffic. Customers can browse and order.";
  } else if (waiting > 0) {
    status = `Scaling up: ${count(waiting, "more")}.`;
  } else if (sim.queue > 40) {
    status = "Emails are waiting in the queue. Customers don't notice, because orders are already confirmed.";
  } else if (sim.pools.catalog.cool > 0.5 || sim.nodes.cool > 0.5) {
    status = "Less capacity is needed now. Extra pods and servers are about to shut down.";
  } else if (sim.rate > 1500) {
    status = "Sale traffic is spread over enough pods. Everything is healthy.";
  }

  return {
    rate: sim.rate, target: sim.target, pods, nodes, queue: Math.round(sim.queue), hit: sim.hit, queries,
    failing: Math.max(tooBusy, tooManyQueries), zoneDown: sim.lostZone >= 0, lostZone: sim.lostZone,
    cacheDown: sim.cacheDown, writer: sim.writer, failover: sim.failover > 0, status, trouble,
  };
}

let sinceShare = 0;
export let live = snapshot();
export type Live = typeof live;
const listeners = new Set<() => void>();
function share() { live = snapshot(); for (const notify of listeners) notify(); }
const subscribe = (notify: () => void) => { listeners.add(notify); return () => { listeners.delete(notify); }; };
export const useLive = () => useSyncExternalStore(subscribe, () => live);
