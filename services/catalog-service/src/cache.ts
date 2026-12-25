import { Sha256 } from "@aws-crypto/sha256-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { integer, oneOf, optional, required, type Logger } from "@atlas/shared";
import { HttpRequest } from "@smithy/protocol-http";
import { SignatureV4 } from "@smithy/signature-v4";
import { Redis } from "iovalkey";

export interface Cache {
  /** Returns the cached value, or loads it. Cache failures never fail a request. */
  read<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T>;
  delete(key: string): Promise<void>;
  close(): void;
}

/** An ElastiCache IAM token is a SigV4-signed "connect" URL without its scheme. */
async function iamToken(replicationGroupId: string, user: string): Promise<string> {
  const signer = new SignatureV4({
    credentials: fromNodeProviderChain(),
    region: required("AWS_REGION"),
    service: "elasticache",
    sha256: Sha256,
  });
  const signed = await signer.presign(
    new HttpRequest({
      method: "GET",
      protocol: "http:",
      hostname: replicationGroupId,
      path: "/",
      query: { Action: "connect", User: user },
      headers: { host: replicationGroupId },
    }),
    { expiresIn: 900 },
  );
  const query = new URLSearchParams(signed.query as Record<string, string>);
  return `${replicationGroupId}/?${query}`;
}

export function createCache(logger: Logger): Cache {
  const auth = oneOf("VALKEY_AUTH", ["password", "iam"], "password");
  const user = optional("VALKEY_USER", "default");
  const client = new Redis({
    host: required("VALKEY_HOST"),
    port: integer("VALKEY_PORT", 6379),
    username: user,
    password: auth === "password" ? process.env.VALKEY_PASSWORD : undefined,
    tls: optional("VALKEY_TLS", auth === "iam" ? "true" : "false") === "true" ? {} : undefined,
    commandTimeout: integer("VALKEY_TIMEOUT_MS", 50),
    connectTimeout: 1000,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
    lazyConnect: true,
    // The IAM user may not run INFO, which the ready check would send.
    enableReadyCheck: false,
  });
  client.on("error", (error: Error) => logger.warn({ err: error.message }, "cache connection error"));

  // IAM tokens last 15 minutes; keep a fresh one ready for the next reconnect.
  let refresh: NodeJS.Timeout | undefined;
  const connect = async () => {
    if (auth === "iam") {
      const sign = async () => {
        client.options.password = await iamToken(required("VALKEY_REPLICATION_GROUP_ID"), user);
      };
      await sign();
      refresh = setInterval(() => void sign().catch((err) => logger.warn({ err }, "cache token")), 10 * 60_000);
    }
    await client.connect();
  };
  void connect().catch((err) => logger.warn({ err: err.message }, "cache unavailable at start"));

  // Concurrent misses for one key in this pod share a single load.
  const inFlight = new Map<string, Promise<unknown>>();

  return {
    async read<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
      try {
        const hit = await client.get(key);
        if (hit !== null) return JSON.parse(hit) as T;
      } catch {
        // Fall through to the database.
      }
      let pending = inFlight.get(key) as Promise<T> | undefined;
      if (!pending) {
        pending = (async () => {
          const value = await load();
          const ttl = Math.round(ttlSeconds * (1 + Math.random() * 0.1));
          client.set(key, JSON.stringify(value), "EX", ttl).catch(() => {});
          return value;
        })().finally(() => inFlight.delete(key));
        inFlight.set(key, pending);
      }
      return pending;
    },
    async delete(key) {
      await client.del(key).catch(() => {});
    },
    close() {
      clearInterval(refresh);
      client.disconnect();
    },
  };
}
