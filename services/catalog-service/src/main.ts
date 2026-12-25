import {
  createAuthenticator, createInternalApp, createLogger, createPool, createPublicApp,
  createServiceAuthorizer, listen, onShutdown,
} from "@atlas/shared";
import { createCache } from "./cache.js";
import { pgReservationStore } from "./pg-store.js";
import { internalRoutes, publicRoutes } from "./routes.js";

const logger = createLogger("catalog-service");
const writer = createPool();
const reader = process.env.DB_READ_HOST ? createPool(process.env.DB_READ_HOST) : writer;
const cache = createCache(logger);

const app = createPublicApp(logger);
publicRoutes(app, { writer, reader, cache, authenticate: createAuthenticator() });

const internal = createInternalApp(logger, () => writer.query("SELECT 1"));
internalRoutes(internal, pgReservationStore(writer), cache, createServiceAuthorizer("catalog-service", ["order-service"]));

await listen(internal, "INTERNAL_PORT");
await listen(app, "PUBLIC_PORT");
onShutdown(logger, [
  () => app.close(),
  () => internal.close(),
  () => cache.close(),
  () => writer.end(),
  () => (reader === writer ? undefined : reader.end()),
]);
