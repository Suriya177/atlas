import { readFile } from "node:fs/promises";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { FastifyRequest } from "fastify";
import { bearerToken } from "./auth.js";
import { optional, required } from "./config.js";
import { ApiError } from "./errors.js";

/**
 * Receiver side of internal calls: verify the caller's projected service account
 * token against the cluster's public keys, then check the account name.
 */
export function createServiceAuthorizer(audience: string, allowedAccounts: string[]) {
  const issuer = required("SERVICE_TOKEN_ISSUER");
  const keys = createRemoteJWKSet(new URL(required("SERVICE_TOKEN_JWKS_URL")), { timeoutDuration: 2000 });
  const namespace = optional("POD_NAMESPACE", "atlas");
  const subjects = new Set(allowedAccounts.map((name) => `system:serviceaccount:${namespace}:${name}`));

  return async (request: FastifyRequest): Promise<void> => {
    const token = bearerToken(request);
    let subject: string | undefined;
    try {
      const { payload } = await jwtVerify(token, keys, { issuer, audience, requiredClaims: ["sub", "exp"] });
      subject = payload.sub;
    } catch {
      throw new ApiError(401, "unauthorized", "Invalid service token");
    }
    if (!subject || !subjects.has(subject)) throw new ApiError(403, "forbidden", "Caller is not allowed");
  };
}

/** Caller side. Kubernetes rotates the file, so read it on every call. */
export async function serviceHeaders(tokenFile: string, traceparent: string): Promise<Record<string, string>> {
  const token = (await readFile(tokenFile, "utf8")).trim();
  return { authorization: `Bearer ${token}`, traceparent };
}
