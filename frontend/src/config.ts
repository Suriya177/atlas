/** Read at start-up, so one build works in every environment. */
export interface Config {
  apiBaseUrl: string;
  authDomain: string;
  clientId: string;
}

export let config: Config;

export async function loadConfig(): Promise<void> {
  const response = await fetch("/config.json", { cache: "no-store" });
  if (!response.ok) throw new Error("config.json is missing");
  config = (await response.json()) as Config;
}
