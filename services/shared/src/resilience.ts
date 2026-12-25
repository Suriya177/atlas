import { ApiError } from "./errors.js";

/** Caps concurrent work against one dependency. Callers over the limit get 503. */
export class Limiter {
  private active = 0;
  constructor(private readonly max: number) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) throw new ApiError(503, "overloaded", "Too many requests in progress; retry shortly");
    this.active++;
    try {
      return await work();
    } finally {
      this.active--;
    }
  }
}

/** For idempotent operations only: at most two retries, with jitter. */
export async function retry<T>(work: () => Promise<T>, retries = 2, baseMs = 100): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= retries) throw error;
      await new Promise((resolve) => setTimeout(resolve, baseMs * 2 ** attempt * (0.5 + Math.random())));
    }
  }
}

/** Runs `work` repeatedly until the signal aborts, pausing when there was nothing to do. */
export async function loop(
  signal: AbortSignal,
  idleMs: number,
  work: () => Promise<boolean>,
  onError: (error: unknown) => void,
): Promise<void> {
  while (!signal.aborted) {
    let busy = false;
    try {
      busy = await work();
    } catch (error) {
      if (!signal.aborted) onError(error);
    }
    if (!busy && !signal.aborted) {
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          signal.removeEventListener("abort", done);
          resolve();
        };
        const timer = setTimeout(done, idleMs);
        signal.addEventListener("abort", done);
      });
    }
  }
}
