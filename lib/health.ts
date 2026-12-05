/// <reference types="node" />

const HEALTH_ENDPOINT =
  process.env.HEALTH_ENDPOINT ||
  "https://maxstream-extractor.maxstream123.workers.dev/health";

export interface HealthProvider {
  name: string;
  domain: string;
  type: string;
  kind?: string;
  healthy: boolean;
  status: number;
  responseMs: number;
  error?: string;
}

export interface HealthData {
  timestamp: string;
  servers: HealthProvider[];
  extractors: HealthProvider[];
  summary: {
    servers: { total: number; healthy: number; unhealthy: number };
    extractors: { total: number; healthy: number; unhealthy: number };
  };
}

/** Last successful snapshot on this server instance, used if the worker is down. */
let lastGood: HealthData | null = null;
let lastGoodAt = 0;

/** Matches the 120s upstream revalidation window. */
const FRESH_MS = 120_000;

function isHealthData(value: unknown): value is HealthData {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return (
    Array.isArray(data.servers) &&
    Array.isArray(data.extractors) &&
    typeof data.summary === "object" &&
    data.summary !== null
  );
}

/**
 * Server-side health snapshot. Cached for two minutes so a page render and the
 * client's background refresh share one upstream call, and never throws: on
 * failure it serves the last good snapshot (or null so the client can retry).
 */
export async function getHealth(): Promise<HealthData | null> {
  // A fresh in-process snapshot is free: no render or API call should wait on
  // the worker when we already answered this question seconds ago.
  if (lastGood && Date.now() - lastGoodAt < FRESH_MS) return lastGood;

  try {
    const res = await fetch(HEALTH_ENDPOINT, {
      headers: { Accept: "application/json" },
      next: { revalidate: 120 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`health -> HTTP ${res.status}`);
    const json: unknown = await res.json();
    if (!isHealthData(json)) throw new Error("health -> unexpected payload");
    lastGood = json;
    lastGoodAt = Date.now();
    return json;
  } catch {
    return lastGood;
  }
}
