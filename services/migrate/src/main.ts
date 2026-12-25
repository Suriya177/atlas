/**
 * Database setup. Connects directly to the writer, not through RDS Proxy.
 *
 *   node dist/main.js bootstrap   once, as the administrator: roles and schemas
 *   node dist/main.js             every release, as atlas_migrator: migrations
 */
import { readdir, readFile } from "node:fs/promises";
import { connectionSettings, createLogger } from "@atlas/shared";
import pg from "pg";

const logger = createLogger("migrate");
const sqlDir = new URL("../sql/", import.meta.url);
const SERVICE_ROLES = ["atlas_users", "atlas_catalog", "atlas_orders", "atlas_notifications"];

async function bootstrap(client: pg.Client): Promise<void> {
  await client.query(await readFile(new URL("bootstrap.sql", sqlDir), "utf8"));
  // Local only: in AWS these roles sign in with IAM tokens and have no password.
  const password = process.env.LOCAL_ROLE_PASSWORD;
  if (password) {
    for (const role of ["atlas_migrator", ...SERVICE_ROLES]) {
      await client.query(`ALTER ROLE ${role} PASSWORD ${client.escapeLiteral(password)}`);
    }
  }
  logger.info("bootstrap complete");
}

async function migrate(client: pg.Client): Promise<void> {
  // One migrator at a time. A direct connection makes a session lock safe here.
  await client.query("SELECT pg_advisory_lock(727274)");
  await client.query(
    "CREATE TABLE IF NOT EXISTS atlas_meta.migration (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const applied = new Set((await client.query("SELECT name FROM atlas_meta.migration")).rows.map((r) => r.name));
  const files = (await readdir(new URL("migrations/", sqlDir))).filter((f) => f.endsWith(".sql")).sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    await client.query("BEGIN");
    try {
      await client.query(await readFile(new URL(`migrations/${file}`, sqlDir), "utf8"));
      await client.query("INSERT INTO atlas_meta.migration (name) VALUES ($1)", [file]);
      await client.query("COMMIT");
      logger.info({ file }, "applied");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }
  logger.info("migrations up to date");
}

const client = new pg.Client(connectionSettings());
await client.connect();
try {
  await (process.argv[2] === "bootstrap" ? bootstrap(client) : migrate(client));
} finally {
  await client.end();
}
