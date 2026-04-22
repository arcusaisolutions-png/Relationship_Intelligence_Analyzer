import { useDashboard } from "./DashboardContext";
import { Panel, formatPercent } from "./SharedElements";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

export function AdminConsole() {
  const { adminAnalytics, watchlists } = useDashboard();

  if (!adminAnalytics) return <Panel title="Admin Console">Loading cross-session intelligence...</Panel>;

  const profiles = (adminAnalytics.recurringProfiles ?? []).slice(0, 6);

  return (
    <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
      <div className="space-y-4">
        <Panel title="Cross-Session Analytics" eyebrow="Archive Pulse">
          <div className="grid gap-4 md:grid-cols-3">
             <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-cyan-200">Total volume</p>
              <p className="mt-2 text-3xl text-white">{adminAnalytics.overview?.totalSessions ?? 0}</p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-cyan-200">Avg. threat</p>
              <p className="mt-2 text-3xl text-white">{formatPercent(adminAnalytics.overview?.averageThreatScore)}</p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-cyan-200">High risk profiles</p>
              <p className="mt-2 text-3xl text-white">{profiles.length}</p>
            </div>
          </div>
          
          <div className="mt-6 h-72">
             <p className="mb-3 text-sm font-medium text-white">Recurring speaker risk profile</p>
             <ResponsiveContainer width="100%" height="100%">
                <BarChart data={profiles.map((p: any) => ({ name: p.displayName, risk: p.aggregateRiskScore }))}>
                  <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
                  <XAxis dataKey="name" stroke="#94a3b8" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <YAxis stroke="#94a3b8" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                  <Tooltip contentStyle={{ background: "#020617", border: "1px solid rgba(148,163,184,0.12)" }} />
                  <Bar dataKey="risk" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel title="Active Watchlists" eyebrow="Target Monitoring">
          <div className="space-y-3">
            {watchlists.map((list: any) => (
              <div key={list.id} className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
                <div className="flex justify-between items-center mb-1">
                   <p className="font-semibold text-white">{list.name}</p>
                   <span className="text-[10px] uppercase text-cyan-200">{list.riskLevel}</span>
                </div>
                <p className="text-slate-400 truncate">{list.description}</p>
              </div>
            ))}
            {!watchlists.length && <div className="text-center py-6 text-slate-500">No watchlists configured.</div>}
          </div>
        </Panel>
      </div>
    </div>
  );
}
