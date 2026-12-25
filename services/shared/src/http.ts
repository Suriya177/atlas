import Fastify, { type FastifyBaseLogger, type FastifyError, type FastifyInstance } from "fastify";
import { collectDefaultMetrics, Histogram, register } from "prom-client";
import { integer, optional } from "./config.js";
import { ApiError, problem } from "./errors.js";
import { uuidv7 } from "./ids.js";
import type { Logger } from "./log.js";

const duration = new Histogram({
  name: "http_request_duration_seconds",
  help: "HTTP request duration",
  labelNames: ["method", "route", "status"],
  buckets: [0.01, 0.025, 0.05, 0.1, 0.2, 0.4, 0.8, 1.5, 3],
});

/** Errors raised by pg when the pool or the database cannot take more work. */
function isOverload(error: Error & { code?: string }): boolean {
  return /timeout exceeded when trying to connect|Query read timeout|Connection terminated/.test(error.message) ||
    ["53300", "57014", "57P01", "ECONNREFUSED"].includes(error.code ?? "");
}

function base(logger: Logger): FastifyInstance {
  const app = Fastify({
    loggerInstance: logger as FastifyBaseLogger,
    genReqId: () => uuidv7(),
    bodyLimit: 64 * 1024,
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    let response: ApiError;
    if (error instanceof ApiError) response = error;
    else if (error.statusCode && error.statusCode < 500) {
      response = new ApiError(error.statusCode, "invalid_request", error.message);
    } else if (isOverload(error)) {
      response = new ApiError(503, "overloaded", "Temporarily unavailable; retry shortly");
    } else response = new ApiError(500, "internal_error", "Something went wrong");

    if (response.status >= 500) request.log.error({ err: error }, "request failed");
    if (response.status === 503) reply.header("retry-after", "1");
    return reply
      .code(response.status)
      .type("application/problem+json")
      .send({ ...problem(response.status, response.code, response.message, request.id), ...response.extra });
  });

  app.setNotFoundHandler((request, reply) =>
    reply.code(404).type("application/problem+json").send(problem(404, "not_found", "No such route", request.id)),
  );
  return app;
}

/** The API on port 8080, the only port the load balancer reaches. */
export function createPublicApp(logger: Logger): FastifyInstance {
  const app = base(logger);
  const origin = optional("CORS_ORIGIN", "");

  app.addHook("onRequest", async (request, reply) => {
    if (!origin) return;
    reply.header("access-control-allow-origin", origin).header("vary", "origin");
    if (request.method === "OPTIONS") {
      return reply
        .header("access-control-allow-methods", "GET, POST, PUT, PATCH, DELETE")
        .header("access-control-allow-headers", "authorization, content-type, idempotency-key, traceparent")
        .header("access-control-max-age", "600")
        .code(204)
        .send();
    }
  });
  app.options("/*", async (_request, reply) => reply.code(204).send());

  app.addHook("onResponse", async (request, reply) => {
    duration.observe(
      { method: request.method, route: request.routeOptions.url ?? "unmatched", status: reply.statusCode },
      reply.elapsedTime / 1000,
    );
  });
  return app;
}

/** Port 8081: health, metrics and, for some services, internal routes. */
export function createInternalApp(logger: Logger, ready: () => Promise<unknown>): FastifyInstance {
  collectDefaultMetrics();
  const app = base(logger);
  const quiet = { logLevel: "warn" as const };

  app.get("/healthz", quiet, async () => ({ status: "ok" }));
  // Readiness checks only this service's own database, never shared dependencies.
  app.get("/readyz", quiet, async (request, reply) => {
    try {
      await ready();
      return { status: "ready" };
    } catch (error) {
      request.log.warn({ err: error }, "not ready");
      return reply.code(503).send({ status: "not ready" });
    }
  });
  app.get("/metrics", quiet, async (_request, reply) => {
    return reply.type(register.contentType).send(await register.metrics());
  });
  return app;
}

export async function listen(app: FastifyInstance, variable: "PUBLIC_PORT" | "INTERNAL_PORT"): Promise<void> {
  await app.listen({ host: "0.0.0.0", port: integer(variable, variable === "PUBLIC_PORT" ? 8080 : 8081) });
}
