/// <reference types="node" />

import { getHealth } from "@/lib/health";

export const dynamic = "force-dynamic";

/**
 * Same-origin proxy for the client's background refresh, so the browser never
 * talks to the worker directly (avoids CORS stalls) and reuses the server cache.
 */
export async function GET() {
  const data = await getHealth();
  if (!data) {
    return Response.json(
      { error: "Health data unavailable" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
  return Response.json(data, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
