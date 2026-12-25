import { integer } from "./config.js";
import type { Logger } from "./log.js";

/**
 * On SIGTERM, keep serving while the load balancer drains (15 s by default),
 * then run each step in order. Kubernetes allows 60 seconds in total.
 */
export function onShutdown(logger: Logger, steps: Array<() => unknown>, drainMs?: number): void {
  let started = false;
  const stop = async (signal: string) => {
    if (started) return;
    started = true;
    logger.info({ signal }, "shutting down");
    setTimeout(() => process.exit(1), 55_000).unref();
    await new Promise((resolve) => setTimeout(resolve, drainMs ?? integer("SHUTDOWN_DELAY_MS", 15_000)));
    for (const step of steps) {
      try {
        await step();
      } catch (error) {
        logger.error({ err: error }, "shutdown step failed");
      }
    }
    process.exit(0);
  };
  process.on("SIGTERM", () => void stop("SIGTERM"));
  process.on("SIGINT", () => void stop("SIGINT"));
}
