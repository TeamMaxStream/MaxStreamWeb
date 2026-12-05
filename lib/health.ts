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

export interface HealthResult {
  data: HealthData | null;
  /** True when the latest upstream attempt failed and this is an older snapshot. */
  stale: boolean;
  /** Epoch ms of the snapshot's last successful fetch, 0 if none. */
  checkedAt: number;
}

/** Last successful snapshot on this server instance, used if the worker is down. */
let lastGood: HealthData | null = null;
let lastGoodAt = 0;

/** Matches the 120s upstream revalidation window. */
const FRESH_MS = 120_000;

/**
 * The worker probes every provider and can take ~10s when one of them hangs,
 * so anything under that turns a slow-but-working check into a false failure.
 */
const TIMEOUT_MS = 15_000;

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

function snapshot(stale: boolean): HealthResult {
  return { data: lastGood, stale, checkedAt: lastGoodAt };
}

/**
 * Server-side health snapshot, cached for two minutes so a page render and the
 * client's background refresh share one upstream call. Never throws: on failure
 * it serves the last good snapshot marked stale.
 */
export async function getHealthResult(): Promise<HealthResult> {
  // A fresh in-process snapshot is free: no render or API call should wait on
  // the worker when we already answered this question seconds ago.
  if (lastGood && Date.now() - lastGoodAt < FRESH_MS) return snapshot(false);

  try {
    const res = await fetch(HEALTH_ENDPOINT, {
      headers: { Accept: "application/json" },
      next: { revalidate: 120 },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`health -> HTTP ${res.status}`);
    const json: unknown = await res.json();
    if (!isHealthData(json)) throw new Error("health -> unexpected payload");
    lastGood = json;
    lastGoodAt = Date.now();
    return snapshot(false);
  } catch {
    return snapshot(true);
  }
}

export async function getHealth(): Promise<HealthData | null> {
  return (await getHealthResult()).data;
}
