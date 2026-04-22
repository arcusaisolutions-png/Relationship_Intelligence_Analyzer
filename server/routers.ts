import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { notifyOwner } from "./_core/notification";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import {
  assignAnalystToSession,
  createAnalysisSession,
  createCollaborationAnnotation,
  createCollaborationAuditEvent,
  createCollaborationBookmark,
  createCollaborationCaseTag,
  createOrUpdateSessionMedia,
  createWatchlist,
  createWatchlistAlertEvent,
  createWatchlistSubject,
  getAdminAnalytics,
  getAnalysisSessionById,
  getAnyAnalysisSessionById,
  getLiveState,
  getOrCreateNotificationSettings,
  getSessionCollaboration,
  getSessionDetail,
  getSessionDetailForAuthorizedUser,
  getSessionMedia,
  isUserAssignedToSession,
  listAnalysisSessionsForUser,
  listAssignableAnalysts,
  listRecurringSpeakerMatchesForSession,
  listRecurringSpeakerProfiles,
  listSessionAnalystAssignments,
  listWatchlistAlertEventsForOwner,
  listWatchlistsForOwner,
  replaceSpeakerProfiles,
  replaceTranscriptTurns,
  saveRecurringSpeakerMatch,
  saveSessionExport,
  saveSessionReport,
  updateAnalysisSession,
  updateNotificationSettings,
  upsertLiveState,
  upsertRecurringSpeakerProfile,
} from "./db";
import {
  analyzeConversation,
  buildDossier,
  enrichTurnsHeuristically,
  inferSpeakersForTurns,
  msToTimestampLabel,
  normalizeStoredReport,
  normalizeWhisperSegments,
  parseTranscriptText,
  type DossierDocument,
  type IntelligenceReport,
  type SpeakerProfile,
  type TranscriptTurn,
} from "./intelligence";
import {
  closeLiveStreamSession,
  issueLiveStreamAccess,
  publishLiveStreamEvent,
} from "./liveStream";
import { storagePut } from "./storage";
import { transcribeAudio } from "./_core/voiceTranscription";

const sourceTypeSchema = z.enum(["audio", "video", "text"]);
const sourceModeSchema = z.enum(["upload", "live", "text"]);

const createSessionInput = z.object({
  name: z.string().min(3).max(255),
  sourceType: sourceTypeSchema,
  sourceMode: sourceModeSchema,
  transcriptText: z.string().max(100000).optional(),
});

const uploadSourceInput = z.object({
  sessionId: z.number().int().positive(),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(128),
  base64Data: z.string().min(8),
  fileSize: z.number().int().positive().max(16 * 1024 * 1024),
  durationMs: z.number().int().nonnegative().max(24 * 60 * 60 * 1000).optional(),
  transcriptText: z.string().max(100000).optional(),
});

const analyzeSessionInput = z.object({
  sessionId: z.number().int().positive(),
  languageHint: z.string().max(24).optional(),
});

const sessionIdInput = z.object({
  sessionId: z.number().int().positive(),
});

const renameSessionInput = z.object({
  sessionId: z.number().int().positive(),
  name: z.string().min(3).max(255),
});

const notificationSettingsInput = z.object({
  deceptionThreshold: z.number().int().min(0).max(100),
  threatThreshold: z.number().int().min(0).max(100),
  notifyOnHighRisk: z.boolean(),
});

const exportInput = z.object({
  sessionId: z.number().int().positive(),
  format: z.enum(["pdf", "json"]),
});

const liveStartInput = z.object({
  name: z.string().min(3).max(255),
});

const liveChunkInput = z.object({
  sessionId: z.number().int().positive(),
  chunkBase64: z.string().min(8),
  mimeType: z.string().min(1).max(128),
  chunkIndex: z.number().int().min(0),
  startOffsetMs: z.number().int().min(0),
  durationMs: z.number().int().min(0).optional(),
  languageHint: z.string().max(24).optional(),
});

const liveFinalizeInput = z.object({
  sessionId: z.number().int().positive(),
  fileName: z.string().min(1).max(255).optional(),
  mimeType: z.string().min(1).max(128).optional(),
  base64Data: z.string().min(8).optional(),
  fileSize: z.number().int().positive().max(16 * 1024 * 1024).optional(),
  durationMs: z.number().int().min(0).optional(),
  languageHint: z.string().max(24).optional(),
});

const collaborationAnnotationInput = z.object({
  sessionId: z.number().int().positive(),
  turnId: z.number().int().positive().nullable().optional(),
  title: z.string().max(180).optional(),
  body: z.string().min(1).max(4000),
  severity: z.enum(["low", "medium", "high", "critical"]).optional(),
  pinned: z.boolean().optional(),
});

const collaborationBookmarkInput = z.object({
  sessionId: z.number().int().positive(),
  turnId: z.number().int().positive().nullable().optional(),
  label: z.string().min(1).max(180),
  reason: z.string().max(1000).optional(),
});

const collaborationCaseTagInput = z.object({
  sessionId: z.number().int().positive(),
  turnId: z.number().int().positive().nullable().optional(),
  tag: z.string().min(1).max(80),
  color: z.string().max(32).optional(),
});

const watchlistInput = z.object({
  name: z.string().min(2).max(160),
  description: z.string().max(2000).optional(),
  riskLevel: z.enum(["observe", "elevated", "severe"]).optional(),
});

const watchlistSubjectInput = z.object({
  watchlistId: z.number().int().positive(),
  displayName: z.string().min(2).max(180),
  aliases: z.array(z.string().min(1).max(120)).max(12).optional(),
  notes: z.string().max(2000).optional(),
  riskScore: z.number().int().min(0).max(100).optional(),
});

const assignAnalystInput = z.object({
  sessionId: z.number().int().positive(),
  analystUserId: z.number().int().positive(),
  assignmentRole: z.enum(["lead", "reviewer", "observer"]).optional(),
  notes: z.string().max(2000).optional(),
});

function decodeBase64Payload(input: string) {
  const normalized = input.includes(",") ? input.split(",").pop() ?? input : input;
  return Buffer.from(normalized, "base64");
}

function riskSummaryLines(report: IntelligenceReport) {
  return report.playbackHighlights.slice(0, 4).map(item => {
    const time = item.startMs !== null ? msToTimestampLabel(item.startMs) : "un-timed";
    return `- ${item.speaker} at ${time}: ${item.summary}`;
  });
}

async function ensureOwnedSession(userId: number, sessionId: number) {
  const session = await getAnalysisSessionById(userId, sessionId);
  if (!session) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Analysis session not found." });
  }
  return session;
}

async function ensureSessionAccess(user: { id: number; role: string }, sessionId: number) {
  const session = await getAnyAnalysisSessionById(sessionId);
  if (!session) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Analysis session not found." });
  }

  if (session.userId === user.id || user.role === "admin") {
    return session;
  }

  const assigned = await isUserAssignedToSession(sessionId, user.id);
  if (!assigned) {
    throw new TRPCError({ code: "FORBIDDEN", message: "You do not have access to this session." });
  }

  return session;
}

async function maybeNotifyForHighRisk(userId: number, sessionId: number, report: IntelligenceReport) {
  const settings = await getOrCreateNotificationSettings(userId);
  const maxDeception = Math.max(...report.turnSentiments.map(turn => turn.deceptionScore), 0);
  const shouldNotify = Boolean(settings.notifyOnHighRisk) && (maxDeception >= settings.deceptionThreshold || report.threatScore >= settings.threatThreshold);

  if (!shouldNotify) {
    return { notified: false, reason: "below-threshold" as const };
  }

  const delivered = await notifyOwner({
    title: `High-risk conversation detected in session #${sessionId}`,
    content: [
      `Threat score: ${report.threatScore}`,
      `Trust score: ${report.trustScore}`,
      `Deception threshold: ${settings.deceptionThreshold}`,
      `Threat threshold: ${settings.threatThreshold}`,
      "Flagged segments:",
      ...riskSummaryLines(report),
    ].join("\n"),
  });

  return { notified: delivered, reason: "threshold-exceeded" as const };
}

async function maybeNotifyForWatchlistAlert(params: {
  ownerUserId: number;
  sessionId: number;
  title: string;
  message: string;
  severity?: "observe" | "elevated" | "severe";
  score?: number;
  watchlistSubjectId?: number | null;
  recurringSpeakerProfileId?: number | null;
  turnId?: number | null;
}) {
  const delivered = await notifyOwner({
    title: params.title,
    content: params.message,
  });

  await createWatchlistAlertEvent({
    ownerUserId: params.ownerUserId,
    sessionId: params.sessionId,
    turnId: params.turnId ?? null,
    watchlistSubjectId: params.watchlistSubjectId ?? null,
    recurringProfileId: params.recurringSpeakerProfileId ?? null,
    triggerType: params.recurringSpeakerProfileId ? "recurring_speaker" : "flagged_turn",
    title: params.title,
    message: params.message,
    severity: params.severity,
    score: params.score,
    delivered,
  });

  return delivered;
}

async function storeBinaryArtifact(relKey: string, base64Data: string, mimeType: string) {
  const buffer = decodeBase64Payload(base64Data);
  return storagePut(relKey, buffer, mimeType);
}

async function transcribeStoredMedia(options: { audioUrl: string; languageHint?: string }) {
  const transcription = await transcribeAudio({
    audioUrl: options.audioUrl,
    language: options.languageHint,
    prompt: "Transcribe the conversation with accurate timing and preserve conversational nuance for intelligence analysis.",
  });

  if ("error" in transcription) {
    throw new TRPCError({
      code: transcription.code === "FILE_TOO_LARGE" ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST",
      message: transcription.error,
      cause: transcription.details,
    });
  }

  return transcription;
}

async function renderDossierPdf(sessionName: string, report: IntelligenceReport, dossier: DossierDocument) {
  const pdf = await PDFDocument.create();
  const pageSize: [number, number] = [820, 1100];
  const titleFont = await pdf.embedFont(StandardFonts.HelveticaBold);
  const bodyFont = await pdf.embedFont(StandardFonts.Helvetica);
  const monoFont = await pdf.embedFont(StandardFonts.Courier);

  let page = pdf.addPage(pageSize);
  let { width, height } = page.getSize();
  let cursorY = height - 56;
  const marginX = 56;
  const lineHeight = 17;

  const resetPage = () => {
    page = pdf.addPage(pageSize);
    ({ width, height } = page.getSize());
    page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(0.03, 0.05, 0.1) });
    page.drawRectangle({ x: 0, y: height - 120, width, height: 120, color: rgb(0.04, 0.12, 0.18) });
    cursorY = height - 56;
  };

  const ensureSpace = (required = 70) => {
    if (cursorY < required) {
      resetPage();
    }
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(120);
    page.drawRectangle({ x: marginX - 8, y: cursorY - 8, width: width - marginX * 2 + 16, height: 28, color: rgb(0.08, 0.16, 0.28), opacity: 0.9 });
    page.drawText(title, { x: marginX, y: cursorY, size: 15, font: titleFont, color: rgb(0.31, 0.93, 0.94) });
    cursorY -= 34;
  };

  const drawWrapped = (text: string, opts?: { font?: typeof bodyFont; size?: number; color?: ReturnType<typeof rgb> }) => {
    const font = opts?.font ?? bodyFont;
    const size = opts?.size ?? 11;
    const color = opts?.color ?? rgb(0.89, 0.93, 0.98);
    const maxWidth = width - marginX * 2;
    const words = text.split(/\s+/).filter(Boolean);
    let line = "";

    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      const candidateWidth = font.widthOfTextAtSize(candidate, size);
      if (candidateWidth > maxWidth && line) {
        ensureSpace(90);
        page.drawText(line, { x: marginX, y: cursorY, size, font, color });
        cursorY -= lineHeight;
        line = word;
      } else {
        line = candidate;
      }
    }

    if (line) {
      ensureSpace(90);
      page.drawText(line, { x: marginX, y: cursorY, size, font, color });
      cursorY -= lineHeight;
    }
  };

  resetPage();
  page.drawText("TRUE INTENT ANALYZER", { x: marginX, y: height - 70, size: 11, font: monoFont, color: rgb(0.32, 0.96, 0.83) });
  page.drawText("INTELLIGENCE DOSSIER", { x: marginX, y: height - 100, size: 26, font: titleFont, color: rgb(0.95, 0.99, 1) });
  page.drawText(sessionName, { x: marginX, y: height - 130, size: 14, font: bodyFont, color: rgb(0.72, 0.82, 0.96) });
  cursorY = height - 180;

  drawSectionTitle("Executive Summary");
  drawWrapped(dossier.executiveSummary);
  cursorY -= 8;

  drawSectionTitle("Key Findings");
  dossier.keyFindings.forEach(finding => drawWrapped(`• ${finding}`));
  cursorY -= 8;

  drawSectionTitle("Risk Assessment");
  drawWrapped(report.riskAssessment);
  drawWrapped(`Threat Score: ${report.threatScore} / 100 · Trust Score: ${report.trustScore} / 100`, { font: monoFont, color: rgb(0.55, 0.94, 0.89) });
  cursorY -= 8;

  drawSectionTitle("Speaker Profiles");
  dossier.speakerProfiles.forEach(profile => {
    drawWrapped(`${profile.speakerLabel}: ${profile.profileSummary}`, { font: titleFont, size: 11, color: rgb(0.88, 0.96, 1) });
    drawWrapped(`Turns ${profile.totalTurns} · Speaking Time ${profile.speakingTimeLabel} · Deception ${profile.averageDeceptionScore} · Confidence ${profile.averageConfidenceScore} · Aggression ${profile.averageAggressionScore}`);
    if (profile.keyPatterns.length) {
      drawWrapped(`Patterns: ${profile.keyPatterns.join(", ")}`, { font: monoFont, color: rgb(0.51, 0.94, 0.95) });
    }
    cursorY -= 8;
  });

  drawSectionTitle("Flagged Segments");
  dossier.flaggedSegments.forEach(segment => {
    drawWrapped(`${segment.speaker} · ${msToTimestampLabel(segment.startMs) ?? "un-timed"}`, { font: titleFont, size: 11, color: rgb(0.95, 0.78, 0.55) });
    drawWrapped(segment.summary);
    cursorY -= 8;
  });

  drawSectionTitle("Recommended Follow-up Actions");
  dossier.recommendedFollowUpActions.forEach(action => drawWrapped(`• ${action}`));

  return Buffer.from(await pdf.save());
}

function buildRecurringSpeakerFingerprint(profile: SpeakerProfile) {
  const patterns = [...profile.keyPatterns].map(value => value.toLowerCase().trim()).sort().join("|") || "no-patterns";
  const deceptionBand = Math.round(profile.averageDeceptionScore / 10) * 10;
  const confidenceBand = Math.round(profile.averageConfidenceScore / 10) * 10;
  const aggressionBand = Math.round(profile.averageAggressionScore / 10) * 10;
  const evasionBand = Math.round(profile.averageEvasionScore / 10) * 10;
  const hiddenAgendaBand = Math.round(profile.averageHiddenAgendaScore / 10) * 10;

  return [
    profile.dominantSentiment.toLowerCase(),
    `dec-${deceptionBand}`,
    `conf-${confidenceBand}`,
    `agg-${aggressionBand}`,
    `eva-${evasionBand}`,
    `hid-${hiddenAgendaBand}`,
    patterns,
  ].join("::");
}

function deriveRecurringRiskLevel(score: number) {
  if (score >= 85) return "critical" as const;
  if (score >= 70) return "high" as const;
  if (score >= 45) return "watch" as const;
  return "baseline" as const;
}

function normalizeWatchlistText(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function deriveAlertSeverity(score: number): "observe" | "elevated" | "severe" {
  if (score >= 80) return "severe";
  if (score >= 55) return "elevated";
  return "observe";
}

async function emitWatchlistAlertsForTurns(params: {
  ownerUserId: number;
  sessionId: number;
  turns: TranscriptTurn[];
  triggerType: "flagged_turn" | "live_flagged_turn";
  publishLiveEvent?: boolean;
}) {
  const watchlists = await listWatchlistsForOwner(params.ownerUserId);
  if (!watchlists.length || !params.turns.length) {
    return [];
  }

  const subjects = watchlists.flatMap(watchlist =>
    watchlist.subjects.map(subject => ({
      id: subject.id,
      displayName: subject.displayName,
      riskScore: subject.riskScore ?? 0,
      terms: [subject.displayName, ...(subject.aliases ?? [])]
        .map(term => normalizeWatchlistText(term))
        .filter(term => term.length >= 3),
    })),
  );

  const seenKeys = new Set<string>();
  const emittedAlerts: Array<{
    watchlistSubjectId: number;
    segmentId: string;
    title: string;
    message: string;
    severity: "observe" | "elevated" | "severe";
    score: number;
  }> = [];

  for (const turn of params.turns) {
    const normalizedHaystack = normalizeWatchlistText(`${turn.speakerLabel} ${turn.text} ${turn.rationale ?? ""}`);
    if (!normalizedHaystack) {
      continue;
    }

    const turnRiskScore = Math.max(
      turn.deceptionScore,
      turn.hiddenAgendaScore,
      turn.evasionScore,
      Math.round((turn.aggressionScore + turn.hiddenAgendaScore) / 2),
    );
    const shouldAlertForTurn = params.triggerType === "live_flagged_turn" ? turnRiskScore >= 35 : turnRiskScore >= 45;

    if (!shouldAlertForTurn) {
      continue;
    }

    for (const subject of subjects) {
      const matchedTerm = subject.terms.find(term => normalizedHaystack.includes(term));
      if (!matchedTerm) {
        continue;
      }

      const dedupeKey = `${params.sessionId}:${turn.segmentId}:${subject.id}:${params.triggerType}`;
      if (seenKeys.has(dedupeKey)) {
        continue;
      }
      seenKeys.add(dedupeKey);

      const score = Math.max(turnRiskScore, subject.riskScore ?? 0);
      const severity = deriveAlertSeverity(score);
      const title = `Watchlist reappearance: ${subject.displayName}`;
      const message = `${params.triggerType === "live_flagged_turn" ? "Live monitor" : "Session analysis"} detected ${subject.displayName} in ${turn.speakerLabel} at ${turn.startLabel ?? "un-timed"}. Risk score ${score}/100. Transcript excerpt: “${turn.text.slice(0, 220)}${turn.text.length > 220 ? "…" : ""}”`;

      await maybeNotifyForWatchlistAlert({
        ownerUserId: params.ownerUserId,
        sessionId: params.sessionId,
        turnId: null,
        watchlistSubjectId: subject.id,
        title,
        message,
        severity,
        score,
      });

      if (params.publishLiveEvent) {
        publishLiveStreamEvent(params.sessionId, "analysis.updated", {
          kind: "watchlist-alert",
          alert: {
            sessionId: params.sessionId,
            segmentId: turn.segmentId,
            watchlistSubjectId: subject.id,
            watchlistSubjectName: subject.displayName,
            severity,
            score,
            title,
            message,
            speakerLabel: turn.speakerLabel,
            startLabel: turn.startLabel,
          },
        });
      }

      emittedAlerts.push({
        watchlistSubjectId: subject.id,
        segmentId: turn.segmentId,
        title,
        message,
        severity,
        score,
      });
    }
  }

  return emittedAlerts;
}

async function syncRecurringSpeakerProfiles(userId: number, sessionId: number, profiles: SpeakerProfile[]) {
  const [existingProfiles, existingMatches] = await Promise.all([
    listRecurringSpeakerProfiles(userId),
    listRecurringSpeakerMatchesForSession(sessionId),
  ]);

  const existingByFingerprint = new Map(existingProfiles.map(profile => [profile.fingerprint, profile]));
  const syncedSpeakerLabels = new Set(existingMatches.map(match => match.speakerLabel));

  for (const profile of profiles) {
    if (syncedSpeakerLabels.has(profile.speakerLabel)) {
      continue;
    }

    const fingerprint = buildRecurringSpeakerFingerprint(profile);
    const existing = existingByFingerprint.get(fingerprint);
    const aggregateRiskScore = Math.round((profile.averageDeceptionScore + profile.averageAggressionScore + profile.averageHiddenAgendaScore + profile.averageEvasionScore) / 4);
    const totalSessions = Math.max(existing?.totalSessions ?? 0, 0) + 1;
    const totalTurns = (existing?.totalTurns ?? 0) + profile.totalTurns;
    const cumulativeRisk = ((existing?.aggregateRiskScore ?? aggregateRiskScore) * Math.max(existing?.totalSessions ?? 1, 1)) + aggregateRiskScore;
    const normalizedRiskScore = Math.round(cumulativeRisk / Math.max(totalSessions, 1));

    const recurringProfile = await upsertRecurringSpeakerProfile({
      ownerUserId: userId,
      fingerprint,
      displayName: profile.profileSummary.slice(0, 180),
      normalizedSpeakerLabel: profile.speakerLabel,
      riskLevel: deriveRecurringRiskLevel(normalizedRiskScore),
      aggregateRiskScore: normalizedRiskScore,
      totalSessions,
      totalTurns,
      lastSeenAt: new Date().toISOString(),
      profileJson: {
        dominantSentiment: profile.dominantSentiment,
        keyPatterns: profile.keyPatterns,
        profileSummary: profile.profileSummary,
        averageDeceptionScore: profile.averageDeceptionScore,
        averageConfidenceScore: profile.averageConfidenceScore,
        averageAggressionScore: profile.averageAggressionScore,
        averageEvasionScore: profile.averageEvasionScore,
        averageHiddenAgendaScore: profile.averageHiddenAgendaScore,
      },
    });

    if (!recurringProfile) {
      continue;
    }

    await saveRecurringSpeakerMatch({
      recurringProfileId: recurringProfile.id,
      sessionId,
      speakerLabel: profile.speakerLabel,
      confidenceScore: Math.max(50, 100 - Math.abs((existing?.aggregateRiskScore ?? aggregateRiskScore) - aggregateRiskScore)),
      rationale: `Behavioral signature matched ${profile.keyPatterns.slice(0, 3).join(", ") || profile.dominantSentiment} patterns across sessions.`,
    });
  }
}

async function runSessionAnalysis(userId: number, sessionId: number, languageHint?: string) {
  const session = await ensureOwnedSession(userId, sessionId);
  const media = await getSessionMedia(sessionId);

  let turns: TranscriptTurn[] = [];
  let transcriptText = session.transcriptText ?? "";
  let language = session.language ?? null;
  let durationMs = media?.durationMs ?? session.durationMs ?? null;

  if (session.sourceType === "text") {
    turns = parseTranscriptText(transcriptText);
    turns = enrichTurnsHeuristically(await inferSpeakersForTurns(turns));
  } else {
    if (!media?.url) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "No media is attached to this session." });
    }

    const transcription = await transcribeStoredMedia({ audioUrl: media.url, languageHint });
    language = transcription.language;
    transcriptText = transcription.text;
    durationMs = Math.round(transcription.duration * 1000);
    turns = await normalizeWhisperSegments(transcription.segments);
  }

  const report = await analyzeConversation(turns, {
    url: media?.url ?? null,
    mimeType: media?.mimeType ?? null,
    durationMs,
    method: session.sourceType === "text" ? "text-normalization" : "whisper-plus-llm",
  });
  const dossier = buildDossier(report);

  await updateAnalysisSession(sessionId, {
    status: "completed",
    transcriptText,
    language,
    durationMs,
    threatScore: report.threatScore,
    trustScore: report.trustScore,
    riskScore: Math.max(...report.turnSentiments.map(turn => turn.deceptionScore), 0),
    completedAt: new Date().toISOString(),
    errorMessage: null,
  });
  await replaceTranscriptTurns(sessionId, report.turnSentiments);
  await replaceSpeakerProfiles(sessionId, report.speakerHighlights);
  await saveSessionReport(sessionId, report, dossier);
  await syncRecurringSpeakerProfiles(userId, sessionId, report.speakerHighlights);
  const watchlistAlerts = await emitWatchlistAlertsForTurns({
    ownerUserId: userId,
    sessionId,
    turns: report.turnSentiments,
    triggerType: "flagged_turn",
  });
  const notification = await maybeNotifyForHighRisk(userId, sessionId, report);

  return {
    session: await getAnalysisSessionById(userId, sessionId),
    report,
    dossier,
    notification,
    watchlistAlerts,
  };
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  intelligence: router({
    listSessions: protectedProcedure.query(async ({ ctx }) => {
      return listAnalysisSessionsForUser(ctx.user.id);
    }),
    getSession: protectedProcedure.input(sessionIdInput).query(async ({ ctx, input }) => {
      const detail = await getSessionDetail(ctx.user.id, input.sessionId);
      if (!detail) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Analysis session not found." });
      }
      return detail;
    }),
    getSessionReview: protectedProcedure.input(sessionIdInput).query(async ({ ctx, input }) => {
      await ensureSessionAccess(ctx.user, input.sessionId);
      const detail = await getSessionDetailForAuthorizedUser(input.sessionId);
      if (!detail) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Analysis session not found." });
      }
      return detail;
    }),
    getSessionCollaboration: protectedProcedure.input(sessionIdInput).query(async ({ ctx, input }) => {
      await ensureSessionAccess(ctx.user, input.sessionId);
      return getSessionCollaboration(input.sessionId);
    }),
    listSessionAssignments: protectedProcedure.input(sessionIdInput).query(async ({ ctx, input }) => {
      const session = await ensureSessionAccess(ctx.user, input.sessionId);
      if (ctx.user.role !== "admin" && session.userId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only session owners or admins can inspect analyst assignments." });
      }
      return listSessionAnalystAssignments(input.sessionId);
    }),
    listAssignableAnalysts: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin" && ctx.user.role !== "analyst") {
        const ownedSessions = await listAnalysisSessionsForUser(ctx.user.id);
        if (ownedSessions.length === 0) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only analyst-capable users can view assignment rosters." });
        }
      }
      return listAssignableAnalysts();
    }),
    assignAnalyst: protectedProcedure.input(assignAnalystInput).mutation(async ({ ctx, input }) => {
      const session = await ensureSessionAccess(ctx.user, input.sessionId);
      if (ctx.user.role !== "admin" && session.userId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only the session owner or an admin can assign analysts." });
      }

      const assignments = await assignAnalystToSession({
        sessionId: input.sessionId,
        analystUserId: input.analystUserId,
        assignedByUserId: ctx.user.id,
        assignmentRole: input.assignmentRole,
        notes: input.notes,
      });

      await createCollaborationAuditEvent({
        sessionId: input.sessionId,
        artifactType: "assignment",
        actionType: "analyst.assigned",
        actorUserId: ctx.user.id,
        subjectUserId: input.analystUserId,
        payload: {
          assignmentRole: input.assignmentRole ?? "reviewer",
          notes: input.notes ?? null,
        },
      });

      publishLiveStreamEvent(input.sessionId, "analysis.updated", {
        kind: "assignment-updated",
        assignments,
      });

      return { assignments };
    }),
    createSession: protectedProcedure.input(createSessionInput).mutation(async ({ ctx, input }) => {
      return createAnalysisSession({
        userId: ctx.user.id,
        name: input.name,
        sourceType: input.sourceType,
        sourceMode: input.sourceMode,
        transcriptText: input.transcriptText ?? null,
        status: input.sourceType === "text" ? "uploaded" : input.sourceMode === "live" ? "live" : "draft",
      });
    }),
    renameSession: protectedProcedure.input(renameSessionInput).mutation(async ({ ctx, input }) => {
      await ensureOwnedSession(ctx.user.id, input.sessionId);
      return updateAnalysisSession(input.sessionId, { name: input.name });
    }),
    uploadSource: protectedProcedure.input(uploadSourceInput).mutation(async ({ ctx, input }) => {
      const session = await ensureOwnedSession(ctx.user.id, input.sessionId);
      const keyRoot = `${ctx.user.id}/sessions/${input.sessionId}`;

      if (session.sourceType === "text") {
        const normalizedTurns = enrichTurnsHeuristically(await inferSpeakersForTurns(parseTranscriptText(input.transcriptText ?? session.transcriptText ?? "")));
        await updateAnalysisSession(input.sessionId, {
          transcriptText: input.transcriptText ?? session.transcriptText ?? "",
          status: "uploaded",
        });
        await replaceTranscriptTurns(input.sessionId, normalizedTurns);
        return { sessionId: input.sessionId, stored: true, media: null, transcriptTurns: normalizedTurns };
      }

      const storage = await storeBinaryArtifact(`${keyRoot}/source-${crypto.randomUUID()}-${input.fileName}`, input.base64Data, input.mimeType);
      const media = await createOrUpdateSessionMedia({
        sessionId: input.sessionId,
        storageKey: storage.key,
        url: storage.url,
        mimeType: input.mimeType,
        fileName: input.fileName,
        fileSize: input.fileSize,
        durationMs: input.durationMs ?? null,
      });

      await updateAnalysisSession(input.sessionId, {
        status: "uploaded",
        sourceType: input.mimeType.startsWith("video/") ? "video" : "audio",
        sourceMode: "upload",
        durationMs: input.durationMs ?? null,
        transcriptText: input.transcriptText ?? session.transcriptText ?? null,
      });

      return { sessionId: input.sessionId, stored: true, media };
    }),
    analyzeSession: protectedProcedure.input(analyzeSessionInput).mutation(async ({ ctx, input }) => {
      await ensureOwnedSession(ctx.user.id, input.sessionId);
      await updateAnalysisSession(input.sessionId, { status: "processing", errorMessage: null });
      try {
        return await runSessionAnalysis(ctx.user.id, input.sessionId, input.languageHint);
      } catch (error) {
        await updateAnalysisSession(input.sessionId, {
          status: "error",
          errorMessage: error instanceof Error ? error.message : "Unknown analysis failure",
        });
        throw error;
      }
    }),
    getNotificationSettings: protectedProcedure.query(async ({ ctx }) => {
      return getOrCreateNotificationSettings(ctx.user.id);
    }),
    updateNotificationSettings: protectedProcedure.input(notificationSettingsInput).mutation(async ({ ctx, input }) => {
      return updateNotificationSettings(ctx.user.id, {
        deceptionThreshold: input.deceptionThreshold,
        threatThreshold: input.threatThreshold,
        notifyOnHighRisk: input.notifyOnHighRisk ? 1 : 0,
      });
    }),
    exportDossier: protectedProcedure.input(exportInput).mutation(async ({ ctx, input }) => {
      const detail = await getSessionDetail(ctx.user.id, input.sessionId);
      if (!detail) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Analysis session not found." });
      }

      const report = detail.report ? normalizeStoredReport(detail.report) : null;
      const dossier = detail.dossier ?? (report ? buildDossier(report) : null);
      if (!report || !dossier) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Generate an analysis report before exporting the dossier." });
      }

      const keyRoot = `${ctx.user.id}/sessions/${input.sessionId}`;
      if (input.format === "json") {
        const payload = Buffer.from(JSON.stringify({
          session: detail.session,
          report,
          dossier,
          exports: detail.exports,
        }, null, 2));
        const storage = await storagePut(`${keyRoot}/dossier-${Date.now()}.json`, payload, "application/json");
        const exportsList = await saveSessionExport({ sessionId: input.sessionId, format: "json", storageKey: storage.key, url: storage.url });
        return { url: storage.url, format: "json", exports: exportsList };
      }

      const pdfBytes = await renderDossierPdf(detail.session.name, report, dossier);
      const storage = await storagePut(`${keyRoot}/dossier-${Date.now()}.pdf`, pdfBytes, "application/pdf");
      const exportsList = await saveSessionExport({ sessionId: input.sessionId, format: "pdf", storageKey: storage.key, url: storage.url });
      return { url: storage.url, format: "pdf", exports: exportsList };
    }),
    liveStart: protectedProcedure.input(liveStartInput).mutation(async ({ ctx, input }) => {
      return createAnalysisSession({
        userId: ctx.user.id,
        name: input.name,
        sourceType: "audio",
        sourceMode: "live",
        status: "live",
      });
    }),
    liveIssueAccess: protectedProcedure.input(sessionIdInput).mutation(async ({ ctx, input }) => {
      await ensureOwnedSession(ctx.user.id, input.sessionId);
      return issueLiveStreamAccess({
        sessionId: input.sessionId,
        userId: ctx.user.id,
      });
    }),
    liveAppendChunk: protectedProcedure.input(liveChunkInput).mutation(async ({ ctx, input }) => {
      await ensureOwnedSession(ctx.user.id, input.sessionId);
      const keyRoot = `${ctx.user.id}/sessions/${input.sessionId}/live`;
      const storage = await storeBinaryArtifact(`${keyRoot}/chunk-${input.chunkIndex}-${Date.now()}.webm`, input.chunkBase64, input.mimeType);
      const transcription = await transcribeStoredMedia({ audioUrl: storage.url, languageHint: input.languageHint });
      const normalizedChunk = await normalizeWhisperSegments(transcription.segments);
      const shiftedTurns = normalizedChunk.map(turn => ({
        ...turn,
        startMs: turn.startMs === null ? null : turn.startMs + input.startOffsetMs,
        endMs: turn.endMs === null ? null : turn.endMs + input.startOffsetMs,
        startLabel: turn.startMs === null ? null : msToTimestampLabel(turn.startMs + input.startOffsetMs),
        endLabel: turn.endMs === null ? null : msToTimestampLabel(turn.endMs + input.startOffsetMs),
        isPreliminary: true,
      }));

      const current = await getLiveState(input.sessionId);
      const combined = [...(current?.provisionalTranscript ?? []), ...shiftedTurns];
      const diarized = enrichTurnsHeuristically(await inferSpeakersForTurns(combined), true);
      const rollingAnalysis = {
        lastChunkLanguage: transcription.language,
        provisionalThreatScore: Math.max(...diarized.map(turn => Math.round((turn.aggressionScore + turn.hiddenAgendaScore) / 2)), 0),
        provisionalDeceptionScore: Math.max(...diarized.map(turn => turn.deceptionScore), 0),
        recentHighlights: diarized.slice(-4).map(turn => ({
          segmentId: turn.segmentId,
          speakerLabel: turn.speakerLabel,
          startLabel: turn.startLabel,
          deceptionScore: turn.deceptionScore,
          rationale: turn.rationale,
        })),
      };

      const liveState = await upsertLiveState(input.sessionId, diarized, rollingAnalysis);
      const latestTurns = diarized.slice(-6);
      const recentSegmentIds = new Set(shiftedTurns.map(turn => turn.segmentId));
      const recentTurns = diarized.filter(turn => recentSegmentIds.has(turn.segmentId));

      publishLiveStreamEvent(input.sessionId, "turn.appended", {
        chunkIndex: input.chunkIndex,
        latestTurns,
        language: transcription.language,
      });
      publishLiveStreamEvent(input.sessionId, "analysis.updated", {
        kind: "rolling-analysis",
        rollingAnalysis,
      });
      await emitWatchlistAlertsForTurns({
        ownerUserId: ctx.user.id,
        sessionId: input.sessionId,
        turns: recentTurns,
        triggerType: "live_flagged_turn",
        publishLiveEvent: true,
      });

      return {
        liveState,
        latestTurns,
        rollingAnalysis,
      };
    }),
    liveFinalize: protectedProcedure.input(liveFinalizeInput).mutation(async ({ ctx, input }) => {
      await ensureOwnedSession(ctx.user.id, input.sessionId);
      if (input.base64Data && input.fileName && input.mimeType && input.fileSize) {
        const storage = await storeBinaryArtifact(`${ctx.user.id}/sessions/${input.sessionId}/live-final-${crypto.randomUUID()}-${input.fileName}`, input.base64Data, input.mimeType);
        await createOrUpdateSessionMedia({
          sessionId: input.sessionId,
          storageKey: storage.key,
          url: storage.url,
          mimeType: input.mimeType,
          fileName: input.fileName,
          fileSize: input.fileSize,
          durationMs: input.durationMs ?? null,
        });
      }

      await updateAnalysisSession(input.sessionId, {
        status: "processing",
        durationMs: input.durationMs ?? null,
      });

      publishLiveStreamEvent(input.sessionId, "analysis.updated", {
        kind: "finalizing",
        status: "processing",
      });

      const result = await runSessionAnalysis(ctx.user.id, input.sessionId, input.languageHint);
      publishLiveStreamEvent(input.sessionId, "analysis.updated", {
        kind: "completed",
        threatScore: result.report.threatScore,
        trustScore: result.report.trustScore,
        turnCount: result.report.turnSentiments.length,
      });
      closeLiveStreamSession(input.sessionId, "analysis-complete");
      return result;
    }),
    createAnnotation: protectedProcedure.input(collaborationAnnotationInput).mutation(async ({ ctx, input }) => {
      await ensureSessionAccess(ctx.user, input.sessionId);
      const annotations = await createCollaborationAnnotation({
        sessionId: input.sessionId,
        turnId: input.turnId ?? null,
        authorUserId: ctx.user.id,
        title: input.title,
        body: input.body,
        severity: input.severity,
        pinned: input.pinned,
      });
      await createCollaborationAuditEvent({
        sessionId: input.sessionId,
        turnId: input.turnId ?? null,
        artifactType: "annotation",
        artifactId: annotations[0]?.id ?? null,
        actionType: "annotation.created",
        actorUserId: ctx.user.id,
        payload: { title: input.title ?? null, severity: input.severity ?? "medium", pinned: input.pinned ?? false },
      });
      publishLiveStreamEvent(input.sessionId, "annotation.created", {
        annotations,
      });
      return { annotations };
    }),
    createBookmark: protectedProcedure.input(collaborationBookmarkInput).mutation(async ({ ctx, input }) => {
      await ensureSessionAccess(ctx.user, input.sessionId);
      const bookmarks = await createCollaborationBookmark({
        sessionId: input.sessionId,
        turnId: input.turnId ?? null,
        authorUserId: ctx.user.id,
        label: input.label,
        reason: input.reason,
      });
      await createCollaborationAuditEvent({
        sessionId: input.sessionId,
        turnId: input.turnId ?? null,
        artifactType: "bookmark",
        artifactId: bookmarks[0]?.id ?? null,
        actionType: "bookmark.created",
        actorUserId: ctx.user.id,
        payload: { label: input.label, reason: input.reason ?? null },
      });
      publishLiveStreamEvent(input.sessionId, "bookmark.created", {
        bookmarks,
      });
      return { bookmarks };
    }),
    createCaseTag: protectedProcedure.input(collaborationCaseTagInput).mutation(async ({ ctx, input }) => {
      await ensureSessionAccess(ctx.user, input.sessionId);
      const caseTags = await createCollaborationCaseTag({
        sessionId: input.sessionId,
        turnId: input.turnId ?? null,
        authorUserId: ctx.user.id,
        tag: input.tag,
        color: input.color,
      });
      await createCollaborationAuditEvent({
        sessionId: input.sessionId,
        turnId: input.turnId ?? null,
        artifactType: "case_tag",
        artifactId: caseTags[0]?.id ?? null,
        actionType: "case_tag.created",
        actorUserId: ctx.user.id,
        payload: { tag: input.tag, color: input.color ?? null },
      });
      publishLiveStreamEvent(input.sessionId, "case_tag.created", {
        caseTags,
      });
      return { caseTags };
    }),
  }),
  admin: router({
    getAnalytics: adminProcedure.query(async ({ ctx }) => {
      return getAdminAnalytics(ctx.user.id);
    }),
    listWatchlists: adminProcedure.query(async ({ ctx }) => {
      return listWatchlistsForOwner(ctx.user.id);
    }),
    createWatchlist: adminProcedure.input(watchlistInput).mutation(async ({ ctx, input }) => {
      return createWatchlist({
        ownerUserId: ctx.user.id,
        name: input.name,
        description: input.description,
        riskLevel: input.riskLevel,
      });
    }),
    createWatchlistSubject: adminProcedure.input(watchlistSubjectInput).mutation(async ({ input }) => {
      return createWatchlistSubject({
        watchlistId: input.watchlistId,
        displayName: input.displayName,
        aliases: input.aliases,
        notes: input.notes,
        riskScore: input.riskScore,
      });
    }),
    listAlertEvents: adminProcedure.query(async ({ ctx }) => {
      return listWatchlistAlertEventsForOwner(ctx.user.id);
    }),
    forceNotifyOwner: adminProcedure.input(z.object({ title: z.string().min(1).max(1200), content: z.string().min(1).max(20000) })).mutation(async ({ input }) => {
      const delivered = await notifyOwner(input);
      return { delivered };
    }),
  }),
});

export type AppRouter = typeof appRouter;
