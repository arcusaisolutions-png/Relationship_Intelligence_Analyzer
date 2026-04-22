import { useDashboard } from "./DashboardContext";
import { Panel, formatDate, formatPercent } from "./SharedElements";
import { Badge } from "@/components/ui/badge";

export function SessionVault() {
  const { sessions, selectedSessionId, setSelectedSessionId } = useDashboard();

  return (
    <Panel title="Session vault" eyebrow="Active cases">
      <div className="space-y-3">
        {sessions.map((entry) => {
          const isSelected = entry.id === selectedSessionId;
          return (
            <button
              key={entry.id}
              onClick={() => setSelectedSessionId(entry.id)}
              className={`w-full rounded-3xl border p-4 text-left transition ${
                isSelected
                  ? "border-cyan-300/40 bg-cyan-500/10 shadow-[0_0_40px_rgba(34,211,238,0.08)]"
                  : "border-white/10 bg-white/5 hover:border-cyan-400/20 hover:bg-white/7"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-white">{entry.name}</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.22em] text-slate-400">{entry.status ?? "Archived"}</p>
                </div>
                <Badge className="border border-white/10 bg-black/25 text-slate-200">{entry.sourceType ?? "session"}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-400">
                <span>{formatDate(entry.updatedAt)}</span>
                {entry.threatScore !== undefined && <span>Threat {formatPercent(entry.threatScore)}</span>}
              </div>
            </button>
          );
        })}
        {!sessions.length && <div className="text-center py-8 text-slate-500">No sessions yet.</div>}
      </div>
    </Panel>
  );
}
