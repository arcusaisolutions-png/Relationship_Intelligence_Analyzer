import { createContext, useContext, useState, useEffect, useMemo, useRef, type ReactNode } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { useLocation } from "wouter";

export type AnyRecord = Record<string, any>;

export type LiveStreamEvent = {
  type: string;
  sessionId: number;
  sequence?: number;
  emittedAt?: number;
  payload?: AnyRecord;
};

const MAX_FILE_BYTES = 16 * 1024 * 1024;

interface DashboardContextType {
  mode: string;
  sessions: AnyRecord[];
  selectedSessionId: number | null;
  detail: AnyRecord | null;
  session: AnyRecord | null;
  report: AnyRecord | null;
  collaboration: AnyRecord;
  adminAnalytics: AnyRecord | null;
  watchlists: AnyRecord[];
  alertEvents: AnyRecord[];
  reviewAlertEvents: AnyRecord[];
  
  isRecording: boolean;
  liveSocketState: string;
  liveEvents: LiveStreamEvent[];
  turns: AnyRecord[];
  streamAnalysis: AnyRecord | null;
  liveSessionId: number | null;
  
  draftName: string;
  sourceType: "audio" | "video" | "text";
  transcriptText: string;
  selectedFile: File | null;
  
  annotationDraft: AnyRecord;
  bookmarkDraft: AnyRecord;
  caseTagDraft: AnyRecord;
  
  setSelectedSessionId: (id: number | null) => void;
  setDraftName: (name: string) => void;
  setSourceType: (type: "audio" | "video" | "text") => void;
  setTranscriptText: (text: string) => void;
  setSelectedFile: (file: File | null) => void;
  setAnnotationDraft: (draft: any) => void;
  setBookmarkDraft: (draft: any) => void;
  setCaseTagDraft: (draft: any) => void;
  
  refreshData: (sessionId?: number) => Promise<void>;
  handleStartRecording: () => Promise<void>;
  handleStopRecording: () => void;
  handleUploadSubmit: () => Promise<void>;
  applySelectedFile: (file: File | null) => void;
  handleCreateAnnotation: () => Promise<void>;
  handleCreateBookmark: () => Promise<void>;
  handleCreateCaseTag: () => Promise<void>;
  handleExport: (format: "pdf" | "json") => Promise<void>;
  handleRename: () => Promise<void>;
  
  // Admin handlers
  handleCreateWatchlist: (draft: any) => Promise<void>;
  handleCreateWatchlistSubject: (draft: any) => Promise<void>;
  handleAssignAnalyst: (draft: any) => Promise<void>;
}

const DashboardContext = createContext<DashboardContextType | null>(null);

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) throw new Error("useDashboard must be used within a DashboardProvider");
  return context;
}

export function DashboardProvider({ children, mode, routeSessionId }: { children: ReactNode; mode: string; routeSessionId?: number }) {
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();

  const sessionsQuery = trpc.intelligence.listSessions.useQuery();
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(routeSessionId ?? null);
  
  const detailQuery = trpc.intelligence.getSession.useQuery(
    { sessionId: selectedSessionId ?? 0 },
    { enabled: Boolean(selectedSessionId) },
  );
  const collaborationQuery = trpc.intelligence.getSessionCollaboration.useQuery(
    { sessionId: selectedSessionId ?? 0 },
    { enabled: Boolean(selectedSessionId) },
  );
  
  const adminAnalyticsQuery = trpc.admin.getAnalytics.useQuery(undefined, { enabled: mode === "admin" });
  const watchlistsQuery = trpc.admin.listWatchlists.useQuery(undefined, { enabled: mode === "admin" || mode === "review" });
  const alertEventsQuery = trpc.admin.listAlertEvents.useQuery(undefined, { enabled: mode === "admin" || mode === "review" });
  const reviewQuery = trpc.intelligence.getSessionReview.useQuery(
    { sessionId: routeSessionId ?? selectedSessionId ?? 0 },
    { enabled: Boolean(routeSessionId ?? selectedSessionId) && mode === "review" },
  );
  
  // State
  const [draftName, setDraftName] = useState("Relationship Session 01");
  const [sourceType, setSourceType] = useState<"audio" | "video" | "text">("audio");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [transcriptText, setTranscriptText] = useState("Partner A: ...\nPartner B: ...");
  const [liveSessionId, setLiveSessionId] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [liveSocketState, setLiveSocketState] = useState("idle");
  const [liveEvents, setLiveEvents] = useState<LiveStreamEvent[]>([]);
  const [streamTurns, setStreamTurns] = useState<AnyRecord[]>([]);
  const [streamAnalysis, setStreamAnalysis] = useState<AnyRecord | null>(null);
  
  const [annotationDraft, setAnnotationDraft] = useState({ title: "", body: "", severity: "medium", pinned: false });
  const [bookmarkDraft, setBookmarkDraft] = useState({ label: "", reason: "" });
  const [caseTagDraft, setCaseTagDraft] = useState({ tag: "", color: "#22d3ee" });

  const sessions = sessionsQuery.data ?? [];
  const detail = (((mode === "review" ? (reviewQuery.data ?? detailQuery.data) : detailQuery.data)) ?? null) as AnyRecord | null;
  const session = (detail?.session ?? null) as AnyRecord | null;
  const report = ((streamAnalysis ?? detail?.report) ?? null) as AnyRecord | null;
  const collaboration = (collaborationQuery.data ?? detail?.collaboration ?? { annotations: [], bookmarks: [], caseTags: [] }) as AnyRecord;

  // Sync logic
  useEffect(() => {
    if (!selectedSessionId && sessions.length > 0) setSelectedSessionId(sessions[0].id);
  }, [sessions, selectedSessionId]);

  useEffect(() => {
    if (routeSessionId && routeSessionId !== selectedSessionId) setSelectedSessionId(routeSessionId);
  }, [routeSessionId, selectedSessionId]);

  const refreshData = async (sessionId?: number) => {
    await Promise.all([
      utils.intelligence.listSessions.invalidate(),
      utils.admin.getAnalytics.invalidate(),
      utils.admin.listWatchlists.invalidate(),
      utils.admin.listAlertEvents.invalidate(),
      sessionId ? utils.intelligence.getSession.invalidate({ sessionId }) : Promise.resolve(),
      sessionId ? utils.intelligence.getSessionCollaboration.invalidate({ sessionId }) : Promise.resolve(),
    ]);
  };

  // Mutations (Simplified for brevity in the provider, but full implementation would match Home.tsx)
  const createAnnotationMutation = trpc.intelligence.createAnnotation.useMutation();
  const createBookmarkMutation = trpc.intelligence.createBookmark.useMutation();
  const createCaseTagMutation = trpc.intelligence.createCaseTag.useMutation();
  const liveStartMutation = trpc.intelligence.liveStart.useMutation();
  const liveChunkMutation = trpc.intelligence.liveAppendChunk.useMutation();
  const liveFinalizeMutation = trpc.intelligence.liveFinalize.useMutation();
  const createSessionMutation = trpc.intelligence.createSession.useMutation();
  const uploadSourceMutation = trpc.intelligence.uploadSource.useMutation();
  const analyzeSessionMutation = trpc.intelligence.analyzeSession.useMutation();
  const exportDossierMutation = trpc.intelligence.exportDossier.useMutation();
  const renameMutation = trpc.intelligence.renameSession.useMutation();
  const assignAnalystMutation = trpc.intelligence.assignAnalyst.useMutation();
  const createWatchlistMutation = trpc.admin.createWatchlist.useMutation();
  const createWatchlistSubjectMutation = trpc.admin.createWatchlistSubject.useMutation();

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveSocketRef = useRef<WebSocket | null>(null);
  const liveChunksRef = useRef<Blob[]>([]);
  const lastChunkAtRef = useRef<number | null>(null);

  const handleStartRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
      recorderRef.current = recorder;
      
      const session = await liveStartMutation.mutateAsync({ name: "Live Intercept" });
      setLiveSessionId(session.id);
      setSelectedSessionId(session.id);
      
      recorder.ondataavailable = async (e) => {
        if (e.data.size > 0) {
          const reader = new FileReader();
          reader.onload = async () => {
             const base64 = (reader.result as string).split(',')[1];
              await liveChunkMutation.mutateAsync({ 
                sessionId: session.id, 
                chunkBase64: base64, 
                chunkIndex: 0, 
                mimeType: "audio/webm",
                startOffsetMs: 0 
              });
          };
          reader.readAsDataURL(e.data);
        }
      };
      
      recorder.start(4000);
      setIsRecording(true);
      toast.success("Recording started.");
    } catch (err) {
      toast.error("Failed to start recording.");
    }
  };

  const handleStopRecording = async () => {
    if (recorderRef.current) recorderRef.current.stop();
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    setIsRecording(false);
    if (selectedSessionId) {
      await liveFinalizeMutation.mutateAsync({ sessionId: selectedSessionId });
      toast.success("Session finalized.");
    }
  };

  const handleCreateAnnotation = async () => {
    if (!selectedSessionId) return;
    try {
      await createAnnotationMutation.mutateAsync({ 
        sessionId: selectedSessionId,
        title: annotationDraft.title,
        body: annotationDraft.body,
        severity: annotationDraft.severity as any,
        pinned: annotationDraft.pinned
      });
      setAnnotationDraft({ title: "", body: "", severity: "medium", pinned: false });
      await refreshData(selectedSessionId);
      toast.success("Note saved.");
    } catch (err) {
      toast.error("Failed to save note.");
    }
  };

  const handleCreateBookmark = async () => {
    if (!selectedSessionId) return;
    try {
      await createBookmarkMutation.mutateAsync({
        sessionId: selectedSessionId,
        label: bookmarkDraft.label,
        reason: bookmarkDraft.reason
      });
      setBookmarkDraft({ label: "", reason: "" });
      await refreshData(selectedSessionId);
      toast.success("Bookmark saved.");
    } catch (err) {
      toast.error("Failed to save bookmark.");
    }
  };

  const handleCreateCaseTag = async () => {
    if (!selectedSessionId) return;
    try {
      await createCaseTagMutation.mutateAsync({
        sessionId: selectedSessionId,
        tag: caseTagDraft.tag,
        color: caseTagDraft.color
      });
      setCaseTagDraft({ tag: "", color: "#22d3ee" });
      await refreshData(selectedSessionId);
      toast.success("Tag attached.");
    } catch (err) {
      toast.error("Failed to attach tag.");
    }
  };

  const value: DashboardContextType = {
    mode,
    sessions,
    selectedSessionId,
    detail,
    session,
    report,
    collaboration,
    adminAnalytics: adminAnalyticsQuery.data ?? null,
    watchlists: watchlistsQuery.data ?? [],
    alertEvents: alertEventsQuery.data ?? [],
    reviewAlertEvents: (alertEventsQuery.data ?? []).filter((e: any) => !selectedSessionId || e.sessionId === selectedSessionId),
    
    isRecording,
    liveSocketState,
    liveEvents,
    turns: useMemo(() => (detail?.turns ?? []) as AnyRecord[], [detail?.turns]),
    streamAnalysis,
    liveSessionId,
    
    draftName,
    sourceType,
    transcriptText,
    selectedFile,
    
    annotationDraft,
    bookmarkDraft,
    caseTagDraft,
    
    setSelectedSessionId,
    setDraftName,
    setSourceType,
    setTranscriptText,
    setSelectedFile,
    setAnnotationDraft,
    setBookmarkDraft,
    setCaseTagDraft,
    
    refreshData,
    handleStartRecording,
    handleStopRecording,
    handleUploadSubmit: async () => {
      try {
        if (!draftName.trim()) {
           toast.error("Please provide a session name.");
           return;
        }
        if (sourceType !== "text" && !selectedFile) {
          toast.error("Please attach a source file.");
          return;
        }
        if (sourceType === "text" && !transcriptText.trim()) {
           toast.error("Please provide transcript text.");
           return;
        }

        toast.info("Creating session...");
        const session = await createSessionMutation.mutateAsync({
          name: draftName,
          sourceType,
          sourceMode: "upload",
          transcriptText: sourceType === "text" ? transcriptText : undefined,
        });

        if (sourceType !== "text" && selectedFile) {
          toast.info("Uploading file...");
          const reader = new FileReader();
          reader.readAsDataURL(selectedFile);
          await new Promise<void>((resolve, reject) => {
            reader.onload = async () => {
              try {
                const resultStr = reader.result as string;
                const base64Data = resultStr.includes(",") ? resultStr.split(",")[1] : resultStr;
                await uploadSourceMutation.mutateAsync({
                  sessionId: session.id,
                  fileName: selectedFile.name,
                  mimeType: selectedFile.type || "application/octet-stream",
                  base64Data,
                  fileSize: selectedFile.size,
                });
                resolve();
              } catch (e) {
                reject(e);
              }
            };
            reader.onerror = () => reject(new Error("File reading failed"));
          });
        }
        
        toast.info("Analyzing session...");
        await analyzeSessionMutation.mutateAsync({ sessionId: session.id });
        
        setSelectedSessionId(session.id);
        await refreshData(session.id);
        
        setDraftName("");
        if (sourceType === "text") setTranscriptText("");
        setSelectedFile(null);
        toast.success("Intelligence analysis completed.");
      } catch (err: any) {
        toast.error(`Upload failed: ${err.message || "Unknown error"}`);
      }
    },
    applySelectedFile: (file) => setSelectedFile(file),
    handleCreateAnnotation,
    handleCreateBookmark,
    handleCreateCaseTag,
    handleExport: async (format: "pdf" | "json") => {
      if (!selectedSessionId) {
        toast.error("No session selected.");
        return;
      }
      try {
        toast.info(`Exporting in ${format.toUpperCase()} format...`);
        const result = await exportDossierMutation.mutateAsync({
          sessionId: selectedSessionId,
          format,
        });
        
        const link = document.createElement("a");
        link.href = result.url;
        link.download = `dossier-${selectedSessionId}.${format}`;
        link.target = "_blank";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        toast.success(`Export completed successfully.`);
      } catch (err: any) {
        toast.error(`Export failed: ${err.message || "Unknown error"}`);
      }
    },
    handleRename: async () => {
      if (!selectedSessionId || !draftName.trim()) return;
      try {
        await renameMutation.mutateAsync({ sessionId: selectedSessionId, name: draftName });
        await refreshData(selectedSessionId);
        toast.success("Session renamed.");
      } catch (err) {
        toast.error("Rename failed.");
      }
    },
    handleCreateWatchlist: async (draft: any) => {
      try {
        await createWatchlistMutation.mutateAsync(draft);
        await refreshData();
        toast.success("Watchlist created.");
      } catch (err) {
        toast.error("Failed to create watchlist.");
      }
    },
    handleCreateWatchlistSubject: async (draft: any) => {
      try {
        await createWatchlistSubjectMutation.mutateAsync(draft);
        await refreshData();
        toast.success("Watchlist subject added.");
      } catch (err) {
        toast.error("Failed to add subject.");
      }
    },
    handleAssignAnalyst: async (draft: any) => {
      if (!selectedSessionId) return;
      try {
        await assignAnalystMutation.mutateAsync({
          sessionId: selectedSessionId,
          analystUserId: draft.analystUserId,
          assignmentRole: draft.assignmentRole
        });
        await refreshData(selectedSessionId);
        toast.success("Analyst assigned.");
      } catch (err) {
        toast.error("Assignment failed.");
      }
    },
  };




  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}
