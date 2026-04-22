import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";

export function formatPercent(value?: number | null) {
  return `${Math.max(0, Math.min(100, Math.round(value ?? 0)))}%`;
}

export function formatDuration(ms?: number | null) {
  if (!ms || ms <= 0) return "00:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatDate(value?: string | number | Date | null) {
  if (!value) return "Unavailable";
  return new Date(value).toLocaleString();
}

export function severityTone(value?: string | null) {
  switch (value) {
    case "critical":
      return "border-rose-500/30 bg-rose-500/10 text-rose-100";
    case "high":
      return "border-amber-500/30 bg-amber-500/10 text-amber-100";
    case "medium":
      return "border-cyan-400/30 bg-cyan-500/10 text-cyan-100";
    default:
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-100";
  }
}

export function riskTone(score?: number | null) {
  const normalized = score ?? 0;
  if (normalized >= 80) return "text-rose-300";
  if (normalized >= 60) return "text-amber-200";
  if (normalized >= 40) return "text-cyan-200";
  return "text-emerald-200";
}

export function Waveform({ values }: { values: number[] }) {
  const bars = values.length > 0 ? values : [18, 26, 14, 34, 24, 38, 17, 32, 20, 30, 16, 28];
  return (
    <div className="flex h-24 items-end gap-1 overflow-hidden rounded-3xl border border-cyan-400/10 bg-black/20 px-4 py-3">
      {bars.map((value, index) => (
        <div
          key={`${value}-${index}`}
          className="w-full origin-bottom rounded-full bg-[linear-gradient(180deg,rgba(56,189,248,0.98),rgba(96,165,250,0.35))] shadow-[0_0_18px_rgba(34,211,238,0.18)] motion-safe:animate-pulse"
          style={{
            height: `${Math.max(12, Math.min(100, value))}%`,
            animationDelay: `${index * 120}ms`,
            animationDuration: `${1800 + (index % 5) * 220}ms`,
          }}
        />
      ))}
    </div>
  );
}

export function Panel({ title, eyebrow, action, children }: { title: string; eyebrow?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[28px] border border-cyan-400/12 bg-[linear-gradient(180deg,rgba(8,15,29,0.92),rgba(4,8,18,0.84))] p-5 shadow-[0_0_90px_rgba(8,145,178,0.09)] backdrop-blur-2xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          {eyebrow ? <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.32em] text-cyan-200/85">{eyebrow}</p> : null}
          <h2 className="text-xl font-semibold tracking-tight text-white">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-cyan-400/12 bg-black/20 p-6 text-sm text-slate-300">
      <p className="font-medium text-white">{title}</p>
      <p className="mt-2 leading-6 text-slate-400">{body}</p>
    </div>
  );
}
