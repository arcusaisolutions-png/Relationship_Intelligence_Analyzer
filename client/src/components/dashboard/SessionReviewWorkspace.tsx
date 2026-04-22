import { useDashboard } from "./DashboardContext";
import { Panel, formatDuration, formatPercent, formatDate } from "./SharedElements";
import { Button } from "@/components/ui/button";
import { AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { CompatibilityPulse, ConflictRoadmap } from "./RelationshipWidgets";

export function SessionReviewWorkspace() {
  const { session, report, turns, handleExport, handleRename, draftName, setDraftName } = useDashboard();

  if (!session) return <Panel title="Intelligence Detail">Select a session to view analysis.</Panel>;

  const emotionTimeline = turns.map((t, idx) => ({
    name: t.startLabel ?? `T${idx}`,
    deception: t.deceptionScore ?? 0,
    aggression: t.aggressionScore ?? 0
  }));

  return (
    <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
      <div className="space-y-4">
        <Panel 
          title="Session Command" 
          eyebrow="Intelligence Detail"
          action={
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => handleExport('pdf')}>PDF</Button>
              <Button variant="outline" onClick={() => handleExport('json')}>JSON</Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
              <label className="block">
                <span className="mb-2 block font-medium text-white text-sm">Session name</span>
                <div className="flex gap-2">
                  <input
                    value={draftName}
                    onChange={e => setDraftName(e.target.value)}
                    className="w-full rounded-2xl border border-cyan-400/10 bg-black/25 px-4 py-3 text-white outline-none"
                  />
                  <Button onClick={() => void handleRename()}>Save</Button>
                </div>
              </label>
              <div className="grid grid-cols-2 gap-3 text-center">
                 <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[10px] uppercase text-cyan-200">Trust</p>
                  <p className="text-xl text-white">{formatPercent(report?.trustScore)}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[10px] uppercase text-fuchsia-200">Threat</p>
                  <p className="text-xl text-white">{formatPercent(report?.threatScore)}</p>
                </div>
              </div>
            </div>
            
            <div className="rounded-2xl border border-white/10 bg-black/20 p-5">
              <p className="font-medium text-white text-sm mb-2">Executive Summary</p>
              <p className="text-sm leading-7 text-slate-300">{report?.intentSummary ?? "No summary available."}</p>
            </div>
          </div>
        </Panel>

        <CompatibilityPulse />
        <ConflictRoadmap />
      </div>

      <div className="space-y-4">
        <Panel title="Behavioral Timeline" eyebrow="Signal Drift">
          <div className="h-72">
             <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={emotionTimeline}>
                  <defs>
                    <linearGradient id="colorDeception" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.7} />
                      <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
                  <XAxis dataKey="name" stroke="#94a3b8" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <YAxis stroke="#94a3b8" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <Tooltip contentStyle={{ background: "#020617", border: "1px solid rgba(34,211,238,0.12)" }} />
                  <Area type="monotone" dataKey="deception" stroke="#22d3ee" fill="url(#colorDeception)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Turn Details" eyebrow="Raw Intelligence">
          <div className="space-y-3 max-h-[600px] overflow-auto pr-2">
            {turns.map((turn: any, index: number) => (
              <div key={turn.id ?? index} className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
                <div className="flex justify-between mb-2">
                  <span className="font-semibold text-white">{turn.speakerLabel}</span>
                  <span className="text-slate-500">{formatDuration(turn.startMs)}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{turn.text}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
