import type { Metadata } from "next";
import { Suspense } from "react";
import { getHealth } from "@/lib/health";
import StatusContent, { StatusSkeleton } from "./status-content";

// Rendered per request so the HTML always carries the latest snapshot; the
// shell is streamed first and the data fills in behind it.
export const dynamic = "force-dynamic";

// The health worker probes every provider and can take ~10s when one hangs;
// allow the streamed render to finish instead of being cut off mid-response.
export const maxDuration = 30;

export const metadata: Metadata = {
  title: "Server Status — MaxStream",
  description:
    "Real-time health of every MaxStream streaming server and extractor, refreshed automatically.",
  alternates: { canonical: "/status" },
};

async function HealthData() {
  // lib/health never throws: on failure it serves the last good snapshot (or
  // null, and the client retries), so this can't hold the page hostage.
  const initial = await getHealth();
  return <StatusContent initial={initial} />;
}

export default function StatusPage() {
  return (
    <Suspense fallback={<StatusSkeleton />}>
      <HealthData />
    </Suspense>
  );
}
