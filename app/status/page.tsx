import type { Metadata } from "next";
import { getHealth } from "@/lib/health";
import StatusContent from "./status-content";

// Rendered per request (like the home page) so the HTML always carries the
// latest snapshot; lib/health caches the upstream call for two minutes, so
// this is a cache lookup rather than a worker round-trip.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Server Status — MaxStream",
  description:
    "Real-time health of every MaxStream streaming server and extractor, refreshed automatically.",
  alternates: { canonical: "/status" },
};

export default async function StatusPage() {
  // Fetched on the server so the first paint already contains real data instead
  // of empty skeletons waiting on a cross-origin request from the browser.
  const initial = await getHealth();
  return <StatusContent initial={initial} />;
}
