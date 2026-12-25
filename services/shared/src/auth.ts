import { createRemoteJWKSet, jwtVerify } from "jose";
import type { FastifyRequest } from "fastify";
import { optional, required } from "./config.js";
import { ApiError } from "./errors.js";

export interface User {
  sub: string;
  username: string;
  groups: string[];
}

export type Authenticate = (request: FastifyRequest) => Promise<User>;

export function bearerToken(request: FastifyRequest): string {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw new ApiError(401, "unauthorized", "A bearer token is required");
  return header.slice("Bearer ".length);
}

/** Validates Cognito access tokens locally. jose caches the public keys. */
export function createAuthenticator(): Authenticate {
  const issuer = required("JWT_ISSUER");
  const clientId = required("JWT_CLIENT_ID");
  const keys = createRemoteJWKSet(new URL(optional("JWT_JWKS_URL", `${issuer}/.well-known/jwks.json`)), {
    timeoutDuration: 2000,
  });

  return async (request) => {
    const token = bearerToken(request);
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer,
        algorithms: ["RS256"],
        requiredClaims: ["sub", "exp"],
      });
      if (payload.token_use !== "access" || payload.client_id !== clientId) throw new Error("wrong token");
      const user: User = {
        sub: payload.sub!,
        username: typeof payload.username === "string" ? payload.username : payload.sub!,
        groups: Array.isArray(payload["cognito:groups"]) ? (payload["cognito:groups"] as string[]) : [],
      };
      request.log = request.log.child({ userId: user.sub });
      return user;
    } catch {
      throw new ApiError(401, "unauthorized", "The token is invalid or has expired");
    }
  };
}

export async function requireAdmin(authenticate: Authenticate, request: FastifyRequest): Promise<User> {
  const user = await authenticate(request);
  if (!user.groups.includes("admin")) throw new ApiError(403, "forbidden", "Administrator access is required");
  return user;
}
