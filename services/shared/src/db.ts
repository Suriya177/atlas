import { Signer } from "@aws-sdk/rds-signer";
import pg from "pg";
import { integer, oneOf, optional, required } from "./config.js";

export type Queryable = Pick<pg.Pool, "query">;
export type { Pool, PoolClient } from "pg";

/**
 * DB_AUTH=password is for local runs. DB_AUTH=iam signs a short-lived RDS token
 * for every new connection. No session state is set, so RDS Proxy does not pin.
 */
export function connectionSettings(host = required("DB_HOST")): pg.ClientConfig {
  const port = integer("DB_PORT", 5432);
  const user = required("DB_USER");
  const auth = oneOf("DB_AUTH", ["password", "iam"], "password");
  const tls = optional("DB_SSL", auth === "iam" ? "true" : "false") === "true";

  let password: string | (() => Promise<string>);
  if (auth === "iam") {
    const signer = new Signer({ hostname: host, port, username: user, region: required("AWS_REGION") });
    password = () => signer.getAuthToken();
  } else {
    password = required("DB_PASSWORD");
  }

  return {
    host,
    port,
    user,
    password,
    database: optional("DB_NAME", "atlas"),
    ssl: tls ? { rejectUnauthorized: true } : false,
    connectionTimeoutMillis: 3000,
  };
}

export function createPool(host?: string): pg.Pool {
  const pool = new pg.Pool({
    ...connectionSettings(host),
    max: integer("DB_POOL_MAX", 10),
    idleTimeoutMillis: 30_000,
    query_timeout: 2000,
  });
  // An idle connection that drops (failover, proxy timeout) must not crash the process.
  pool.on("error", () => {});
  return pool;
}

export async function transaction<T>(pool: pg.Pool, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '2s'");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {
      broken = true;
    });
    throw error;
  } finally {
    client.release(broken);
  }
}
