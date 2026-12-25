/**
 * Cognito sign-in: authorization code flow with PKCE. The access token stays in
 * memory; the rotating refresh token is kept in session storage.
 */
import { config } from "./config";

const REFRESH = "atlas.refresh";
const PKCE = "atlas.pkce";

let access: { token: string; expiresAt: number } | undefined;
let refreshing: Promise<string | undefined> | undefined;
const listeners = new Set<() => void>();

export const isSignedIn = () => access !== undefined || sessionStorage.getItem(REFRESH) !== null;

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const changed = () => listeners.forEach((l) => l());

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const redirectUri = () => `${window.location.origin}/auth/callback`;

export async function signIn(returnTo = window.location.pathname): Promise<void> {
  const verifier = random();
  const state = random();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state, returnTo }));
  const query = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: redirectUri(),
    scope: "openid email profile",
    state,
    code_challenge: base64url(new Uint8Array(digest)),
    code_challenge_method: "S256",
  });
  window.location.assign(`${config.authDomain}/oauth2/authorize?${query}`);
}

async function requestTokens(form: Record<string, string>): Promise<string> {
  const response = await fetch(`${config.authDomain}/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: config.clientId, ...form }),
  });
  if (!response.ok) throw new Error("Sign-in failed");
  const tokens = (await response.json()) as { access_token: string; expires_in: number; refresh_token?: string };
  access = { token: tokens.access_token, expiresAt: Date.now() + tokens.expires_in * 1000 };
  if (tokens.refresh_token) sessionStorage.setItem(REFRESH, tokens.refresh_token);
  changed();
  return access.token;
}

/** Handles /auth/callback and returns the path to go back to. */
export async function completeSignIn(search: string): Promise<string> {
  const params = new URLSearchParams(search);
  const saved = JSON.parse(sessionStorage.getItem(PKCE) ?? "null") as
    | { verifier: string; state: string; returnTo: string }
    | null;
  sessionStorage.removeItem(PKCE);
  const code = params.get("code");
  if (!saved || !code || params.get("state") !== saved.state) throw new Error("This sign-in link is not valid");
  await requestTokens({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: saved.verifier });
  return saved.returnTo;
}

/** A valid access token, refreshed when needed. One refresh runs at a time. */
export async function accessToken(): Promise<string | undefined> {
  if (access && access.expiresAt - 30_000 > Date.now()) return access.token;
  const refresh = sessionStorage.getItem(REFRESH);
  if (!refresh) return undefined;
  refreshing ??= requestTokens({ grant_type: "refresh_token", refresh_token: refresh })
    .catch(() => {
      forget();
      return undefined;
    })
    .finally(() => (refreshing = undefined));
  return refreshing;
}

export function forget(): void {
  access = undefined;
  sessionStorage.removeItem(REFRESH);
  changed();
}

export async function signOut(): Promise<void> {
  const token = sessionStorage.getItem(REFRESH);
  if (token) {
    await fetch(`${config.authDomain}/oauth2/revoke`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: config.clientId, token }),
    }).catch(() => {});
  }
  forget();
  const query = new URLSearchParams({ client_id: config.clientId, logout_uri: `${window.location.origin}/` });
  window.location.assign(`${config.authDomain}/logout?${query}`);
}
