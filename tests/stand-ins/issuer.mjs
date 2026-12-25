// LOCAL USE ONLY. A small stand-in for Cognito (code + PKCE, refresh, admin
// lookups) and for the cluster's service account tokens. There are no
// passwords: anyone who can reach it can sign in as a synthetic user.
import { createHash, randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const ISSUER = process.env.ISSUER ?? "http://localhost:9000";
const SERVICE_ISSUER = process.env.SERVICE_ISSUER ?? "https://kubernetes.local";
const CLIENT_ID = process.env.CLIENT_ID ?? "atlas-local-web";
const APP = process.env.APP_ORIGIN ?? "http://localhost:3000";
const TOKEN_DIR = process.env.TOKEN_DIR ?? "/tokens";

const users = new Map(
  [
    ["00000000-0000-4000-8000-000000000001", "customer@example.com", "+15555550100", []],
    ["00000000-0000-4000-8000-000000000002", "admin@example.com", null, ["admin"]],
  ].map(([sub, email, phone, groups]) => [sub, { sub, email, phone, groups }]),
);

const { publicKey, privateKey } = await generateKeyPair("RS256");
const kid = randomUUID();
const jwks = { keys: [{ ...(await exportJWK(publicKey)), kid, use: "sig", alg: "RS256" }] };
const codes = new Map();
const refreshTokens = new Map();

const sign = (claims, issuer, audience) => {
  const jwt = new SignJWT(claims).setProtectedHeader({ alg: "RS256", kid }).setIssuer(issuer).setIssuedAt().setExpirationTime("1h");
  return (audience ? jwt.setAudience(audience) : jwt).sign(privateKey);
};

async function tokens(user) {
  const refresh = randomUUID();
  refreshTokens.set(refresh, user.sub);
  const access = await sign(
    { sub: user.sub, username: user.sub, client_id: CLIENT_ID, token_use: "access", "cognito:groups": user.groups },
    ISSUER,
  );
  return { access_token: access, refresh_token: refresh, token_type: "Bearer", expires_in: 3600 };
}

async function writeServiceTokens() {
  for (const [file, account, audience] of [
    ["catalog", "order-service", "catalog-service"],
    ["user", "notification-worker", "user-service"],
  ]) {
    const token = await sign({ sub: `system:serviceaccount:atlas:${account}` }, SERVICE_ISSUER, audience);
    await writeFile(`${TOKEN_DIR}/${file}`, token, { mode: 0o644 });
  }
}
await writeServiceTokens();
setInterval(writeServiceTokens, 30 * 60_000);

const send = (res, status, body, type = "application/json") => {
  res.writeHead(status, { "content-type": type, "access-control-allow-origin": APP, "cache-control": "no-store" });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
};
const redirect = (res, location) => res.writeHead(302, { location }).end();

async function form(req) {
  let body = "";
  for await (const chunk of req) body += chunk;
  return Object.fromEntries(new URLSearchParams(body));
}

createServer(async (req, res) => {
  const url = new URL(req.url, ISSUER);
  const q = url.searchParams;
  const route = `${req.method} ${url.pathname}`;

  if (route === "GET /.well-known/jwks.json") return send(res, 200, jwks);
  if (route === "GET /healthz") return send(res, 200, { status: "ok" });

  if (route === "GET /oauth2/authorize") {
    if (q.get("client_id") !== CLIENT_ID || q.get("redirect_uri") !== `${APP}/auth/callback`) {
      return send(res, 400, { error: "invalid_request" });
    }
    const user = users.get(q.get("user"));
    if (user) {
      const code = randomUUID();
      codes.set(code, { sub: user.sub, challenge: q.get("code_challenge") });
      const target = new URL(q.get("redirect_uri"));
      target.searchParams.set("code", code);
      target.searchParams.set("state", q.get("state"));
      return redirect(res, target.href);
    }
    const links = [...users.values()].map((u) => {
      const next = new URLSearchParams(q);
      next.set("user", u.sub);
      return `<p><a href="/oauth2/authorize?${next.toString().replaceAll("&", "&amp;")}">Sign in as ${u.email}</a></p>`;
    });
    return send(res, 200, `<!doctype html><title>Local sign-in</title><h1>Local test sign-in</h1>${links.join("")}`, "text/html");
  }

  if (route === "POST /oauth2/token") {
    const body = await form(req);
    let sub;
    if (body.grant_type === "authorization_code") {
      const grant = codes.get(body.code);
      codes.delete(body.code);
      const challenge = createHash("sha256").update(body.code_verifier ?? "").digest("base64url");
      if (grant && grant.challenge === challenge) sub = grant.sub;
    } else if (body.grant_type === "refresh_token") {
      sub = refreshTokens.get(body.refresh_token);
      refreshTokens.delete(body.refresh_token);
    }
    const user = users.get(sub);
    return user ? send(res, 200, await tokens(user)) : send(res, 400, { error: "invalid_grant" });
  }

  if (route === "POST /oauth2/revoke") {
    refreshTokens.delete((await form(req)).token);
    return send(res, 200, {});
  }
  if (route === "GET /logout") return redirect(res, `${APP}/`);

  // For the load script: a token without the browser flow.
  if (route === "POST /test/token") {
    const user = [...users.values()].find((u) => u.email === q.get("email"));
    return user ? send(res, 200, await tokens(user)) : send(res, 404, { error: "unknown_user" });
  }

  const admin = url.pathname.match(/^\/admin\/users\/([^/]+)$/);
  if (admin) {
    const user = users.get(decodeURIComponent(admin[1]));
    // Deletion is accepted but not applied, so the synthetic users can be reused.
    if (req.method === "DELETE") return send(res, 200, {});
    return user ? send(res, 200, { email: user.email, phone: user.phone }) : send(res, 404, {});
  }
  return send(res, 404, { error: "not_found" });
}).listen(9000, "0.0.0.0");
