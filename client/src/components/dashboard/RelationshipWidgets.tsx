import { useDashboard } from "./DashboardContext";
import { Panel, formatPercent, riskTone } from "./SharedElements";
import { Heart, ShieldCheck, Zap, StepForward, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, Radar } from "recharts";

export function CompatibilityPulse() {
  const { report } = useDashboard();
  const health = report?.relationshipHealth;

  if (!health) return null;

  const data = [
    { subject: 'Validation', A: health.compatibilityScore, fullMark: 100 },
    { subject: 'Empathy', A: health.sentimentAlignment, fullMark: 100 },
    { subject: 'Trust', A: report.trustScore, fullMark: 100 },
    { subject: 'Stability', A: 100 - report.threatScore, fullMark: 100 },
    { subject: 'Clarity', A: 100 - (report.evasionScore ?? 0), fullMark: 100 },
  ];

  return (
    <Panel title="Compatibility Pulse" eyebrow="Interpersonal Dynamics">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-64">
           <ResponsiveContainer width="100%" height="100%">
            <RadarChart cx="50%" cy="50%" outerRadius="80%" data={data}>
              <PolarGrid stroke="rgba(34,211,238,0.12)" />
              <PolarAngleAxis dataKey="subject" tick={{ fill: "#94a3b8", fontSize: 10 }} />
              <Radar
                name="Dynamics"
                dataKey="A"
                stroke="#22d3ee"
                fill="#22d3ee"
                fillOpacity={0.5}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-200">Alignment score</p>
              <Heart className="h-4 w-4 text-rose-400" />
            </div>
            <p className="mt-2 text-3xl font-bold text-white">{formatPercent(health.compatibilityScore)}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
            <p className="text-sm leading-6 text-slate-300">
              <Zap className="mr-2 inline-block h-4 w-4 text-amber-300" />
              {health.dynamicSummary}
            </p>
          </div>
        </div>
      </div>
    </Panel>
  );
}

export function ConflictRoadmap() {
  const { report } = useDashboard();
  const steps = report?.resolutionRoadmap ?? [];

  if (!steps.length) return null;

  return (
    <Panel title="Resolution Roadmap" eyebrow="De-escalation Sequence">
      <div className="space-y-4">
        {steps.map((item: any, index: number) => (
          <div key={index} className="relative flex gap-4">
            {index !== steps.length - 1 && (
              <div className="absolute left-4 top-10 h-full w-px bg-cyan-400/20" />
            )}
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${index === 0 ? "border-cyan-400 bg-cyan-500/20 text-cyan-200" : "border-white/10 bg-white/5 text-slate-500"}`}>
              {index + 1}
            </div>
            <div className="flex-1 pb-6">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <p className="font-medium text-white">{item.step}</p>
                {item.speakerTarget && (
                  <Badge variant="outline" className="border-cyan-400/20 text-cyan-200 text-[10px]">
                    Target: {item.speakerTarget}
                  </Badge>
                )}
              </div>
              <p className="text-sm text-slate-400 leading-relaxed">{item.rationale}</p>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
