import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { isSignedIn, signIn, subscribe } from "./auth";

export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<Error>();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    setError(undefined);
    load().then(
      (value) => current && setData(value),
      (e: Error) => current && setError(e),
    );
    return () => {
      current = false;
    };
    // The caller lists what the request depends on.
  }, [...deps, version]);

  return { data, error, setData, reload: useCallback(() => setVersion((v) => v + 1), []) };
}

export const useSignedIn = () => useSyncExternalStore(subscribe, isSignedIn);

export function RequireSignIn({ children }: { children: ReactNode }) {
  if (useSignedIn()) return children;
  return (
    <section className="card center">
      <h1>Sign in to continue</h1>
      <p>Your cart is kept while you sign in.</p>
      <button onClick={() => void signIn()}>Sign in</button>
    </section>
  );
}

export function Status({ error, loading }: { error?: Error; loading?: boolean }) {
  if (error) return <p className="notice error" role="alert">{error.message}</p>;
  return loading ? <p className="muted">Loading…</p> : null;
}
