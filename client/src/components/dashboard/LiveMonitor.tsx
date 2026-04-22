import { useDashboard } from "./DashboardContext";
import { Panel, formatDuration, formatPercent, riskTone } from "./SharedElements";
import { Button } from "@/components/ui/button";
import { Pause, Mic, Activity } from "lucide-react";

export function LiveMonitor() {
  const { 
    isRecording, handleStartRecording, handleStopRecording,
    liveSocketState, turns, streamAnalysis, liveEvents
  } = useDashboard();

  return (
    <div className="grid gap-4 xl:grid-cols-[1.08fr_0.92fr]">
      <Panel 
        title="Live transcript stream" 
        eyebrow="WebSocket transport"
        action={
          <Button
            className="gap-2"
            onClick={() => isRecording ? handleStopRecording() : void handleStartRecording()}
          >
            {isRecording ? <Pause className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {isRecording ? "Stop capture" : "Start live capture"}
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
             <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-cyan-200">Status</p>
              <p className="mt-2 text-lg text-white">{liveSocketState}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-cyan-200">Turns</p>
              <p className="mt-2 text-lg text-white">{turns.length}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-cyan-200">Activity</p>
              <p className="mt-2 text-lg text-white flex items-center gap-2">
                <Activity className={`h-4 w-4 ${isRecording ? "text-emerald-400 animate-pulse" : "text-slate-500"}`} />
                {isRecording ? "Streaming" : "Idle"}
              </p>
            </div>
          </div>
          
          <div className="space-y-3 max-h-[500px] overflow-auto pr-2">
            {turns.length ? turns.slice(-10).reverse().map((turn: any, index: number) => (
              <div key={turn.id ?? index} className="rounded-3xl border border-white/10 bg-white/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-medium text-white">{turn.speakerLabel ?? `Speaker ${index + 1}`}</p>
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">{formatDuration(turn.startMs)}</p>
                </div>
                <p className="mt-3 leading-6 text-slate-300">{turn.text}</p>
              </div>
            )) : (
              <div className="text-center py-12 text-slate-500">
                <p>Waiting for live turns...</p>
              </div>
            )}
          </div>
        </div>
      </Panel>

      <div className="grid gap-4">
        <Panel title="Rolling analysis" eyebrow="Continuous intelligence">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
             <p className="text-xs uppercase tracking-[0.2em] text-cyan-200">Threat posture</p>
             <p className="mt-2 text-3xl text-white">{formatPercent(streamAnalysis?.threatScore)}</p>
             <p className="mt-2 text-sm text-slate-400 leading-relaxed">{streamAnalysis?.intentSummary ?? "Streaming updates appear here as the analyst graph recalculates."}</p>
          </div>
        </Panel>
        
        <Panel title="Event relay" eyebrow="Broadcast log">
          <div className="space-y-3 text-xs">
            {liveEvents.slice(0, 5).map((item, index) => (
              <div key={index} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-slate-400">
                <span className="font-mono text-cyan-200 mr-2">[{item.type}]</span>
                {new Date(item.emittedAt ?? Date.now()).toLocaleTimeString()}
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
