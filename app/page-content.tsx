"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  MonitorPlay,
  Smartphone,
  Tv,
  Download,
  Shield,
  Zap,
  RefreshCw,
  ChevronRight,
  Menu,
  X,
  ChevronDown,
  Code2,
  ExternalLink,
  Play,
  Globe,
  Sparkles,
  ArrowRight,
  Activity,
  Star,
  GitFork,
  Tag,
  HardDriveDownload,
  Film,
  ArrowUpRight,
} from "lucide-react";
import Link from "next/link";
import ThemeToggle from "@/components/theme-toggle";
import TiltCard from "@/components/tilt-card";
import ScrollProgress from "@/components/scroll-progress";
import type { RepoStats } from "@/lib/github";
import { useRepoStats, formatCount } from "@/lib/use-repo-stats";

const WATCH_URL = "https://watch.maxstream.top";
const GITHUB_REPO = "https://github.com/TeamMaxStream/MaxStream";
const RELEASES_URL = `${GITHUB_REPO}/releases`;
const LATEST_RELEASE = `${RELEASES_URL}/latest/download`;
const MOBILE_APK_ARM64 = `${LATEST_RELEASE}/maxstream-arm64-v8a.apk`;
const MOBILE_APK_ARM32 = `${LATEST_RELEASE}/maxstream-armeabi-v7a.apk`;
const MOBILE_APK_X86 = `${LATEST_RELEASE}/maxstream-x86_64.apk`;
const TV_APK = `${LATEST_RELEASE}/maxstream-tv.apk`;
const WINDOWS_MSI = `${LATEST_RELEASE}/MaxStream-Desktop.msi`;
const WINDOWS_EXE = `${LATEST_RELEASE}/MaxStream-Dex.exe`;

const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "Screenshots", href: "#screenshots" },
  { label: "Download", href: "#download" },
  { label: "FAQ", href: "#faq" },
];

// One observer for every reveal element instead of one per card, plus a
// safety net: anything not revealed within a few seconds, or stuck below an
// already-failed viewport, is shown regardless.
let revealObserver: IntersectionObserver | null = null;
const pendingReveal = new WeakMap<Element, number>();

function revealNow(el: Element) {
  const timer = pendingReveal.get(el);
  if (timer !== undefined) window.clearTimeout(timer);
  pendingReveal.delete(el);
  el.classList.add("visible");
  revealObserver?.unobserve(el);
}

/** Stagger only once the element is actually near the viewport. */
function queueReveal(el: Element) {
  if (el.classList.contains("visible") || pendingReveal.has(el)) return;
  const delay = Number((el as HTMLElement).dataset.revealDelay || 0);
  if (!delay) return revealNow(el);
  pendingReveal.set(el, window.setTimeout(() => revealNow(el), delay));
}

let revealScrollBound = false;

function bindRevealFallbacks() {
  if (revealScrollBound) return;
  revealScrollBound = true;

  // One measurement pass per frame at most: reading rects on every scroll
  // event is what makes a reveal system feel scratchy.
  let queued = false;
  const sweep = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const pending = document.querySelectorAll(".reveal:not(.visible)");
      if (pending.length === 0) return;
      for (const el of pending) {
        if (el.getBoundingClientRect().top < window.innerHeight * 1.2) {
          queueReveal(el);
        }
      }
    });
  };
  window.addEventListener("scroll", sweep, { passive: true });
  window.addEventListener("resize", sweep);
  window.addEventListener("pageshow", sweep);
}

function getRevealObserver() {
  if (revealObserver) return revealObserver;
  if (typeof IntersectionObserver === "undefined") {
    document.documentElement.classList.add("no-reveal");
    return null;
  }
  bindRevealFallbacks();
  revealObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) queueReveal(entry.target);
      }
    },
    { threshold: 0.05, rootMargin: "0px 0px -40px 0px" },
  );
  return revealObserver;
}

function RevealDiv({
  children,
  className = "",
  delay = 0,
  ...props
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
} & React.HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = getRevealObserver();
    observer?.observe(el);
    return () => {
      observer?.unobserve(el);
      const timer = pendingReveal.get(el);
      if (timer !== undefined) window.clearTimeout(timer);
      pendingReveal.delete(el);
    };
  }, [delay]);

  return (
    <div
      ref={ref}
      data-reveal-delay={delay || undefined}
      className={`reveal ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export default function Home({ stats }: { stats: RepoStats }) {
  const live = useRepoStats(stats);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // One download entry point: the hero, navbar, sidebar and download section
  // all open the same dialog instead of jumping straight to one build.
  const [downloadOpen, setDownloadOpen] = useState(false);

  return (
    <div className="noise-overlay flex min-h-screen flex-col">
      <ScrollProgress />
      <Navbar
        onMenuToggle={() => setSidebarOpen((o) => !o)}
        onDownload={() => setDownloadOpen(true)}
      />
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onDownload={() => {
          setSidebarOpen(false);
          setDownloadOpen(true);
        }}
      />

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="flex-1">
        <Hero stats={live} onDownload={() => setDownloadOpen(true)} />
        <Ticker />
        <Features />
        <Screenshots />
        <DownloadSection
          version={live.version}
          open={downloadOpen}
          onOpenChange={setDownloadOpen}
        />
        <FAQ />
      </main>
      <Footer stats={live} />
    </div>
  );
}

function Navbar({
  onMenuToggle,
  onDownload,
}: {
  onMenuToggle: () => void;
  onDownload: () => void;
}) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 16);
    window.addEventListener("scroll", handler, { passive: true });
    return () => window.removeEventListener("scroll", handler);
  }, []);

  return (
    <nav
      className={`sticky top-0 z-40 border-b transition-colors duration-300 ${
        scrolled
          ? "border-[var(--hair)] bg-background/95"
          : "border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2">
          <button
            onClick={onMenuToggle}
            className="mr-1 rounded-lg p-2 text-muted transition-colors hover:bg-[var(--hair)] hover:text-foreground lg:hidden"
            aria-label="Menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <a href="#" className="group flex items-center gap-2.5">
            <span className="relative">
              <img
                src="/app_icon.png"
                alt=""
                className="h-8 w-8 rounded-lg ring-1 ring-[var(--hair)] transition-transform duration-300 group-hover:scale-105"
              />
            </span>
            <span className="text-[15px] font-semibold tracking-tight">
              MaxStream
            </span>
            <span className="hidden rounded border border-[var(--hair)] px-1.5 py-0.5 font-mono text-[10px] text-muted sm:inline">
              OSS
            </span>
          </a>
        </div>

        <div className="hidden items-center gap-0.5 lg:flex">
          {NAV_LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-[var(--hair)] hover:text-foreground"
            >
              {l.label}
            </a>
          ))}
          <a
            href={WATCH_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-[var(--hair)] hover:text-foreground"
          >
            <Globe className="h-3.5 w-3.5" />
            Watch Online
          </a>
          <Link
            href="/status"
            className="ml-1 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-[var(--hair)] hover:text-foreground"
          >
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping-soft rounded-full bg-emerald-400" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            Status
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            onClick={onDownload}
            className="hidden items-center gap-2 rounded-lg bg-foreground px-3.5 py-2 text-sm font-medium text-background transition-all hover:opacity-90 sm:inline-flex"
          >
            Download
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </nav>
  );
}

function Sidebar({
  open,
  onClose,
  onDownload,
}: {
  open: boolean;
  onClose: () => void;
  onDownload: () => void;
}) {
  return (
    <aside
      aria-hidden={!open}
      className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-[var(--hair)] bg-background transition-transform duration-300 ease-out lg:hidden ${
        open ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <div className="flex h-16 items-center justify-between border-b border-[var(--hair)] px-4">
        <a href="#" className="flex items-center gap-2.5" onClick={onClose}>
          <img src="/app_icon.png" alt="" className="h-8 w-8 rounded-lg" />
          <span className="text-lg font-semibold tracking-tight">MaxStream</span>
        </a>
        <button
          onClick={onClose}
          className="rounded-lg p-2 text-muted hover:bg-[var(--hair)] hover:text-foreground"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3">
        <p className="kicker px-3 py-2">Navigate</p>
        <div className="space-y-0.5">
          {NAV_LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={onClose}
              className="block rounded-lg px-3 py-2.5 text-sm text-muted transition-colors hover:bg-[var(--hair)] hover:text-foreground"
            >
              {l.label}
            </a>
          ))}
        </div>

        <p className="kicker mt-6 px-3 py-2">Resources</p>
        <div className="space-y-0.5">
          <a
            href={WATCH_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted transition-colors hover:bg-[var(--hair)] hover:text-foreground"
          >
            <Globe className="h-4 w-4" /> Watch Online
          </a>
          <a
            href={GITHUB_REPO}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted transition-colors hover:bg-[var(--hair)] hover:text-foreground"
          >
            <Code2 className="h-4 w-4" /> GitHub
          </a>
          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted transition-colors hover:bg-[var(--hair)] hover:text-foreground"
          >
            <ExternalLink className="h-4 w-4" /> Releases
          </a>
          <Link
            href="/status"
            onClick={onClose}
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted transition-colors hover:bg-[var(--hair)] hover:text-foreground"
          >
            <Activity className="h-4 w-4" /> Server Status
          </Link>
        </div>
      </nav>

      <div className="border-t border-[var(--hair)] p-3">
        <button
          onClick={onDownload}
          className="flex w-full items-center justify-between rounded-lg bg-foreground px-4 py-3 text-sm font-medium text-background"
        >
          <span className="flex items-center gap-2">
            <Download className="h-4 w-4" /> Download
          </span>
          <span className="font-mono text-[10px] opacity-60">
            ANDROID · TV · WIN
          </span>
        </button>
      </div>
    </aside>
  );
}

function PhoneShot({
  src,
  alt,
  priority = false,
  height = 1085,
}: {
  src: string;
  alt: string;
  priority?: boolean;
  height?: number;
}) {
  return (
    <div className="relative rounded-[1.65rem] border border-white/10 bg-[#0b0c0e] p-1 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]">
      <div className="absolute left-1/2 top-0 z-10 h-4 w-16 -translate-x-1/2 rounded-b-xl bg-[#0b0c0e]" />
      <div className="overflow-hidden rounded-[1.35rem]">
        <img
          src={src}
          alt={alt}
          width={720}
          height={height}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          className="block h-auto w-full object-cover"
        />
      </div>
    </div>
  );
}

function Hero({ stats, onDownload }: { stats: RepoStats; onDownload: () => void }) {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-70" />
      <div className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,var(--glow),transparent_65%)]" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10 lg:pb-28 lg:pt-24">
        <div className="animate-fade-in-up">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-[var(--hair)] bg-[var(--surface)] py-1 pl-2 pr-3 text-[11px]">
            <span className="rounded-full bg-brand/15 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-brand">
              {stats.version ? `v${stats.version}` : "Latest"}
            </span>
            <span className="text-muted">
              Shared history, TV library, Windows desktop
            </span>
          </div>

          <h1 className="display mt-6 text-[2.7rem] leading-[1.02] sm:text-6xl lg:text-[4.1rem]">
            Every screen.
            <br />
            <span className="text-muted">One </span>
            <span className="gradient-text">library.</span>
          </h1>

          <p className="mt-6 max-w-md text-[15px] leading-relaxed text-muted sm:text-base">
            Stream movies and series on Android, Android TV, and Windows. Sign
            in once and your watchlist, history, and progress follow you. You
            can also watch in your browser at watch.maxstream.top.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              onClick={onDownload}
              className="group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-lg bg-brand px-5 py-3 text-sm font-medium text-white transition-transform hover:-translate-y-0.5"
            >
              <Download className="h-4 w-4" />
              Download MaxStream
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
            <a
              href={WATCH_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--hair-strong)] px-5 py-3 text-sm font-medium text-muted transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              <Globe className="h-4 w-4" />
              Watch Online
            </a>
            <a
              href={GITHUB_REPO}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--hair-strong)] px-5 py-3 text-sm font-medium text-muted transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              <Code2 className="h-4 w-4" />
              View source
            </a>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5" /> Android
            </span>
            <span className="h-3 w-px bg-[var(--hair-strong)]" />
            <span className="inline-flex items-center gap-1.5">
              <Tv className="h-3.5 w-3.5" /> Android TV
            </span>
            <span className="h-3 w-px bg-[var(--hair-strong)]" />
            <span className="inline-flex items-center gap-1.5">
              <MonitorPlay className="h-3.5 w-3.5" /> Windows
            </span>
            <span className="h-3 w-px bg-[var(--hair-strong)]" />
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
              <Shield className="h-3.5 w-3.5" /> Open source · MIT
            </span>
          </div>
        </div>

        {/* Layered 3D screenshot stage */}
        <div className="stage-3d scroll-drift relative mx-auto h-[420px] w-full max-w-[440px] sm:h-[480px] lg:h-[520px]">
          <div className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_50%_45%,rgba(210,10,31,0.22),transparent_62%)]" />
          <div className="absolute left-1/2 top-1/2 h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--hair)] animate-rotate-slow" />
          <div className="absolute left-1/2 top-1/2 h-[460px] w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[var(--hair)]" />

          <div className="absolute left-0 top-24 w-[42%] rotate-[-8deg] opacity-70 sm:w-[190px]">
            <div className="animate-float-slow">
              <PhoneShot
                src="/screenshots/Search_Screen1.jpg"
                alt="Search screen"
                height={1089}
              />
            </div>
          </div>
          <div className="absolute right-0 top-14 w-[42%] rotate-[7deg] opacity-80 sm:w-[190px]">
            <div className="animate-float">
              <PhoneShot
                src="/screenshots/Watchlist_Screen.jpg"
                alt="Watchlist screen"
                height={1087}
              />
            </div>
          </div>
          <div className="absolute left-1/2 top-6 w-[52%] -translate-x-1/2 sm:w-[236px]">
            <div className="animate-float-slow" style={{ animationDelay: "1.2s" }}>
              <PhoneShot
                src="/screenshots/Home_Screen.jpg"
                alt="MaxStream home screen"
                priority
              />
            </div>
          </div>

          <div className="absolute bottom-6 left-0 flex items-center gap-2 rounded-lg border border-[var(--hair)] bg-background/80 px-3 py-2 backdrop-blur-md">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping-soft rounded-full bg-emerald-400" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
              Synced
            </span>
          </div>
          <div className="absolute bottom-16 right-0 flex items-center gap-2 rounded-lg border border-[var(--hair)] bg-background/80 px-3 py-2 backdrop-blur-md">
            <Play className="h-3 w-3 fill-brand text-brand" />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
              Continue
            </span>
          </div>
        </div>
      </div>

      <StatsStrip stats={stats} />
    </section>
  );
}

function StatsStrip({ stats }: { stats: RepoStats }) {
  const items = [
    {
      icon: Tag,
      label: "Latest version",
      value: stats.version ? `v${stats.version}` : "—",
      href: stats.version ? `${RELEASES_URL}/tag/v${stats.version}` : RELEASES_URL,
    },
    {
      icon: HardDriveDownload,
      label: "Downloads",
      value: stats.fetchedAt ? formatCount(stats.downloads) : "—",
      href: RELEASES_URL,
    },
    {
      icon: Star,
      label: "GitHub stars",
      value: stats.fetchedAt ? formatCount(stats.stars) : "—",
      href: `${GITHUB_REPO}/stargazers`,
    },
    {
      icon: GitFork,
      label: "Forks",
      value: stats.fetchedAt ? formatCount(stats.forks) : "—",
      href: `${GITHUB_REPO}/forks`,
    },
  ];

  return (
    <div className="relative border-y border-[var(--hair)]">
      <div className="mx-auto grid max-w-6xl grid-cols-2 divide-x divide-[var(--hair)] px-4 sm:grid-cols-4 sm:px-6">
        {items.map((item, i) => (
          <a
            key={item.label}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`group flex items-baseline justify-between gap-3 px-3 py-5 transition-colors hover:bg-[var(--hair)] sm:px-5 ${
              i === 0 ? "pl-0 sm:pl-0" : ""
            }`}
          >
            <span className="min-w-0">
              <span className="kicker block truncate">{item.label}</span>
              <span className="mt-2 block text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">
                {item.value}
              </span>
            </span>
            <item.icon className="h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-brand" />
          </a>
        ))}
      </div>
    </div>
  );
}

function Ticker() {
  const words = [
    "Multi-server streaming",
    "Shared watchlist",
    "Continue watching",
    "Voice search",
    "Trailer feed",
    "Offline downloads",
    "Android TV",
    "Windows desktop",
  ];
  return (
    <div className="relative overflow-hidden border-b border-[var(--hair)] py-3.5">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-background to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-background to-transparent" />
      <div className="flex w-max animate-marquee items-center">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex items-center">
            {words.map((w) => (
              <span key={`${copy}-${w}`} className="flex items-center">
                <span className="px-6 font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                  {w}
                </span>
                <span className="h-1 w-1 rounded-full bg-brand/60" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const FEATURES = [
  {
    icon: MonitorPlay,
    title: "Multi-server streaming",
    desc: "Switch between servers without restarting playback. Parallel racing picks the fastest healthy source.",
  },
  {
    icon: RefreshCw,
    title: "One library everywhere",
    desc: "Watchlist, history, and continue-watching sync in real time across phone, TV, and Windows — deletions too.",
  },
  {
    icon: MonitorPlay,
    title: "Native Windows app",
    desc: "A proper desktop player with mpv-powered playback, offline downloads, and the same synced library.",
  },
  {
    icon: Tv,
    title: "TV library & history",
    desc: "A D-pad-friendly library with reliable focus rings and one-tap resume on any Android TV device.",
  },
  {
    icon: Film,
    title: "Swipeable trailer feed",
    desc: "A full-screen feed built from what you watch. Swipe up, scrub the bar, tap through to the title.",
  },
  {
    icon: Zap,
    title: "Fast & lightweight",
    desc: "Pre-flight validation and memory-pressure handling keep playback smooth on modest hardware.",
  },
  {
    icon: Sparkles,
    title: "Voice search",
    desc: "Find movies and series hands-free with built-in voice search and smart query parsing.",
  },
  {
    icon: Play,
    title: "Continue watching",
    desc: "Per-episode progress and automatic next-episode playback, synced the moment you pause.",
  },
  {
    icon: Shield,
    title: "Your account, your data",
    desc: "Email or device-code sign-in. Your watchlist, history, and downloads stay private to your profile.",
  },
];

function SectionHead({
  index,
  label,
  title,
  children,
  align = "left",
}: {
  index: string;
  label: string;
  title: React.ReactNode;
  children?: React.ReactNode;
  align?: "left" | "center";
}) {
  return (
    <div
      className={
        align === "center"
          ? "mx-auto max-w-2xl text-center"
          : "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
      }
    >
      <div className={align === "center" ? "" : "max-w-xl"}>
        <div
          className={`flex items-center gap-2.5 ${
            align === "center" ? "justify-center" : ""
          }`}
        >
          <span className="font-mono text-[11px] text-brand">{index}</span>
          <span className="scroll-line h-px w-6 bg-[var(--hair-strong)]" />
          <span className="kicker">{label}</span>
        </div>
        <h2 className="display mt-4 text-3xl sm:text-4xl lg:text-[2.9rem]">
          {title}
        </h2>
      </div>
      {children && (
        <p
          className={`text-sm leading-relaxed text-muted ${
            align === "center" ? "mx-auto mt-4 max-w-lg" : "max-w-xs sm:text-right"
          }`}
        >
          {children}
        </p>
      )}
    </div>
  );
}

function Features() {
  return (
    <section id="features" className="relative">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <RevealDiv>
          <SectionHead
            index="01"
            label="Capabilities"
            title={
              <>
                Built for{" "}
                <span className="text-muted">watching,</span> not configuring.
              </>
            }
          >
            Everything you need to stream, nothing you don&apos;t.
          </SectionHead>
        </RevealDiv>

        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <RevealDiv key={f.title} delay={i * 60}>
              <TiltCard className="panel panel-hover group h-full overflow-hidden rounded-xl p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--hair)] bg-[var(--surface)] text-foreground transition-colors group-hover:border-brand/30 group-hover:text-brand">
                    <f.icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="font-mono text-[10px] tracking-widest text-muted/50">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="mt-5 text-[15px] font-semibold tracking-tight">
                  {f.title}
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">
                  {f.desc}
                </p>
              </TiltCard>
            </RevealDiv>
          ))}
        </div>
      </div>
    </section>
  );
}

const SCREENSHOTS = [
  { src: "/screenshots/Home_Screen.jpg", alt: "Home screen", height: 1085 },
  { src: "/screenshots/Login-Signup_Screen.jpg", alt: "Login & signup", height: 1117 },
  { src: "/screenshots/Search_Screen1.jpg", alt: "Search", height: 1089 },
  { src: "/screenshots/Search_Screen2.jpg", alt: "Search results", height: 1084 },
  { src: "/screenshots/Watchlist_Screen.jpg", alt: "Watchlist", height: 1087 },
  { src: "/screenshots/More_Screen.jpg", alt: "More", height: 1085 },
];

function Screenshots() {
  return (
    <section
      id="screenshots"
      className="relative overflow-hidden border-y border-[var(--hair)] bg-[var(--surface)]"
    >
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-40" />
      <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <RevealDiv>
          <SectionHead
            index="02"
            label="Interface"
            title={
              <>
                Dark, quiet, <span className="text-muted">fast.</span>
              </>
            }
          >
            A compact interface designed for browsing with a remote or a thumb.
          </SectionHead>
        </RevealDiv>

        <div className="mt-12 flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4 scrollbar-hide">
          {SCREENSHOTS.map((s, i) => (
            <RevealDiv
              key={s.src}
              delay={i * 70}
              className="w-[168px] shrink-0 snap-center sm:w-[200px] lg:w-[220px]"
            >
              <div className="group">
                <div className="transition-transform duration-500 group-hover:-translate-y-1.5">
                  <PhoneShot src={s.src} alt={s.alt} height={s.height} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <p className="truncate text-xs text-muted transition-colors group-hover:text-foreground">
                    {s.alt}
                  </p>
                  <span className="font-mono text-[10px] text-muted/50">
                    0{i + 1}
                  </span>
                </div>
              </div>
            </RevealDiv>
          ))}
        </div>
      </div>
    </section>
  );
}

function DeviceRow({
  href,
  title,
  desc,
  icon: Icon,
  recommended = false,
}: {
  href: string;
  title: string;
  desc: string;
  icon: React.ElementType;
  recommended?: boolean;
}) {
  return (
    <a
      href={href}
      className={`group flex items-center gap-3 rounded-lg border p-3 transition-colors ${
        recommended
          ? "border-brand/30 bg-brand/[0.06] hover:border-brand/50"
          : "border-[var(--hair)] bg-[var(--surface)] hover:border-[var(--hair-strong)]"
      }`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${
          recommended ? "bg-brand/12 text-brand" : "border border-[var(--hair)] text-muted"
        }`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[13px] font-medium">{title}</span>
          {recommended && (
            <span className="shrink-0 rounded border border-brand/20 bg-brand/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-brand">
              Recommended
            </span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-muted">
          {desc}
        </span>
      </span>
      <Download className="h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-brand" />
    </a>
  );
}

function DownloadSection({
  version,
  open: dialogOpen,
  onOpenChange: setDialogOpen,
}: {
  version: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const closeDialog = useCallback(() => setDialogOpen(false), [setDialogOpen]);

  useEffect(() => {
    if (!dialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDialog();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [dialogOpen, closeDialog]);

  return (
    <section id="download" className="relative overflow-hidden">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <RevealDiv>
          <div className="panel relative overflow-hidden rounded-2xl">
            <div className="pointer-events-none absolute inset-0 grid-lines opacity-50" />
            <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(210,10,31,0.18),transparent_70%)]" />

            <div className="relative grid gap-10 p-6 sm:p-10 lg:grid-cols-[1.1fr_0.9fr] lg:p-14">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[11px] text-brand">03</span>
                  <span className="h-px w-6 bg-[var(--hair-strong)]" />
                  <span className="kicker">Install</span>
                </div>
                <h2 className="display mt-4 text-3xl sm:text-4xl lg:text-5xl">
                  Get MaxStream
                </h2>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
                  Free for Android phones, Android TV, and Windows. Open-source
                  on GitHub — no accounts required to browse, no ads anywhere.
                </p>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <button
                    onClick={() => setDialogOpen(true)}
                    className="group inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-5 py-3 text-sm font-medium text-white transition-transform hover:-translate-y-0.5"
                  >
                    <Download className="h-4 w-4" />
                    Choose your build
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </button>
                  <a
                    href={RELEASES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg px-2 py-3 text-sm text-muted transition-colors hover:text-foreground"
                  >
                    <Tag className="h-4 w-4" />
                    {version ? `What's new in v${version}` : "Release notes"}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="space-y-2 self-center">
                {[
                  { icon: Smartphone, label: "Android", meta: "APK · 3 ABIs" },
                  { icon: Tv, label: "Android TV", meta: "Universal APK" },
                  { icon: MonitorPlay, label: "Windows", meta: "MSI / EXE" },
                ].map((d) => (
                  <div
                    key={d.label}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--hair)] px-4 py-3"
                  >
                    <span className="flex items-center gap-3 text-sm">
                      <d.icon className="h-4 w-4 text-muted" />
                      {d.label}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                      {d.meta}
                    </span>
                  </div>
                ))}
                <p className="pt-1 text-center font-mono text-[10px] uppercase tracking-wider text-muted/60">
                  {version ? `Current release v${version}` : "Open source · MIT"}
                </p>
              </div>
            </div>
          </div>
        </RevealDiv>
      </div>

      {dialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={closeDialog}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="download-dialog-title"
            className="animate-raise max-h-[88vh] w-full max-w-md overflow-y-auto rounded-xl border border-[var(--hair)] bg-background shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[var(--hair)] px-5 py-4">
              <div>
                <h3 id="download-dialog-title" className="text-base font-semibold">
                  Choose your download
                </h3>
                <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                  {version ? `Release v${version}` : "Latest release"}
                </p>
              </div>
              <button
                onClick={closeDialog}
                aria-label="Close"
                className="-mr-1 rounded-lg p-2 text-muted transition-colors hover:bg-[var(--hair)] hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5 px-5 py-5">
              <div>
                <p className="kicker mb-2.5">Mobile</p>
                <div className="space-y-2">
                  <DeviceRow
                    href={MOBILE_APK_ARM64}
                    title="arm64-v8a"
                    desc="Most phones from 2017 onward"
                    icon={Smartphone}
                    recommended
                  />
                  <DeviceRow
                    href={MOBILE_APK_ARM32}
                    title="armeabi-v7a"
                    desc="Older budget phones"
                    icon={Smartphone}
                  />
                  <DeviceRow
                    href={MOBILE_APK_X86}
                    title="x86_64"
                    desc="Emulators, ChromeOS, Intel devices"
                    icon={Smartphone}
                  />
                </div>
              </div>

              <div className="border-t border-[var(--hair)] pt-4">
                <p className="kicker mb-2.5">TV</p>
                <DeviceRow
                  href={TV_APK}
                  title="Universal"
                  desc="Android TV, Fire TV, Chromecast, Shield"
                  icon={Tv}
                />
              </div>

              <div className="border-t border-[var(--hair)] pt-4">
                <p className="kicker mb-2.5">Windows</p>
                <div className="space-y-2">
                  <DeviceRow
                    href={WINDOWS_MSI}
                    title="Windows 10/11 · 64-bit"
                    desc="MSI installer — best for most PCs"
                    icon={MonitorPlay}
                    recommended
                  />
                  <DeviceRow
                    href={WINDOWS_EXE}
                    title="Windows EXE installer"
                    desc="Single-file setup, same desktop app"
                    icon={MonitorPlay}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

const FAQ_ITEMS = [
  {
    q: "Is MaxStream free?",
    a: "Yes. MaxStream is completely free and open-source. There are no subscriptions, ads, or in-app purchases.",
  },
  {
    q: "What devices are supported?",
    a: "MaxStream runs on Android phones and tablets (Android 5.0+), Android TV devices, and Windows 10/11 PCs (64-bit). iOS is not supported.",
  },
  {
    q: "Does MaxStream have a Windows app?",
    a: "Yes. The native Windows desktop app uses mpv for playback, supports offline downloads, and shares your watchlist and watch history with the mobile and TV apps. Download the MSI installer for most PCs, or the EXE installer for a single-file setup.",
  },
  {
    q: "Do I need an account?",
    a: "You need to sign in (via email or device code) to use cloud sync. Without signing in you can still browse, but your watchlist, watch history, and progress won't sync.",
  },
  {
    q: "How do I install the APK?",
    a: "Download the APK from this page, then open it on your device. You may need to enable 'Install from unknown sources' in your device settings. On Android TV, use the 'Send files to TV' app or a USB drive.",
  },
  {
    q: "Does it work on Fire TV / Fire Stick?",
    a: "Yes. Sideload the TV APK using the Downloader app or ADB. The app is built for Android TV and works on Fire OS devices.",
  },
  {
    q: "How do I update?",
    a: "On Android and Android TV, the app checks GitHub for new releases automatically and prompts you to install updates in-app. The Windows app can also download and install updates itself, or you can run the latest MSI/EXE installer over the existing install.",
  },
];

function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section id="faq" className="relative border-t border-[var(--hair)]">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
          <RevealDiv>
            <div className="lg:sticky lg:top-24">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[11px] text-brand">04</span>
                <span className="h-px w-6 bg-[var(--hair-strong)]" />
                <span className="kicker">Answers</span>
              </div>
              <h2 className="display mt-4 text-3xl sm:text-4xl">
                Frequently
                <br />
                asked <span className="text-muted">questions.</span>
              </h2>
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
                Still stuck? Open an issue on GitHub and we&apos;ll take a look.
              </p>
              <a
                href={`${GITHUB_REPO}/issues`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[var(--hair-strong)] px-4 py-2.5 text-sm text-muted transition-colors hover:border-foreground/30 hover:text-foreground"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open an issue
              </a>
            </div>
          </RevealDiv>

          <div className="border-t border-[var(--hair)]">
            {FAQ_ITEMS.map((item, i) => {
              const isOpen = openIndex === i;
              return (
                <RevealDiv key={i} delay={i * 40}>
                  <div className="border-b border-[var(--hair)]">
                    <button
                      onClick={() => setOpenIndex(isOpen ? null : i)}
                      className="group flex w-full items-center gap-4 py-4 text-left"
                      aria-expanded={isOpen}
                    >
                      <span className="font-mono text-[10px] text-muted/60">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="flex-1 text-sm font-medium sm:text-[15px]">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-muted transition-transform duration-300 ${
                          isOpen ? "rotate-180 text-brand" : ""
                        }`}
                      />
                    </button>
                    <div className={`faq-answer ${isOpen ? "open" : ""}`}>
                      <div>
                        <p className="pb-5 pl-8 pr-6 text-[13px] leading-relaxed text-muted">
                          {item.a}
                        </p>
                      </div>
                    </div>
                  </div>
                </RevealDiv>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer({ stats }: { stats: RepoStats }) {
  const version = stats.version ? `v${stats.version}` : "Latest";
  return (
    <footer className="relative overflow-hidden border-t border-[var(--hair)]">
      <div className="mx-auto max-w-6xl px-4 pb-8 pt-14 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <a href="#" className="flex items-center gap-2.5">
              <img src="/app_icon.png" alt="" className="h-8 w-8 rounded-lg" />
              <span className="text-lg font-semibold tracking-tight">
                MaxStream
              </span>
            </a>
            <p className="mt-3 max-w-xs text-[13px] leading-relaxed text-muted">
              Free, open-source streaming for Android, Android TV, and Windows.
            </p>
            <div className="mt-5 flex gap-2">
              {[
                { href: GITHUB_REPO, icon: Code2, label: "GitHub" },
                { href: RELEASES_URL, icon: Tag, label: "Releases" },
                { href: `${GITHUB_REPO}/issues`, icon: ExternalLink, label: "Issues" },
              ].map((l) => (
                <a
                  key={l.label}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={l.label}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--hair)] text-muted transition-colors hover:border-[var(--hair-strong)] hover:text-foreground"
                >
                  <l.icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          <div>
            <h4 className="kicker">Product</h4>
            <div className="mt-4 space-y-2.5">
              {NAV_LINKS.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  className="block text-[13px] text-muted transition-colors hover:text-foreground"
                >
                  {l.label}
                </a>
              ))}
            </div>
          </div>

          <div>
            <h4 className="kicker">Resources</h4>
            <div className="mt-4 space-y-2.5">
              <a
                href={WATCH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-[13px] text-muted transition-colors hover:text-foreground"
              >
                Watch online
              </a>
              <a
                href={GITHUB_REPO}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-[13px] text-muted transition-colors hover:text-foreground"
              >
                Source code
              </a>
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-[13px] text-muted transition-colors hover:text-foreground"
              >
                Release {version}
              </a>
              <Link
                href="/status"
                className="flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-foreground"
              >
                <Activity className="h-3.5 w-3.5" />
                Server status
              </Link>
              <a
                href={`${GITHUB_REPO}/issues`}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-[13px] text-muted transition-colors hover:text-foreground"
              >
                Report an issue
              </a>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-[var(--hair)] pt-6 sm:flex-row sm:items-center">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
            &copy; {new Date().getFullYear()} MaxStream · MIT License
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-wider text-muted">
            <span className="inline-flex items-center gap-1.5">
              <HardDriveDownload className="h-3.5 w-3.5" />
              {formatCount(stats.downloads)} downloads
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Star className="h-3.5 w-3.5" />
              {formatCount(stats.stars)} stars
            </span>
            <Link
              href="/status"
              className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
            >
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping-soft rounded-full bg-emerald-400" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              Live status
            </Link>
          </div>
        </div>
      </div>

      <div
        aria-hidden
        className="pointer-events-none select-none overflow-hidden px-4 sm:px-6"
      >
        <p className="display scroll-drift-x -mb-4 text-[18vw] leading-none text-foreground/[0.035] sm:-mb-8">
          MAXSTREAM
        </p>
      </div>
    </footer>
  );
}
