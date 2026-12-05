import { getHealthResult } from "@/lib/health";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Same-origin proxy for the client's background refresh, so the browser never
 * talks to the worker directly (avoids CORS stalls) and reuses the server cache.
 *
 * A slow upstream must not look like a broken site: if we have any snapshot we
 * return 200 and flag it stale via a header. 502 is reserved for "we have never
 * managed to reach the worker", and even then 503 (unavailable) is the honest
 * status rather than blaming the gateway.
 */
export async function GET() {
  const { data, stale, checkedAt } = await getHealthResult();

  if (!data) {
    return Response.json(
      { error: "Health data unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return Response.json(data, {
    headers: {
      "Cache-Control": stale
        ? "no-store"
        : "public, s-maxage=60, stale-while-revalidate=300",
      "X-Health-Stale": stale ? "1" : "0",
      "X-Health-Checked-At": String(checkedAt),
    },
  });
}
