import {
  createAuthenticator, createInternalApp, createLogger, createPool, createPublicApp,
  createServiceAuthorizer, listen, onShutdown,
} from "@atlas/shared";
import { createIdentityProvider } from "./identity.js";
import { internalRoutes, publicRoutes } from "./routes.js";

const logger = createLogger("user-service");
const pool = createPool();

const app = createPublicApp(logger);
publicRoutes(app, pool, createAuthenticator(), createIdentityProvider());

const internal = createInternalApp(logger, () => pool.query("SELECT 1"));
internalRoutes(internal, pool, createServiceAuthorizer("user-service", ["notification-worker"]));

await listen(internal, "INTERNAL_PORT");
await listen(app, "PUBLIC_PORT");
onShutdown(logger, [() => app.close(), () => internal.close(), () => pool.end()]);
