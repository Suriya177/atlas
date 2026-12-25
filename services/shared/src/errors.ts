import type { ZodType } from "zod";

/** An error that becomes an application/problem+json response (RFC 9457). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    detail: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(detail);
  }
}

export function parse<T>(schema: ZodType<T>, value: unknown, status = 422): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const detail = result.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
  throw new ApiError(status, "invalid_request", detail);
}

export function problem(status: number, code: string, detail: string, requestId: string) {
  return { type: "about:blank", title: code.replaceAll("_", " "), status, code, detail, requestId };
}
