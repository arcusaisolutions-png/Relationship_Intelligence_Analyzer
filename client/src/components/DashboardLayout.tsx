import { useAuth } from "@/_core/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getLoginUrl } from "@/const";
import { BellRing, ChevronLeft, ChevronRight, LogOut, Menu, Shield, Sparkles } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { DashboardLayoutSkeleton } from "./DashboardLayoutSkeleton";

export type DashboardNavItem = {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  path: string;
  badge?: string;
};

const COLLAPSE_KEY = "true-intent-sidebar-collapsed";

type DashboardLayoutProps = {
  children: ReactNode;
  navItems: readonly DashboardNavItem[];
  title?: string;
  eyebrow?: string;
};

export default function DashboardLayout({
  children,
  navItems,
  title = "True Intent Analyzer",
  eyebrow = "Conversation Intelligence Grid",
}: DashboardLayoutProps) {
  const { loading, user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const [isCollapsed, setIsCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(COLLAPSE_KEY) === "true";
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.innerWidth >= 1024;
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(COLLAPSE_KEY, String(isCollapsed));
    }
  }, [isCollapsed]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const syncViewport = () => {
      const desktop = window.innerWidth >= 1024;
      setIsDesktop(desktop);
      if (desktop) {
        setMobileOpen(false);
      }
    };

    syncViewport();
    window.addEventListener("resize", syncViewport);
    return () => window.removeEventListener("resize", syncViewport);
  }, []);

  const activeItem = useMemo(() => navItems.find(item => item.path === location) ?? navItems[0], [location, navItems]);

  if (loading) {
    return <DashboardLayoutSkeleton />;
  }

  if (!user) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_top,#0c2744_0%,#07111d_40%,#030711_100%)] px-6 py-12 text-white">
        <div className="absolute inset-0 bg-[linear-gradient(120deg,rgba(29,78,216,0.1),transparent_35%,rgba(16,185,129,0.08))]" />
        <div className="absolute inset-0 opacity-40 [background-image:linear-gradient(rgba(90,145,255,0.12)_1px,transparent_1px),linear-gradient(90deg,rgba(90,145,255,0.12)_1px,transparent_1px)] [background-size:42px_42px]" />
        <div className="relative z-10 w-full max-w-xl rounded-[28px] border border-cyan-400/20 bg-slate-950/70 p-10 shadow-[0_0_120px_rgba(34,211,238,0.12)] backdrop-blur-2xl">
          <Badge className="mb-5 border border-cyan-400/20 bg-cyan-500/10 px-3 py-1 text-[11px] uppercase tracking-[0.32em] text-cyan-200">
            Secure Access Required
          </Badge>
          <div className="space-y-4">
            <h1 className="font-mono text-3xl uppercase tracking-[0.16em] text-white sm:text-4xl">
              Enter the operations console
            </h1>
            <p className="max-w-lg text-sm leading-7 text-slate-300 sm:text-base">
              Authenticate to open the protected intelligence workspace for transcript forensics,
              deception screening, behavioral timelines, and dossier generation.
            </p>
          </div>
          <div className="mt-8 grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-200 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-cyan-200">Mode</p>
              <p className="mt-2 text-lg text-white">Restricted</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-emerald-200">Engine</p>
              <p className="mt-2 text-lg text-white">Live Analysis</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-fuchsia-200">Output</p>
              <p className="mt-2 text-lg text-white">Intel Dossier</p>
            </div>
          </div>
          <Button
            onClick={() => {
              window.location.href = getLoginUrl();
            }}
            size="lg"
            className="mt-8 h-12 w-full rounded-2xl bg-cyan-400 text-slate-950 shadow-[0_0_40px_rgba(34,211,238,0.35)] transition-all hover:bg-cyan-300 hover:shadow-[0_0_50px_rgba(34,211,238,0.45)]"
          >
            Authenticate and enter
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top,rgba(34,211,238,0.08),transparent_20%),linear-gradient(180deg,#030711_0%,#07101d_35%,#020617_100%)] text-white">
      <div className="absolute inset-0 opacity-35 [background-image:linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] [background-size:32px_32px]" />

      {mobileOpen && !isDesktop ? (
        <button
          className="fixed inset-0 z-30 bg-slate-950/70 backdrop-blur-sm lg:hidden"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className="fixed inset-y-0 left-0 z-40 border-r border-cyan-400/12 bg-[linear-gradient(180deg,rgba(6,13,26,0.96),rgba(3,7,18,0.92))] px-4 py-4 shadow-[0_0_120px_rgba(8,145,178,0.08)] backdrop-blur-2xl transition-transform duration-300"
        style={{
          width: isDesktop ? (isCollapsed ? 88 : 288) : "84vw",
          maxWidth: isDesktop ? "none" : 300,
          transform: isDesktop ? "translateX(0)" : mobileOpen ? "translateX(0)" : "translateX(-100%)",
        }}
      >
        <div className="flex h-full flex-col gap-4">
          <div className="rounded-[24px] border border-white/10 bg-white/5 p-3">
            <div className="flex items-start gap-3">
              <button
                onClick={() => setIsCollapsed(current => !current)}
                className="h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-black/20 text-cyan-100 transition hover:bg-white/10"
                style={{ display: isDesktop ? "inline-flex" : "none" }}
                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
              <div className="min-w-0 flex-1">
                <Badge className="border border-cyan-400/15 bg-cyan-500/10 text-[10px] uppercase tracking-[0.3em] text-cyan-200">
                  {eyebrow}
                </Badge>
                {!isCollapsed ? (
                  <>
                    <p className="mt-2 font-mono text-sm uppercase tracking-[0.14em] text-white">{title}</p>
                    <p className="mt-1 text-[10px] leading-4 text-slate-500">
                      Deception screening and dossier generation.
                    </p>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div
            className="rounded-[22px] border border-cyan-400/12 bg-[linear-gradient(180deg,rgba(17,24,39,0.82),rgba(7,12,24,0.62))] px-3 py-2.5 shadow-[0_0_80px_rgba(8,145,178,0.08)]"
            style={{ display: isCollapsed ? "none" : "block" }}
          >
            <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-cyan-300/20 bg-cyan-400/10 text-cyan-200">
                  <Shield className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-cyan-200">Threat lattice</p>
                  <p className="text-[11px] text-slate-400">Active signal monitoring</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-emerald-200">
                  Realtime on
                </div>
                <div className="rounded-full border border-fuchsia-400/20 bg-fuchsia-500/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-fuchsia-200">
                  Dossiers ready
                </div>
              </div>
            </div>
          </div>

          <nav className="flex-1 space-y-1 overflow-auto pr-1">
            {navItems.map(item => {
              const isActive = location === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => {
                    setLocation(item.path);
                    setMobileOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-[18px] border px-2.5 py-2 text-left transition-all ${
                    isActive
                      ? "border-cyan-300/25 bg-cyan-400/10 text-white shadow-[0_0_35px_rgba(6,182,212,0.12)]"
                      : "border-transparent bg-white/[0.03] text-slate-300 hover:border-cyan-400/10 hover:bg-white/8 hover:text-white"
                  }`}
                >
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border ${isActive ? "border-cyan-300/20 bg-cyan-400/12 text-cyan-100" : "border-white/10 bg-black/20 text-slate-400"}`}>

                    <item.icon className="h-4 w-4" />
                  </div>
                  {!isCollapsed ? (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium leading-tight">{item.label}</p>
                      <p className="mt-0.5 truncate text-[10px] uppercase tracking-[0.2em] text-slate-500">
                        {item.badge ?? "Module"}
                      </p>
                    </div>
                  ) : null}
                  {!isCollapsed ? <ChevronRight className="h-4 w-4 text-slate-500" /> : null}
                </button>
              );
            })}
          </nav>

          <div className="rounded-[22px] border border-white/10 bg-white/5 p-3">
            <div className="flex items-center gap-3">
              <Avatar className="h-11 w-11 border border-cyan-300/20 bg-cyan-400/10">
                <AvatarFallback className="bg-transparent text-sm font-semibold text-cyan-100">
                  {user.name?.slice(0, 1)?.toUpperCase() ?? "U"}
                </AvatarFallback>
              </Avatar>
              {!isCollapsed ? (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{user.name ?? "Authenticated User"}</p>
                  <p className="truncate text-xs text-slate-400">{user.email ?? "Secure account"}</p>
                </div>
              ) : null}
            </div>
            {!isCollapsed ? (
              <div className="mt-3 grid gap-2">
                <Button
                  variant="outline"
                  onClick={logout}
                  className="h-10 rounded-2xl border-white/10 bg-black/20 text-slate-200 hover:bg-white/10"
                >
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      <div
        className="relative z-10 min-h-screen transition-all duration-300"
        style={{ paddingLeft: isDesktop ? (isCollapsed ? 88 : 288) : 0 }}
      >
        <header className="sticky top-0 z-20 border-b border-white/5 bg-slate-950/55 px-4 py-4 backdrop-blur-2xl lg:px-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-cyan-100"
                style={{ display: isDesktop ? "none" : "inline-flex" }}
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.32em] text-cyan-200">Active module</p>
                <h1 className="font-mono text-lg uppercase tracking-[0.14em] text-white">{activeItem?.label ?? title}</h1>
              </div>
            </div>
            <div className="hidden items-center gap-3 md:flex">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-right">
                <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-slate-500">Signal posture</p>
                <p className="text-sm text-slate-200">High fidelity monitoring</p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-cyan-100">
                <BellRing className="h-4 w-4" />
              </div>
            </div>
          </div>
        </header>

        <main className="relative px-4 py-6 lg:px-8 lg:py-9">
          <div className="mb-7 flex flex-wrap items-center gap-3 rounded-[24px] border border-white/10 bg-white/[0.03] px-4 py-3.5 text-sm text-slate-300 backdrop-blur-xl">
            <Sparkles className="h-4 w-4 text-cyan-200" />
            <span className="font-mono text-[10px] uppercase tracking-[0.28em] text-cyan-200">Mission brief</span>
            <span className="max-w-4xl text-slate-400">Surface deception, intent, and behavioral pressure using playback-linked conversation analysis.</span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
