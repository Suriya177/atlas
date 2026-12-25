/** Small helpers so each service declares its environment in one place. */
export function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export function optional(name: string, fallback: string): string {
  return process.env[name] || fallback;
}

export function integer(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value)) throw new Error(`${name} must be an integer`);
  return value;
}

export function oneOf<const T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const value = optional(name, fallback);
  if (!(allowed as readonly string[]).includes(value)) {
    throw new Error(`${name} must be one of: ${allowed.join(", ")}`);
  }
  return value as T;
}
