import { CatmullRomCurve3, type Curve, QuadraticBezierCurve3, Vector3 } from "three";
import { sim } from "../sim";

export type StationId =
  | "customer" | "dns" | "cdn" | "s3" | "auth" | "alb" | "catalog" | "order" | "user" | "cache" | "proxy"
  | "dbA" | "dbB" | "relay" | "topic" | "queue" | "worker" | "email" | "dlq" | "servers";
/** The writer and reader swap places after a failover, so routes name the role. */
export type Stop = StationId | "writer" | "reader";

export interface Station {
  name: string;
  /** Floor position. */
  x: number;
  z: number;
  /** Height where requests arrive. */
  y: number;
  /** Height of the label. */
  top: number;
  radius: number;
  text: string;
  failure: string;
  source: string;
}

const s = (name: string, x: number, z: number, y: number, top: number, radius: number, text: string, failure: string, source: string): Station =>
  ({ name, x, z, y, top, radius, text, failure, source });

/** Facts come from docs/. Update both together. */
export const stations: Record<StationId, Station> = {
  customer: s("Customers", -22, 0, 3.2, 6.6, 2.8, "Phones and computers running the shop. Every request starts here and every response ends here.", "Only that customer is affected.", "frontend/"),
  dns: s("Route 53", -17, -11, 1.6, 3, 1, "Turns names such as app.example.com into addresses.", "New visitors can't connect once saved answers expire.", "infra/environments/shared/"),
  cdn: s("CloudFront", -9.5, -8, 2, 4.2, 1.7, "Delivers the shop's files from close to the customer. A web firewall checks requests first.", "New visitors can't open the shop.", "infra/modules/edge/"),
  s3: s("S3 frontend", -4.5, -12.5, 1.3, 3.3, 1.3, "Stores the built website. Only CloudFront can read it.", "CloudFront serves only the files it already has.", "infra/modules/edge/"),
  auth: s("Cognito", -11, 9, 1.9, 4, 1.4, "Holds passwords and issues tokens. Services check tokens themselves, so normal requests never wait for it.", "Nobody can sign in. People already signed in can continue for up to an hour.", "infra/modules/auth/"),
  alb: s("Load balancer", -9, 0.5, 2.3, 4.8, 1.8, "The only public entrance to the API. It sends each request to a healthy pod in any zone.", "The API can't be reached.", "deploy/charts/app-base/"),
  catalog: s("catalog-service", 0, -5, 1.6, 5, 1.7, "Lists products and reserves stock. The design expects it to handle 80% of requests.", "Browsing stops. New orders wait as pending.", "services/catalog-service/"),
  order: s("order-service", 0.5, 2, 1.2, 3.2, 1.7, "Creates orders, tracks their status and finishes interrupted ones.", "Ordering stops. Browsing continues.", "services/order-service/"),
  user: s("user-service", -1, 8.3, 1.2, 3.2, 1.7, "Keeps profiles, contact details and notification choices.", "Profile pages fail. Notifications wait and try again.", "services/user-service/"),
  cache: s("Valkey cache", 8, -7.5, 2.4, 5, 1.3, "Keeps copies of popular products. The design assumes 9 in 10 product reads are answered here.", "Browsing slows down and the database does more work.", "infra/modules/data/"),
  proxy: s("RDS Proxy", 9.5, 0, 1.8, 3.8, 1.3, "Shares a small set of database connections among many pods.", "Services can't reach the database.", "infra/modules/data/"),
  dbA: s("Aurora", 17, -1, 1.8, 4.8, 1.9, "The main record of users, products and orders. The writer handles every change.", "The reader takes over as writer. Saving pauses for a moment.", "infra/modules/data/"),
  dbB: s("Aurora", 16, -8.5, 1.8, 4.8, 1.9, "A live copy in another zone. It answers product reads and is ready to become the writer.", "Reads move to the writer.", "infra/modules/data/"),
  relay: s("Outbox relay", 17.5, 5.5, 1.1, 2.6, 0.9, "Reads new order events from the database and publishes them.", "Events wait safely in the database.", "services/order-service/src/relay.ts"),
  topic: s("SNS topic", 17, 11, 1.8, 3.8, 1.2, "Announces order events to anything that subscribes.", "Events wait in the database.", "infra/modules/messaging/"),
  queue: s("SQS queue", 9.5, 12.5, 1.4, 2.9, 1.6, "Holds messages until a worker is free, which absorbs sudden bursts.", "SNS keeps retrying the delivery.", "infra/modules/messaging/"),
  worker: s("notification-worker", 2, 14, 1, 2.8, 1.5, "Takes messages from the queue and sends emails. More workers start when the queue grows.", "Messages wait in the queue for up to 4 days.", "services/notification-worker/"),
  email: s("SES email", -7, 15, 1.9, 4, 1.4, "Delivers order emails to customers.", "The worker tries again, then the message moves to the dead-letter queue.", "infra/modules/email/"),
  dlq: s("Dead-letter queue", 12, 17, 0.9, 2.3, 0.9, "Keeps messages that failed five times for 14 days, so someone can look into them.", "An alarm fires whenever it holds a message.", "infra/modules/messaging/"),
  servers: s("Servers", 5, -14, 1.5, 4.6, 0, "The machines that run the pods, spread over three zones. Karpenter adds and removes them.", "Pods move to servers in the other zones.", "deploy/charts/cluster-config/"),
};
export const stationIds = Object.keys(stations) as StationId[];

export function resolve(stop: Stop): StationId {
  if (stop === "writer") return sim.writer === 0 ? "dbA" : "dbB";
  if (stop === "reader") return sim.writer === 0 ? "dbB" : "dbA";
  return stop;
}

const curves = new Map<string, Curve<Vector3>>();

/** The path between two stations. Traffic keeps to its right, so the two directions never overlap. */
export function pathBetween(from: Stop, to: Stop): Curve<Vector3> {
  const [a, b] = [resolve(from), resolve(to)];
  const key = `${a}>${b}`;
  const known = curves.get(key);
  if (known) return known;
  const start = new Vector3(stations[a].x, stations[a].y, stations[a].z);
  let curve: Curve<Vector3>;
  if (a === b) {
    // Work inside one station: circle around it.
    const r = stations[a].radius + 0.5;
    curve = new CatmullRomCurve3(
      Array.from({ length: 16 }, (_, i) => new Vector3(Math.cos((i / 16) * Math.PI * 2) * r, 0.2, Math.sin((i / 16) * Math.PI * 2) * r).add(start)),
      true,
    );
  } else {
    const end = new Vector3(stations[b].x, stations[b].y, stations[b].z);
    const along = end.clone().sub(start);
    const length = along.length();
    const right = new Vector3(-along.z, 0, along.x).normalize();
    const flat = along.clone().setY(0).normalize();
    start.addScaledVector(flat, stations[a].radius * 0.75).addScaledVector(right, 0.28);
    end.addScaledVector(flat, -stations[b].radius * 0.75).addScaledVector(right, 0.28);
    const middle = start.clone().lerp(end, 0.5).addScaledVector(right, length * 0.03);
    middle.y += 0.5 + length * 0.09;
    curve = new QuadraticBezierCurve3(start, middle, end);
  }
  curves.set(key, curve);
  return curve;
}

/** Pairs that are always joined by a faint line. */
export const conduits: [StationId, StationId][] = [
  ["customer", "dns"], ["customer", "cdn"], ["cdn", "s3"], ["customer", "auth"], ["customer", "alb"],
  ["alb", "catalog"], ["alb", "order"], ["alb", "user"], ["order", "catalog"], ["catalog", "cache"], ["catalog", "proxy"],
  ["order", "proxy"], ["user", "proxy"], ["proxy", "dbA"], ["proxy", "dbB"], ["dbA", "relay"], ["relay", "topic"],
  ["topic", "queue"], ["queue", "worker"], ["queue", "dlq"], ["worker", "user"], ["worker", "email"], ["email", "customer"],
];
