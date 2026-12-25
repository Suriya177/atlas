import {
  createAuthenticator, createInternalApp, createLogger, createPool, createPublicApp,
  integer, listen, onShutdown, required,
} from "@atlas/shared";
import { catalogClient } from "./catalog-client.js";
import { pgOrderStore } from "./pg-store.js";
import { startReconciler } from "./reconciler.js";
import { orderRoutes } from "./routes.js";

const logger = createLogger("order-service");
const pool = createPool();
const deps = {
  store: pgOrderStore(pool),
  catalog: catalogClient(required("CATALOG_URL"), required("CATALOG_TOKEN_FILE")),
};

const app = createPublicApp(logger);
orderRoutes(app, pool, deps, createAuthenticator());
const internal = createInternalApp(logger, () => pool.query("SELECT 1"));
const stopReconciler = startReconciler(pool, deps, logger, integer("RECONCILE_INTERVAL_MS", 10_000));

await listen(internal, "INTERNAL_PORT");
await listen(app, "PUBLIC_PORT");
onShutdown(logger, [() => app.close(), stopReconciler, () => internal.close(), () => pool.end()]);
