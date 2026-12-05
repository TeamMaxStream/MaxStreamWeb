"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  ArrowLeft,
  RefreshCw,
  Activity,
  Server,
  Cpu,
  CheckCircle2,
  XCircle,
  Search,
  Gauge,
  Terminal,
} from "lucide-react";
import Link from "next/link";
import ThemeToggle from "@/components/theme-toggle";
import TiltCard from "@/components/tilt-card";
import ScrollProgress from "@/components/scroll-progress";
import type { HealthData, HealthProvider } from "@/lib/health";

const REFRESH_SECONDS = 300;

function formatClock(initial: string | undefined) {
  if (!initial) return "—";
  try {
    return new Date(initial).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "—";
  }
}

function statusTone(healthy: number, total: number) {
  if (total === 0) return { label: "Connecting", color: "text-muted", dot: "bg-muted" };
  if (healthy === total)
    return {
      label: "All systems operational",
      color: "text-emerald-400",
      dot: "bg-emerald-400",
    };
  if (healthy === 0)
    return { label: "Major outage", color: "text-red-400", dot: "bg-red-500" };
  return {
    label: "Partial degradation",
    color: "text-amber-400",
    dot: "bg-amber-400",
  };
}

export default function StatusContent({
  initial,
}: {
  initial: HealthData | null;
}) {
  const [data, setData] = useState<HealthData | null>(initial);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [activeTab, setActiveTab] = useState<"servers" | "extractors">("servers");
  const [filter, setFilter] = useState<"all" | "healthy" | "unhealthy">("all");
  const [search, setSearch] = useState("");
  const [countdown, setCountdown] = useState(REFRESH_SECONDS);
  const inFlight = useRef(false);
  const hasData = useRef(Boolean(initial));
  const retryTimer = useRef<number | null>(null);

  const fetchHealth = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    try {
      // Same-origin proxy: no CORS handshake with the worker and the server's
      // cache absorbs bursts of visitors.
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const json = (await res.json()) as HealthData;
      setData(json);
      hasData.current = true;
      // The route still returns a snapshot when the worker is slow, flagged so
      // the UI can say the numbers aren't live rather than pretending all is well.
      setStale(res.headers.get("x-health-stale") === "1");
      setError(null);
      setCountdown(REFRESH_SECONDS);
      if (retryTimer.current !== null) {
        window.clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
    } catch {
      // Never surface a raw gateway code: a slow upstream is not a broken site.
      // With a snapshot on screen this is just a quiet staleness note; only a
      // cold page shows a banner, and it retries on its own.
      setStale(true);
      if (!hasData.current) {
        setError("Live status check is unavailable right now. Retrying shortly.");
        if (retryTimer.current === null) {
          retryTimer.current = window.setTimeout(() => {
            retryTimer.current = null;
            fetchHealth();
          }, 15_000);
        }
      }
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  // Don't leave a pending retry behind when the page unmounts.
  useEffect(() => {
    return () => {
      if (retryTimer.current !== null) window.clearTimeout(retryTimer.current);
    };
  }, []);

  // The server already supplied a snapshot; only a cold client needs to fetch.
  useEffect(() => {
    if (!initial) fetchHealth();
  }, [initial, fetchHealth]);

  useEffect(() => {
    const interval = setInterval(fetchHealth, REFRESH_SECONDS * 1000);
    return () => clearInterval(interval);
  }, [fetchHealth]);

  useEffect(() => {
    if (!data) return;
    const timer = setInterval(() => {
      setCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [data]);

  const matches = (p: HealthProvider) => {
    if (filter === "healthy" && !p.healthy) return false;
    if (filter === "unhealthy" && p.healthy) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) || p.domain.toLowerCase().includes(q)
      );
    }
    return true;
  };

  const items = activeTab === "servers" ? data?.servers : data?.extractors;
  const filteredItems = items?.filter(matches) ?? [];
  const allExtractors = data?.extractors?.filter(matches) ?? [];

  const extractorGroups = data?.extractors
    ? {
        webview: data.extractors.filter((e) => e.kind === "webview"),
        api: data.extractors.filter((e) => e.kind === "api"),
        native: data.extractors.filter((e) => e.kind === "native"),
      }
    : null;

  const serversHealthy = data?.summary?.servers?.healthy ?? 0;
  const serversTotal = data?.summary?.servers?.total ?? 0;
  const extractorsHealthy = data?.summary?.extractors?.healthy ?? 0;
  const extractorsTotal = data?.summary?.extractors?.total ?? 0;
  const totalHealthy = serversHealthy + extractorsHealthy;
  const totalProviders = serversTotal + extractorsTotal;
  const tone = statusTone(totalHealthy, totalProviders);

  const healthyResponses = [...(data?.servers ?? []), ...(data?.extractors ?? [])]
    .filter((p) => p.healthy && p.responseMs > 0)
    .map((p) => p.responseMs);
  const avgLatency = healthyResponses.length
    ? Math.round(
        healthyResponses.reduce((a, b) => a + b, 0) / healthyResponses.length,
      )
    : 0;
  const maxLatency = Math.max(400, ...healthyResponses);

  const clock = formatClock(data?.timestamp);

  return (
    <div className="noise-overlay relative min-h-screen overflow-x-hidden">
      <ScrollProgress />
      <header className="sticky top-0 z-40 border-b border-[var(--hair)] bg-background/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-lg py-2 pr-1 text-sm text-muted transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Home</span>
            </Link>
            <span className="h-5 w-px bg-[var(--hair-strong)]" />
            <div className="flex items-center gap-2">
              <img src="/app_icon.png" alt="" className="h-6 w-6 rounded-md" />
              <span className="text-sm font-semibold tracking-tight">
                MaxStream
              </span>
              <span className="rounded border border-[var(--hair)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                Status
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              suppressHydrationWarning
              className="hidden items-center gap-2 rounded-lg border border-[var(--hair)] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted md:inline-flex"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${tone.dot} ${
                  totalProviders > 0 ? "animate-pulse" : ""
                }`}
              />
              {data ? `Updated ${clock}` : "Connecting"}
            </span>
            <ThemeToggle />
            <button
              onClick={fetchHealth}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--hair-strong)] px-3 py-2 text-sm text-muted transition-colors hover:border-foreground/30 hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_35%_0%,var(--glow),transparent_65%)]" />

        {/* Hero */}
        <section className="relative grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
          <div className="animate-fade-in-up">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2 w-2">
                {totalProviders > 0 && (
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping-soft rounded-full ${tone.dot}`}
                  />
                )}
                <span className={`relative inline-flex h-2 w-2 rounded-full ${tone.dot}`} />
              </span>
              <span className="kicker">System status</span>
              <span className="h-px w-8 bg-[var(--hair-strong)]" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted/70">
                Live
              </span>
            </div>

            <h1 className="display mt-5 text-4xl sm:text-5xl lg:text-[3.5rem]">
              {data ? (
                <>
                  {tone.label.split(" ").slice(0, -1).join(" ")}{" "}
                  <span
                    className={
                      totalHealthy === totalProviders && totalProviders > 0
                        ? "gradient-text"
                        : tone.color
                    }
                  >
                    {tone.label.split(" ").slice(-1)}
                  </span>
                </>
              ) : (
                <>
                  Checking <span className="gradient-text">systems</span>
                </>
              )}
            </h1>

            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
              Live health of every streaming server and extractor. Results are
              cached for five minutes and refresh automatically.
            </p>
          </div>

          {/* Terminal readout */}
          <div className="panel animate-fade-in-up rounded-xl p-4 font-mono text-[11px] leading-relaxed">
            <div className="mb-3 flex items-center gap-1.5 border-b border-[var(--hair)] pb-3">
              <span className="h-2 w-2 rounded-full bg-red-500/70" />
              <span className="h-2 w-2 rounded-full bg-amber-400/70" />
              <span className="h-2 w-2 rounded-full bg-emerald-400/70" />
              <span className="ml-2 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted">
                <Terminal className="h-3 w-3" /> health --watch
              </span>
            </div>
            <dl className="space-y-1.5">
              {[
                ["servers", `${serversHealthy}/${serversTotal} healthy`],
                ["extractors", `${extractorsHealthy}/${extractorsTotal} healthy`],
                ["avg latency", avgLatency ? `${avgLatency}ms` : "—"],
                ["next check", `${countdown}s`],
              ].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted">{k}</dt>
                  <dd className="tabular-nums text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 flex items-center gap-1.5 border-t border-[var(--hair)] pt-3 text-[10px] text-muted">
              <span className="text-brand">$</span>
              <span className="inline-block h-3 w-1.5 animate-pulse bg-foreground/40" />
            </p>
          </div>
        </section>

        {/* Summary tiles */}
        <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: "Servers",
              value: `${serversHealthy}/${serversTotal}`,
              note: "Streaming origins",
              icon: Server,
            },
            {
              label: "Extractors",
              value: `${extractorsHealthy}/${extractorsTotal}`,
              note: "Source resolvers",
              icon: Cpu,
            },
            {
              label: "Healthy",
              value: String(totalHealthy),
              note: "Passing checks",
              icon: CheckCircle2,
            },
            {
              label: "Unhealthy",
              value: String(Math.max(0, totalProviders - totalHealthy)),
              note: "Needs attention",
              icon: XCircle,
            },
          ].map((card) => (
            <TiltCard
              key={card.label}
              maxTilt={3}
              className="panel panel-hover rounded-xl p-4"
            >
              <div className="flex items-center justify-between">
                <span className="kicker">{card.label}</span>
                <card.icon className="h-3.5 w-3.5 text-muted" />
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight">
                {card.value}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">{card.note}</p>
            </TiltCard>
          ))}
        </div>

        {/* Controls */}
        <div className="mt-10 flex flex-col gap-3 border-b border-[var(--hair)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--hair)] bg-[var(--surface)] p-1">
            {(["servers", "extractors"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setActiveTab(tab);
                  setFilter("all");
                  setSearch("");
                }}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-[13px] capitalize transition-colors ${
                  activeTab === tab
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {tab}
                <span className="font-mono text-[10px] opacity-60">
                  {tab === "servers" ? serversTotal : extractorsTotal}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                placeholder="Search providers…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-[var(--hair)] bg-[var(--surface)] py-2 pl-9 pr-3 text-[13px] text-foreground placeholder:text-muted focus:border-[var(--hair-strong)] focus:outline-none sm:w-56"
              />
            </div>
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--hair)] bg-[var(--surface)] p-1">
              {(["all", "healthy", "unhealthy"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`rounded-md px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                    filter === f
                      ? "bg-foreground/10 text-foreground"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {f === "all" ? "All" : f === "healthy" ? "Online" : "Offline"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {stale && data && !error && (
          <div className="mt-5 flex items-center gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-4 py-2.5 text-[12px] text-amber-400">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
            Showing the last successful check{data.timestamp ? ` from ${new Date(data.timestamp).toLocaleTimeString()}` : ""} — the live probe is temporarily slow.
          </div>
        )}

        {error && (
          <div className="mt-5 flex flex-col items-center gap-3 rounded-lg border border-red-500/25 bg-red-500/[0.06] p-4 text-center text-[13px] text-red-400 sm:flex-row sm:justify-between sm:text-left">
            <span>
              {error}
              {data && " Showing the last successful check."}
            </span>
            <button
              onClick={fetchHealth}
              disabled={loading}
              className="shrink-0 rounded-md border border-red-500/30 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors hover:bg-red-500/10 disabled:opacity-50"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !data && <ProviderSkeleton />}

        {!loading && !data && !error && (
          <div className="mt-8 rounded-lg border border-dashed border-[var(--hair-strong)] p-10 text-center text-sm text-muted">
            No status data available yet.
          </div>
        )}

        {data && activeTab === "servers" && (
          <div className="mt-6">
            <GroupHeader
              label="Streaming servers"
              healthy={filteredItems.filter((p) => p.healthy).length}
              total={filteredItems.length}
            />
            <div className="space-y-1.5">
              {filteredItems.map((p, i) => (
                <ProviderRow
                  key={`${p.domain}-${i}`}
                  provider={p}
                  maxLatency={maxLatency}
                />
              ))}
            </div>
            {filteredItems.length === 0 && <EmptyState />}
          </div>
        )}

        {data && activeTab === "extractors" && extractorGroups && (
          <div className="mt-6 space-y-8">
            {(
              [
                { key: "webview", label: "WebView-based", items: extractorGroups.webview },
                { key: "api", label: "API / Worker", items: extractorGroups.api },
                { key: "native", label: "Native / HTTP", items: extractorGroups.native },
              ] as const
            ).map((group) => {
              const visible = group.items.filter(matches);
              if (group.items.length === 0) return null;
              return (
                <div key={group.key}>
                  <GroupHeader
                    label={group.label}
                    healthy={visible.filter((e) => e.healthy).length}
                    total={visible.length}
                  />
                  <div className="space-y-1.5">
                    {visible.map((p, i) => (
                      <ProviderRow
                        key={`${group.key}-${p.domain}-${i}`}
                        provider={p}
                        maxLatency={maxLatency}
                      />
                    ))}
                    {visible.length === 0 && (
                      <p className="rounded-lg border border-dashed border-[var(--hair)] p-5 text-center text-xs text-muted">
                        Nothing in this group matches your filters.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
            {allExtractors.length === 0 && <EmptyState />}
          </div>
        )}

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[var(--hair)] pt-5 text-[10px] text-muted sm:flex-row">
          <span
            suppressHydrationWarning
            className="font-mono uppercase tracking-wider"
          >
            {data?.timestamp
              ? `Last check ${new Date(data.timestamp).toLocaleString()}`
              : "Waiting for the first check"}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider">
            <Gauge className="h-3.5 w-3.5" />
            Auto-refresh every 5 minutes
          </span>
        </div>
      </main>
    </div>
  );
}

function GroupHeader({
  label,
  healthy,
  total,
}: {
  label: string;
  healthy: number;
  total: number;
}) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <h2 className="text-[13px] font-medium">{label}</h2>
      <span className="rounded border border-[var(--hair)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted">
        {healthy}/{total} online
      </span>
      <span className="h-px flex-1 bg-[var(--hair)]" />
    </div>
  );
}

function EmptyState() {
  return (
    <p className="rounded-lg border border-dashed border-[var(--hair-strong)] p-8 text-center text-sm text-muted">
      No providers match your search.
    </p>
  );
}

function ProviderRow({
  provider,
  maxLatency,
}: {
  provider: HealthProvider;
  maxLatency: number;
}) {
  const isHealthy = provider.healthy;
  const isUnknown = provider.status === 0 && !provider.error;
  const pct = isHealthy
    ? Math.min(100, Math.max(8, (provider.responseMs / maxLatency) * 100))
    : 0;

  return (
    <div className="panel panel-hover group flex flex-col gap-3 rounded-lg px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="relative flex h-2 w-2 shrink-0">
          {isHealthy && (
            <span className="absolute inline-flex h-full w-full animate-ping-soft rounded-full bg-emerald-400" />
          )}
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${
              isHealthy
                ? "bg-emerald-400"
                : isUnknown
                ? "bg-amber-400"
                : "bg-red-500"
            }`}
          />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-[13px] font-medium">{provider.name}</p>
            {provider.kind && (
              <span className="shrink-0 rounded border border-[var(--hair)] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted">
                {provider.kind}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate font-mono text-[10px] text-muted/80">
            {provider.domain}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="hidden w-28 items-center gap-2 sm:flex">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--hair)]">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                isHealthy ? "bg-emerald-400/70" : "bg-transparent"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="w-11 shrink-0 text-right font-mono text-[10px] tabular-nums text-muted">
            {isHealthy ? `${provider.responseMs}ms` : "—"}
          </span>
        </div>

        <span
          className={`shrink-0 rounded border px-2 py-1 font-mono text-[9px] uppercase tracking-wider ${
            isHealthy
              ? "border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-400"
              : isUnknown
              ? "border-amber-500/25 bg-amber-500/[0.08] text-amber-400"
              : "border-red-500/25 bg-red-500/[0.08] text-red-400"
          }`}
        >
          {isHealthy
            ? "Operational"
            : isUnknown
            ? "Unknown"
            : provider.error
            ? "Error"
            : `HTTP ${provider.status}`}
        </span>
      </div>
    </div>
  );
}

function ProviderSkeleton() {
  return (
    <div className="mt-6 space-y-3">
      <div className="skeleton h-4 w-40 rounded" />
      <div className="space-y-1.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-4 rounded-lg border border-[var(--hair)] px-4 py-4"
          >
            <div className="skeleton h-2 w-2 rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-3 w-1/3 rounded" />
              <div className="skeleton h-2.5 w-1/2 rounded" />
            </div>
            <div className="skeleton hidden h-1 w-28 rounded-full sm:block" />
            <div className="skeleton h-5 w-20 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Streamed while the server fetches health, and used by loading.tsx. */
export function StatusSkeleton() {
  return (
    <div className="noise-overlay relative min-h-screen overflow-x-hidden">
      <ScrollProgress />
      <header className="border-b border-[var(--hair)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-lg py-2 pr-1 text-sm text-muted transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Home</span>
            </Link>
            <span className="h-5 w-px bg-[var(--hair-strong)]" />
            <div className="flex items-center gap-2">
              <img src="/app_icon.png" alt="" className="h-6 w-6 rounded-md" />
              <span className="text-sm font-semibold tracking-tight">MaxStream</span>
              <span className="rounded border border-[var(--hair)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                Status
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--hair)] px-3 py-2 text-sm text-muted">
              <Activity className="h-4 w-4 animate-pulse" />
              <span className="hidden font-mono text-[10px] uppercase tracking-wider sm:inline">
                Connecting
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
        <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
          <div>
            <div className="skeleton h-3 w-40 rounded" />
            <div className="skeleton mt-5 h-12 w-4/5 rounded-lg sm:h-14" />
            <div className="skeleton mt-4 h-3 w-full max-w-md rounded" />
          </div>
          <div className="panel h-[168px] rounded-xl" />
        </div>
        <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="panel h-[104px] rounded-xl" />
          ))}
        </div>
        <ProviderSkeleton />
      </main>
    </div>
  );
}
