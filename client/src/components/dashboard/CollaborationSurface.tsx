import { useDashboard } from "./DashboardContext";
import { Panel, severityTone } from "./SharedElements";
import { Button } from "@/components/ui/button";
import { Pin, Bookmark, Tag } from "lucide-react";

export function CollaborationSurface() {
  const { 
    collaboration, 
    handleCreateAnnotation, annotationDraft, setAnnotationDraft,
    handleCreateBookmark, bookmarkDraft, setBookmarkDraft,
    handleCreateCaseTag, caseTagDraft, setCaseTagDraft
  } = useDashboard();

  const annotations = collaboration.annotations ?? [];
  const bookmarks = collaboration.bookmarks ?? [];
  const caseTags = collaboration.caseTags ?? [];

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
       <Panel title="Analyst Annotations" eyebrow="Case Evidence">
        <div className="space-y-4">
          <div className="space-y-3">
            <input
              value={annotationDraft.title}
              onChange={e => setAnnotationDraft({ ...annotationDraft, title: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white"
              placeholder="Note title..."
            />
            <textarea
              value={annotationDraft.body}
              onChange={e => setAnnotationDraft({ ...annotationDraft, body: e.target.value })}
              className="w-full min-h-[100px] rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white"
              placeholder="Observation details..."
            />
            <Button className="w-full" onClick={() => void handleCreateAnnotation()}>
              <Pin className="mr-2 h-4 w-4" /> Save Note
            </Button>
          </div>
          
          <div className="space-y-3 max-h-[400px] overflow-auto">
            {annotations.map((note: any, idx: number) => (
              <div key={idx} className={`rounded-xl border p-4 text-sm ${severityTone(note.severity)}`}>
                <p className="font-semibold mb-1">{note.title}</p>
                <p className="text-white/80 leading-relaxed">{note.body}</p>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <div className="space-y-4">
        <Panel title="Bookmarks & Tags" eyebrow="Operational Metadata">
           <div className="grid gap-4">
             <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-white mb-3">
                  <Bookmark className="h-4 w-4 text-cyan-200" /> Bookmark Segment
                </p>
                <input
                  value={bookmarkDraft.label}
                  onChange={e => setBookmarkDraft({ ...bookmarkDraft, label: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-white/5 p-2 text-xs text-white mb-2"
                  placeholder="Label..."
                />
                <Button variant="outline" size="sm" className="w-full" onClick={() => void handleCreateBookmark()}>Save</Button>
             </div>

             <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-white mb-3">
                  <Tag className="h-4 w-4 text-fuchsia-200" /> Case Tag
                </p>
                <input
                  value={caseTagDraft.tag}
                  onChange={e => setCaseTagDraft({ ...caseTagDraft, tag: e.target.value })}
                  className="w-full rounded-lg border border-white/10 bg-white/5 p-2 text-xs text-white mb-2"
                  placeholder="Tag label..."
                />
                <Button variant="outline" size="sm" className="w-full" onClick={() => void handleCreateCaseTag()}>Attach</Button>
             </div>
           </div>
        </Panel>
      </div>
    </div>
  );
}
