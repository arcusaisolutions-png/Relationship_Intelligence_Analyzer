import { useDashboard } from "./DashboardContext";
import { Panel } from "./SharedElements";
import { Button } from "@/components/ui/button";
import { FileAudio, Video, FileText, Upload, BrainCircuit } from "lucide-react";

export function InboundAnalysis() {
  const { 
    draftName, setDraftName, 
    sourceType, setSourceType, 
    transcriptText, setTranscriptText,
    selectedFile, applySelectedFile,
    handleUploadSubmit
  } = useDashboard();

  return (
    <Panel title="Launch new analysis" eyebrow="Upload or transcript">
      <div className="space-y-4 text-sm text-slate-300">
        <label className="block">
          <span className="mb-2 block font-medium text-white">Session name</span>
          <input
            value={draftName}
            onChange={e => setDraftName(e.target.value)}
            className="w-full rounded-2xl border border-cyan-400/10 bg-black/25 px-4 py-3 text-white outline-none transition focus:border-cyan-300/50"
            placeholder="Counterparty Interview 01"
          />
        </label>
        <div>
          <p className="mb-2 font-medium text-white">Source type</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              { value: "audio", label: "Audio", icon: FileAudio },
              { value: "video", label: "Video", icon: Video },
              { value: "text", label: "Transcript", icon: FileText },
            ].map((option: any) => {
              const Icon = option.icon;
              const active = option.value === sourceType;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setSourceType(option.value)}
                  className={`rounded-2xl border px-4 py-4 text-left transition ${
                    active ? "border-cyan-300/40 bg-cyan-500/10 text-white" : "border-white/10 bg-white/5 text-slate-300 hover:border-cyan-400/20"
                  }`}
                >
                  <Icon className="mb-3 h-5 w-5" />
                  <p className="font-medium">{option.label}</p>
                </button>
              );
            })}
          </div>
        </div>
        {sourceType === "text" ? (
          <label className="block">
            <span className="mb-2 block font-medium text-white">Transcript</span>
            <textarea
              value={transcriptText}
              onChange={e => setTranscriptText(e.target.value)}
              className="min-h-[200px] w-full rounded-2xl border border-cyan-400/10 bg-black/25 px-4 py-3 text-white outline-none transition focus:border-cyan-300/50"
              placeholder="Paste transcript content"
            />
          </label>
        ) : (
          <div className="rounded-3xl border border-dashed border-cyan-400/20 bg-black/20 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium text-white">Attach source media</p>
                <p className="mt-1 text-xs text-slate-400">Audio/video files up to 16MB.</p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-500/10 px-4 py-2 text-sm text-cyan-100">
                <Upload className="h-4 w-4" />
                Select file
                <input
                  type="file"
                  className="hidden"
                  onChange={e => applySelectedFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
            {selectedFile && (
               <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
                {selectedFile.name} • {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
              </div>
            )}
          </div>
        )}
        <Button className="w-full gap-2" onClick={() => void handleUploadSubmit()}>
          <BrainCircuit className="h-4 w-4" />
          Run intelligence analysis
        </Button>
      </div>
    </Panel>
  );
}
