import { useDashboard } from "./DashboardContext";
import { Badge } from "@/components/ui/badge";
import { Waveform, formatPercent } from "./SharedElements";

export function LandingOverview() {
  const { mode, session, report, liveSocketState, turns } = useDashboard();

  const waveformValues = turns.slice(0, 12).map(t => ((t.deceptionScore ?? 0) + (t.aggressionScore ?? 0)) / 2);

  return (
    <section className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
      <div className="overflow-hidden rounded-[32px] border border-cyan-400/12 bg-[radial-gradient(circle_at_top_left,rgba(8,145,178,0.18),transparent_38%),linear-gradient(135deg,rgba(8,15,29,0.96),rgba(3,7,18,0.92))] p-6 shadow-[0_0_120px_rgba(8,145,178,0.12)]">
        <Badge className="border border-cyan-400/15 bg-cyan-500/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.3em] text-cyan-200">
          {mode === "admin" ? "Administrative oversight" : "Conversation Intelligence Grid"}
        </Badge>
        <div className="mt-4 max-w-3xl">
          <h2 className="font-mono text-2xl uppercase tracking-[0.14em] text-white sm:text-3xl">
            {mode === "admin" ? "Correlate risk across the full archive." : "Surface hidden intent before it hardens into action."}
          </h2>
          <p className="mt-4 text-sm leading-7 text-slate-300 sm:text-base">
            {mode === "admin" 
              ? "Track recurring speakers, elevate watchlist subjects, and compare threat movement across every stored session."
              : "Continuous transcript streaming, analyst annotations, and recursive signal analysis run from a single operational console."}
          </p>
        </div>
        <div className="mt-8">
           <Waveform values={waveformValues} />
        </div>
      </div>
      
      <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-1">
        <div className="rounded-[28px] border border-white/10 bg-white/5 p-5 shadow-[0_0_90px_rgba(8,145,178,0.06)] backdrop-blur-xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-cyan-200">Operational status</p>
          <p className="mt-3 text-2xl text-white">{liveSocketState}</p>
        </div>
        <div className="rounded-[28px] border border-white/10 bg-white/5 p-5 shadow-[0_0_90px_rgba(8,145,178,0.06)] backdrop-blur-xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-fuchsia-200">Selected session</p>
          <p className="mt-3 text-lg text-white truncate">{session?.name ?? "No active session"}</p>
        </div>
        <div className="rounded-[28px] border border-white/10 bg-white/5 p-5 shadow-[0_0_90px_rgba(8,145,178,0.06)] backdrop-blur-xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-emerald-200">Aggregate threat</p>
          <p className="mt-3 text-2xl text-white">{formatPercent(report?.threatScore)}</p>
        </div>
      </div>
    </section>
  );
}
