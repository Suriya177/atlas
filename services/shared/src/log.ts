import { pino, type Logger } from "pino";
import { optional } from "./config.js";

export type { Logger };

/** JSON logs on standard output. Tokens and contact details are never logged. */
export function createLogger(service: string): Logger {
  return pino({
    level: optional("LOG_LEVEL", "info"),
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        "req.headers.authorization",
        "*.authorization",
        "*.email",
        "*.phone",
        "*.password",
        "*.token",
        "*.shippingAddress",
      ],
      censor: "[hidden]",
    },
  });
}
