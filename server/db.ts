import { and, asc, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import * as schema from "../drizzle/schema";
const {
  analysisSessions,
  collaborationAnnotations,
  collaborationAuditEvents,
  collaborationBookmarks,
  collaborationCaseTags,
  liveSessionState,
  liveStreamConnections,
  notificationSettings,
  recurringSpeakerMatches,
  recurringSpeakerProfiles,
  sessionAnalystAssignments,
  sessionExports,
  sessionMedia,
  sessionReports,
  speakerProfiles,
  transcriptTurns,
  users,
  watchlistAlertEvents,
  watchlists,
  watchlistSubjects,
} = schema;

import type {
  InsertAnalysisSession,
  InsertCollaborationAuditEventRecord,
  InsertLiveStreamConnectionRecord,
  InsertNotificationSettingsRecord,
  InsertRecurringSpeakerMatchRecord,
  InsertRecurringSpeakerProfileRecord,
  InsertSessionAnalystAssignmentRecord,
  InsertSessionExportRecord,
  InsertSessionMedia,
  InsertSessionReportRecord,
  InsertSpeakerProfileRecord,
  InsertTranscriptTurnRecord,
  InsertUser,
  InsertWatchlistAlertEventRecord,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import type { DossierDocument, IntelligenceReport, SpeakerProfile, TranscriptTurn } from "./intelligence";

let _db: ReturnType<typeof drizzle> | null = null;

function safeJsonParse<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function serialize(value: unknown) {
  return JSON.stringify(value ?? null);
}

export function isSchemaAvailabilityError(error: unknown) {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  
  if (message.includes("doesn't exist") && message.match(/\btable\b/)) return true;
  if (message.includes("no such table")) return true;
  if (message.includes("unknown column")) return true;
  
  return false;
}

function warnSchemaFallback(scope: string, error: unknown) {
  console.warn(`[Database] ${scope} fallback activated:`, error instanceof Error ? error.message : error);
}

async function insertAndGetId<T extends { id: number }>(
  insertPromise: Promise<unknown>,
  fallbackQuery: () => Promise<T | undefined>,
): Promise<number> {
  const result = await insertPromise as { insertId?: number };
  const insertId = Number(result?.insertId ?? 0);
  if (insertId > 0) return insertId;
  const record = await fallbackQuery();
  if (!record?.id) {
    throw new Error("Insert completed but no record ID could be resolved.");
  }
  return record.id;
}

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(createClient({ url: process.env.DATABASE_URL! }), { schema });
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date().toISOString();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date().toISOString();
    }

    await db.insert(users).values(values).onConflictDoUpdate({
      target: users.openId,
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createAnalysisSession(input: InsertAnalysisSession) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const id = await insertAndGetId(
    db.insert(analysisSessions).values(input),
    async () => {
      const rows = await db.select().from(analysisSessions).where(and(eq(analysisSessions.userId, input.userId!), eq(analysisSessions.name, input.name!))).orderBy(desc(analysisSessions.id)).limit(1);
      return rows[0];
    },
  );

  const rows = await db.select().from(analysisSessions).where(eq(analysisSessions.id, id)).limit(1);
  return rows[0];
}

export async function updateAnalysisSession(sessionId: number, updates: Partial<InsertAnalysisSession>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(analysisSessions).set(updates).where(eq(analysisSessions.id, sessionId));
  const rows = await db.select().from(analysisSessions).where(eq(analysisSessions.id, sessionId)).limit(1);
  return rows[0];
}

export async function createOrUpdateSessionMedia(input: InsertSessionMedia) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const existing = await db.select().from(sessionMedia).where(eq(sessionMedia.sessionId, input.sessionId!)).orderBy(desc(sessionMedia.id)).limit(1);
  if (existing[0]) {
    await db.update(sessionMedia).set(input).where(eq(sessionMedia.id, existing[0].id));
    const rows = await db.select().from(sessionMedia).where(eq(sessionMedia.id, existing[0].id)).limit(1);
    return rows[0];
  }

  const id = await insertAndGetId(
    db.insert(sessionMedia).values(input),
    async () => {
      const rows = await db.select().from(sessionMedia).where(eq(sessionMedia.sessionId, input.sessionId!)).orderBy(desc(sessionMedia.id)).limit(1);
      return rows[0];
    },
  );

  const rows = await db.select().from(sessionMedia).where(eq(sessionMedia.id, id)).limit(1);
  return rows[0];
}

export async function replaceTranscriptTurns(sessionId: number, turns: TranscriptTurn[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(transcriptTurns).where(eq(transcriptTurns.sessionId, sessionId));
  if (!turns.length) return [];

  const values: InsertTranscriptTurnRecord[] = turns.map((turn, index) => ({
    sessionId,
    orderIndex: index,
    segmentId: turn.segmentId,
    speakerLabel: turn.speakerLabel,
    text: turn.text,
    startMs: turn.startMs,
    endMs: turn.endMs,
    startLabel: turn.startLabel,
    endLabel: turn.endLabel,
    sentiment: turn.sentiment,
    emotionalState: turn.emotionalState,
    deceptionScore: turn.deceptionScore,
    confidenceScore: turn.confidenceScore,
    aggressionScore: turn.aggressionScore,
    evasionScore: turn.evasionScore,
    hiddenAgendaScore: turn.hiddenAgendaScore,
    rationale: turn.rationale,
    cuesJson: serialize(turn.cues),
    analysisJson: serialize(turn.analysis),
    isPreliminary: turn.isPreliminary ? 1 : 0,
  }));

  await db.insert(transcriptTurns).values(values);
  return getTranscriptTurns(sessionId);
}

export async function getTranscriptTurns(sessionId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(transcriptTurns).where(eq(transcriptTurns.sessionId, sessionId)).orderBy(asc(transcriptTurns.orderIndex));
  return rows.map(row => ({
    segmentId: row.segmentId,
    speakerLabel: row.speakerLabel,
    text: row.text,
    startMs: row.startMs ?? null,
    endMs: row.endMs ?? null,
    startLabel: row.startLabel ?? null,
    endLabel: row.endLabel ?? null,
    sentiment: (row.sentiment as TranscriptTurn["sentiment"]) ?? "neutral",
    emotionalState: row.emotionalState ?? "guarded",
    deceptionScore: row.deceptionScore,
    confidenceScore: row.confidenceScore,
    aggressionScore: row.aggressionScore,
    evasionScore: row.evasionScore,
    hiddenAgendaScore: row.hiddenAgendaScore,
    rationale: row.rationale ?? "",
    cues: safeJsonParse<string[]>(row.cuesJson, []),
    analysis: safeJsonParse<Record<string, unknown>>(row.analysisJson, {}),
    isPreliminary: Boolean(row.isPreliminary),
  } satisfies TranscriptTurn));
}

export async function replaceSpeakerProfiles(sessionId: number, profiles: SpeakerProfile[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(speakerProfiles).where(eq(speakerProfiles.sessionId, sessionId));
  if (!profiles.length) return [];

  const values: InsertSpeakerProfileRecord[] = profiles.map(profile => ({
    sessionId,
    speakerLabel: profile.speakerLabel,
    totalTurns: profile.totalTurns,
    speakingTimeMs: profile.speakingTimeMs,
    dominantSentiment: profile.dominantSentiment,
    riskScore: Math.round((profile.averageDeceptionScore + profile.averageHiddenAgendaScore + profile.averageAggressionScore) / 3),
    profileJson: serialize(profile),
  }));

  await db.insert(speakerProfiles).values(values);
  return getSpeakerProfiles(sessionId);
}

export async function getSpeakerProfiles(sessionId: number) {
  const db = await getDb();
  if (!db) return [] as SpeakerProfile[];
  const rows = await db.select().from(speakerProfiles).where(eq(speakerProfiles.sessionId, sessionId)).orderBy(asc(speakerProfiles.id));
  return rows.map(row => safeJsonParse<SpeakerProfile>(row.profileJson, {
    speakerLabel: row.speakerLabel,
    totalTurns: row.totalTurns,
    speakingTimeMs: row.speakingTimeMs,
    speakingTimeLabel: "00:00",
    dominantSentiment: (row.dominantSentiment as SpeakerProfile["dominantSentiment"]) ?? "neutral",
    averageDeceptionScore: row.riskScore,
    averageConfidenceScore: 0,
    averageAggressionScore: 0,
    averageEvasionScore: 0,
    averageHiddenAgendaScore: 0,
    keyPatterns: [],
    profileSummary: "",
  }));
}

export async function saveSessionReport(sessionId: number, report: IntelligenceReport, dossier: DossierDocument) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const payload: InsertSessionReportRecord = {
    sessionId,
    reportJson: serialize(report),
    dossierJson: serialize(dossier),
    playbackHighlightsJson: serialize(report.playbackHighlights),
    timelineJson: serialize(report.timeline),
  };

  const existing = await db.select().from(sessionReports).where(eq(sessionReports.sessionId, sessionId)).limit(1);
  if (existing[0]) {
    await db.update(sessionReports).set(payload).where(eq(sessionReports.id, existing[0].id));
  } else {
    await db.insert(sessionReports).values(payload);
  }

  return getSessionReport(sessionId);
}

export async function getSessionReport(sessionId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(sessionReports).where(eq(sessionReports.sessionId, sessionId)).limit(1);
  if (!rows[0]) return null;
  return {
    report: safeJsonParse<IntelligenceReport | null>(rows[0].reportJson, null),
    dossier: safeJsonParse<DossierDocument | null>(rows[0].dossierJson, null),
    playbackHighlights: safeJsonParse(rows[0].playbackHighlightsJson, []),
    timeline: safeJsonParse(rows[0].timelineJson, []),
  };
}

export async function getAnalysisSessionById(userId: number, sessionId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(analysisSessions).where(and(eq(analysisSessions.id, sessionId), eq(analysisSessions.userId, userId))).limit(1);
  return rows[0] ?? null;
}

export async function getAnyAnalysisSessionById(sessionId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(analysisSessions).where(eq(analysisSessions.id, sessionId)).limit(1);
  return rows[0] ?? null;
}

export async function isUserAssignedToSession(sessionId: number, userId: number) {
  const db = await getDb();
  if (!db) return false;
  const rows = await db
    .select()
    .from(sessionAnalystAssignments)
    .where(
      and(
        eq(sessionAnalystAssignments.sessionId, sessionId),
        eq(sessionAnalystAssignments.analystUserId, userId),
      ),
    )
    .limit(1);
  return Boolean(rows[0]);
}

export async function listAnalysisSessionsForUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(analysisSessions).where(eq(analysisSessions.userId, userId)).orderBy(desc(analysisSessions.updatedAt));
  return rows;
}

export async function getSessionMedia(sessionId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(sessionMedia).where(eq(sessionMedia.sessionId, sessionId)).orderBy(desc(sessionMedia.id)).limit(1);
  return rows[0] ?? null;
}

export async function getSessionDetailForAuthorizedUser(sessionId: number) {
  const session = await getAnyAnalysisSessionById(sessionId);
  if (!session) return null;

  const [media, turns, reportBundle, profiles, exportsList, liveState, collaboration, recurringMatches, alertEvents] = await Promise.all([
    getSessionMedia(sessionId),
    getTranscriptTurns(sessionId),
    getSessionReport(sessionId),
    getSpeakerProfiles(sessionId),
    listSessionExports(sessionId),
    getLiveState(sessionId),
    getSessionCollaboration(sessionId),
    listRecurringSpeakerMatchesForSession(sessionId),
    listWatchlistAlertEventsForSession(sessionId),
  ]);

  return {
    session,
    media,
    turns,
    profiles,
    report: reportBundle?.report ?? null,
    dossier: reportBundle?.dossier ?? null,
    exports: exportsList,
    liveState,
    collaboration,
    recurringMatches,
    alertEvents,
  };
}

export async function getSessionDetail(userId: number, sessionId: number) {
  const session = await getAnalysisSessionById(userId, sessionId);
  if (!session) return null;
  return getSessionDetailForAuthorizedUser(sessionId);
}

export async function getOrCreateNotificationSettings(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await db.select().from(notificationSettings).where(eq(notificationSettings.userId, userId)).orderBy(desc(notificationSettings.id)).limit(1);
  if (existing[0]) return existing[0];

  const payload: InsertNotificationSettingsRecord = {
    userId,
    deceptionThreshold: 70,
    threatThreshold: 75,
    notifyOnHighRisk: 1,
  };
  const id = await insertAndGetId(
    db.insert(notificationSettings).values(payload),
    async () => {
      const rows = await db.select().from(notificationSettings).where(eq(notificationSettings.userId, userId)).orderBy(desc(notificationSettings.id)).limit(1);
      return rows[0];
    },
  );
  const rows = await db.select().from(notificationSettings).where(eq(notificationSettings.id, id)).limit(1);
  return rows[0];
}

export async function updateNotificationSettings(userId: number, updates: Partial<InsertNotificationSettingsRecord>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await getOrCreateNotificationSettings(userId);
  await db.update(notificationSettings).set(updates).where(eq(notificationSettings.id, existing.id));
  const rows = await db.select().from(notificationSettings).where(eq(notificationSettings.id, existing.id)).limit(1);
  return rows[0];
}

export async function saveSessionExport(input: InsertSessionExportRecord) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.insert(sessionExports).values(input);
  return listSessionExports(input.sessionId!);
}

export async function listSessionExports(sessionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(sessionExports).where(eq(sessionExports.sessionId, sessionId)).orderBy(desc(sessionExports.id));
}

export async function upsertLiveState(sessionId: number, provisionalTranscript: TranscriptTurn[], rollingAnalysis: Record<string, unknown>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await db.select().from(liveSessionState).where(eq(liveSessionState.sessionId, sessionId)).orderBy(desc(liveSessionState.id)).limit(1);
  const payload = {
    sessionId,
    lastChunkAt: new Date().toISOString(),
    chunkCount: (existing[0]?.chunkCount ?? 0) + 1,
    provisionalTranscriptJson: serialize(provisionalTranscript),
    rollingAnalysisJson: serialize(rollingAnalysis),
  };

  if (existing[0]) {
    await db.update(liveSessionState).set(payload).where(eq(liveSessionState.id, existing[0].id));
  } else {
    await db.insert(liveSessionState).values(payload);
  }

  return getLiveState(sessionId);
}

export async function getLiveState(sessionId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(liveSessionState).where(eq(liveSessionState.sessionId, sessionId)).orderBy(desc(liveSessionState.id)).limit(1);
  if (!rows[0]) return null;
  return {
    id: rows[0].id,
    sessionId: rows[0].sessionId,
    lastChunkAt: rows[0].lastChunkAt,
    chunkCount: rows[0].chunkCount,
    provisionalTranscript: safeJsonParse<TranscriptTurn[]>(rows[0].provisionalTranscriptJson, []),
    rollingAnalysis: safeJsonParse<Record<string, unknown>>(rows[0].rollingAnalysisJson, {}),
  };
}

export async function createLiveStreamConnection(input: {
  sessionId: number;
  userId: number;
  channelKey: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const payload: InsertLiveStreamConnectionRecord = {
    sessionId: input.sessionId,
    userId: input.userId,
    channelKey: input.channelKey,
    status: "connected",
    lastEventType: "connection.ready",
    lastSequence: 0,
    disconnectedAt: null,
  };

  const existing = await db
    .select()
    .from(liveStreamConnections)
    .where(
      and(
        eq(liveStreamConnections.sessionId, input.sessionId),
        eq(liveStreamConnections.userId, input.userId),
        eq(liveStreamConnections.channelKey, input.channelKey),
      ),
    )
    .orderBy(desc(liveStreamConnections.id))
    .limit(1);

  if (existing[0]) {
    await db.update(liveStreamConnections).set(payload).where(eq(liveStreamConnections.id, existing[0].id));
  } else {
    await db.insert(liveStreamConnections).values(payload);
  }

  const rows = await db
    .select()
    .from(liveStreamConnections)
    .where(
      and(
        eq(liveStreamConnections.sessionId, input.sessionId),
        eq(liveStreamConnections.userId, input.userId),
        eq(liveStreamConnections.channelKey, input.channelKey),
      ),
    )
    .orderBy(desc(liveStreamConnections.id))
    .limit(1);

  return rows[0] ?? null;
}

export async function markLiveStreamConnectionEvent(input: {
  sessionId: number;
  channelKey: string;
  eventType: string;
  sequence: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(liveStreamConnections)
    .set({
      lastEventType: input.eventType,
      lastSequence: input.sequence,
    })
    .where(
      and(
        eq(liveStreamConnections.sessionId, input.sessionId),
        eq(liveStreamConnections.channelKey, input.channelKey),
      ),
    );

  const rows = await db
    .select()
    .from(liveStreamConnections)
    .where(
      and(
        eq(liveStreamConnections.sessionId, input.sessionId),
        eq(liveStreamConnections.channelKey, input.channelKey),
      ),
    )
    .orderBy(desc(liveStreamConnections.id))
    .limit(1);

  return rows[0] ?? null;
}

export async function closeLiveStreamConnection(input: {
  sessionId: number;
  userId: number;
  channelKey: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(liveStreamConnections)
    .set({
      status: "closed",
      disconnectedAt: new Date().toISOString(),
    })
    .where(
      and(
        eq(liveStreamConnections.sessionId, input.sessionId),
        eq(liveStreamConnections.userId, input.userId),
        eq(liveStreamConnections.channelKey, input.channelKey),
      ),
    );

  const rows = await db
    .select()
    .from(liveStreamConnections)
    .where(
      and(
        eq(liveStreamConnections.sessionId, input.sessionId),
        eq(liveStreamConnections.userId, input.userId),
        eq(liveStreamConnections.channelKey, input.channelKey),
      ),
    )
    .orderBy(desc(liveStreamConnections.id))
    .limit(1);

  return rows[0] ?? null;
}

export async function listLiveStreamConnections(sessionId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(liveStreamConnections)
    .where(eq(liveStreamConnections.sessionId, sessionId))
    .orderBy(desc(liveStreamConnections.updatedAt), desc(liveStreamConnections.id));
}

async function getUserSummary(userId: number | null | undefined) {
  if (!userId) return null;
  const db = await getDb();
  if (!db) return null;

  const rows = await db
    .select({
      id: users.id,
      openId: users.openId,
      name: users.name,
      email: users.email,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  return rows[0] ?? null;
}

export async function listAssignableAnalysts() {
  const db = await getDb();
  if (!db) return [];

  const rows = await db
    .select({
      id: users.id,
      openId: users.openId,
      name: users.name,
      email: users.email,
      role: users.role,
      lastSignedIn: users.lastSignedIn,
    })
    .from(users)
    .orderBy(desc(users.lastSignedIn), desc(users.id));

  return rows.filter(row => row.role === "analyst" || row.role === "admin");
}

export async function listSessionAnalystAssignments(sessionId: number) {
  const db = await getDb();
  if (!db) return [];

  try {
    const rows = await db
      .select()
      .from(sessionAnalystAssignments)
      .where(eq(sessionAnalystAssignments.sessionId, sessionId))
      .orderBy(desc(sessionAnalystAssignments.updatedAt), desc(sessionAnalystAssignments.id));

    const usersById = new Map<number, Awaited<ReturnType<typeof getUserSummary>>>();
    for (const userId of Array.from(new Set(rows.flatMap(row => [row.analystUserId, row.assignedByUserId])))) {
      usersById.set(userId, await getUserSummary(userId));
    }

    return rows.map(row => ({
      ...row,
      analyst: usersById.get(row.analystUserId) ?? null,
      assignedBy: usersById.get(row.assignedByUserId) ?? null,
    }));
  } catch (error) {
    if (isSchemaAvailabilityError(error)) {
      warnSchemaFallback("Session analyst assignments", error);
      return [];
    }
    throw error;
  }
}

export async function assignAnalystToSession(input: {
  sessionId: number;
  analystUserId: number;
  assignedByUserId: number;
  assignmentRole?: "lead" | "reviewer" | "observer";
  notes?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const payload: InsertSessionAnalystAssignmentRecord = {
    sessionId: input.sessionId,
    analystUserId: input.analystUserId,
    assignedByUserId: input.assignedByUserId,
    assignmentRole: input.assignmentRole ?? "reviewer",
    notes: input.notes ?? null,
  };

  try {
    const existing = await db
      .select()
      .from(sessionAnalystAssignments)
      .where(
        and(
          eq(sessionAnalystAssignments.sessionId, input.sessionId),
          eq(sessionAnalystAssignments.analystUserId, input.analystUserId),
        ),
      )
      .orderBy(desc(sessionAnalystAssignments.id))
      .limit(1);

    if (existing[0]) {
      await db.update(sessionAnalystAssignments).set(payload).where(eq(sessionAnalystAssignments.id, existing[0].id));
    } else {
      await db.insert(sessionAnalystAssignments).values(payload);
    }
  } catch (error) {
    if (isSchemaAvailabilityError(error)) {
      warnSchemaFallback("Assign analyst", error);
      return [];
    }
    throw error;
  }

  return listSessionAnalystAssignments(input.sessionId);
}

export async function createCollaborationAuditEvent(input: {
  sessionId: number;
  turnId?: number | null;
  artifactType: "annotation" | "bookmark" | "case_tag" | "assignment" | "alert";
  artifactId?: number | null;
  actionType: string;
  actorUserId: number;
  subjectUserId?: number | null;
  payload?: Record<string, unknown> | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const payload: InsertCollaborationAuditEventRecord = {
    sessionId: input.sessionId,
    turnId: input.turnId ?? null,
    artifactType: input.artifactType,
    artifactId: input.artifactId ?? null,
    actionType: input.actionType,
    actorUserId: input.actorUserId,
    subjectUserId: input.subjectUserId ?? null,
    payloadJson: serialize(input.payload ?? null),
  };

  try {
    await db.insert(collaborationAuditEvents).values(payload);
  } catch (error) {
    if (isSchemaAvailabilityError(error)) {
      warnSchemaFallback("Collaboration audit events", error);
      return [];
    }
    throw error;
  }
  return listCollaborationAuditEvents(input.sessionId);
}

export async function listCollaborationAuditEvents(sessionId: number) {
  const db = await getDb();
  if (!db) return [];

  try {
    const rows = await db
      .select()
      .from(collaborationAuditEvents)
      .where(eq(collaborationAuditEvents.sessionId, sessionId))
      .orderBy(desc(collaborationAuditEvents.id));

    const userIds = new Set<number>();
    rows.forEach(row => {
      userIds.add(row.actorUserId);
      if (row.subjectUserId) userIds.add(row.subjectUserId);
    });

    const usersById = new Map<number, Awaited<ReturnType<typeof getUserSummary>>>();
    for (const userId of Array.from(userIds)) {
      usersById.set(userId, await getUserSummary(userId));
    }

    return rows.map(row => ({
      ...row,
      payload: safeJsonParse<Record<string, unknown> | null>(row.payloadJson, null),
      actor: usersById.get(row.actorUserId) ?? null,
      subject: row.subjectUserId ? usersById.get(row.subjectUserId) ?? null : null,
    }));
  } catch (error) {
    if (isSchemaAvailabilityError(error)) {
      warnSchemaFallback("Collaboration audit trail", error);
      return [];
    }
    throw error;
  }
}

export async function createCollaborationAnnotation(input: {
  sessionId: number;
  turnId?: number | null;
  authorUserId: number;
  title?: string | null;
  body: string;
  severity?: "low" | "medium" | "high" | "critical";
  pinned?: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(collaborationAnnotations).values({
    sessionId: input.sessionId,
    turnId: input.turnId ?? null,
    authorUserId: input.authorUserId,
    title: input.title ?? null,
    body: input.body,
    severity: input.severity ?? "medium",
    pinned: input.pinned ? 1 : 0,
  });

  return listCollaborationAnnotations(input.sessionId);
}

export async function listCollaborationAnnotations(sessionId: number) {
  const db = await getDb();
  if (!db) return [];

  const rows = await db
    .select()
    .from(collaborationAnnotations)
    .where(eq(collaborationAnnotations.sessionId, sessionId))
    .orderBy(desc(collaborationAnnotations.pinned), desc(collaborationAnnotations.updatedAt), desc(collaborationAnnotations.id));

  return rows.map(row => ({
    ...row,
    pinned: Boolean(row.pinned),
  }));
}

export async function createCollaborationBookmark(input: {
  sessionId: number;
  turnId?: number | null;
  authorUserId: number;
  label: string;
  reason?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(collaborationBookmarks).values({
    sessionId: input.sessionId,
    turnId: input.turnId ?? null,
    authorUserId: input.authorUserId,
    label: input.label,
    reason: input.reason ?? null,
  });

  return listCollaborationBookmarks(input.sessionId);
}

export async function listCollaborationBookmarks(sessionId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(collaborationBookmarks)
    .where(eq(collaborationBookmarks.sessionId, sessionId))
    .orderBy(desc(collaborationBookmarks.id));
}

export async function createCollaborationCaseTag(input: {
  sessionId: number;
  turnId?: number | null;
  authorUserId: number;
  tag: string;
  color?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(collaborationCaseTags).values({
    sessionId: input.sessionId,
    turnId: input.turnId ?? null,
    authorUserId: input.authorUserId,
    tag: input.tag,
    color: input.color ?? null,
  });

  return listCollaborationCaseTags(input.sessionId);
}

export async function listCollaborationCaseTags(sessionId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(collaborationCaseTags)
    .where(eq(collaborationCaseTags.sessionId, sessionId))
    .orderBy(desc(collaborationCaseTags.id));
}

export async function getSessionCollaboration(sessionId: number) {
  const [annotations, bookmarks, caseTags, assignments, auditTrail, alertEvents] = await Promise.all([
    listCollaborationAnnotations(sessionId),
    listCollaborationBookmarks(sessionId),
    listCollaborationCaseTags(sessionId),
    listSessionAnalystAssignments(sessionId),
    listCollaborationAuditEvents(sessionId),
    listWatchlistAlertEventsForSession(sessionId),
  ]);

  return {
    annotations,
    bookmarks,
    caseTags,
    assignments,
    auditTrail,
    alertEvents,
  };
}

export async function createWatchlist(input: {
  ownerUserId: number;
  name: string;
  description?: string | null;
  riskLevel?: "observe" | "elevated" | "severe";
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(watchlists).values({
    ownerUserId: input.ownerUserId,
    name: input.name,
    description: input.description ?? null,
    riskLevel: input.riskLevel ?? "observe",
  });

  return listWatchlistsForOwner(input.ownerUserId);
}

export async function createWatchlistSubject(input: {
  watchlistId: number;
  displayName: string;
  aliases?: string[];
  notes?: string | null;
  riskScore?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.insert(watchlistSubjects).values({
    watchlistId: input.watchlistId,
    displayName: input.displayName,
    aliasJson: serialize(input.aliases ?? []),
    notes: input.notes ?? null,
    riskScore: input.riskScore ?? 0,
  });

  const rows = await db
    .select()
    .from(watchlistSubjects)
    .where(eq(watchlistSubjects.watchlistId, input.watchlistId))
    .orderBy(desc(watchlistSubjects.updatedAt), desc(watchlistSubjects.id));

  return rows.map(row => ({
    ...row,
    aliases: safeJsonParse<string[]>(row.aliasJson, []),
  }));
}

export async function listWatchlistsForOwner(ownerUserId: number) {
  const db = await getDb();
  if (!db) return [];

  const lists = await db
    .select()
    .from(watchlists)
    .where(eq(watchlists.ownerUserId, ownerUserId))
    .orderBy(desc(watchlists.updatedAt), desc(watchlists.id));

  const listsWithSubjects = await Promise.all(
    lists.map(async list => {
      const subjects = await db
        .select()
        .from(watchlistSubjects)
        .where(eq(watchlistSubjects.watchlistId, list.id))
        .orderBy(desc(watchlistSubjects.updatedAt), desc(watchlistSubjects.id));

      return {
        ...list,
        subjects: subjects.map(subject => ({
          ...subject,
          aliases: safeJsonParse<string[]>(subject.aliasJson, []),
        })),
      };
    }),
  );

  return listsWithSubjects;
}

export async function createWatchlistAlertEvent(input: {
  ownerUserId: number;
  sessionId: number;
  turnId?: number | null;
  watchlistSubjectId?: number | null;
  recurringProfileId?: number | null;
  triggerType: "recurring_speaker" | "flagged_turn" | "live_flagged_turn";
  title: string;
  message: string;
  severity?: "observe" | "elevated" | "severe";
  score?: number;
  delivered?: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const payload: InsertWatchlistAlertEventRecord = {
    ownerUserId: input.ownerUserId,
    sessionId: input.sessionId,
    turnId: input.turnId ?? null,
    watchlistSubjectId: input.watchlistSubjectId ?? null,
    recurringProfileId: input.recurringProfileId ?? null,
    triggerType: input.triggerType,
    title: input.title,
    message: input.message,
    severity: input.severity ?? "observe",
    score: input.score ?? 0,
    delivered: input.delivered ? 1 : 0,
  };

  try {
    await db.insert(watchlistAlertEvents).values(payload);
    const rows = await db.select().from(watchlistAlertEvents).orderBy(desc(watchlistAlertEvents.id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    if (isSchemaAvailabilityError(error)) {
      warnSchemaFallback("Watchlist alert events", error);
      return null;
    }
    throw error;
  }
}

async function enrichWatchlistAlertEvents(rows: Array<typeof watchlistAlertEvents.$inferSelect>) {
  const subjectIds = new Set<number>();
  const recurringIds = new Set<number>();
  rows.forEach(row => {
    if (row.watchlistSubjectId) subjectIds.add(row.watchlistSubjectId);
    if (row.recurringProfileId) recurringIds.add(row.recurringProfileId);
  });

  const subjectMap = new Map<number, string>();
  const recurringMap = new Map<number, string>();

  const db = await getDb();
  if (!db) return rows.map(row => ({ ...row, delivered: Boolean(row.delivered) }));

  for (const subjectId of Array.from(subjectIds)) {
    const subject = await db.select().from(watchlistSubjects).where(eq(watchlistSubjects.id, subjectId)).limit(1);
    if (subject[0]) subjectMap.set(subjectId, subject[0].displayName);
  }

  for (const recurringId of Array.from(recurringIds)) {
    const recurring = await db.select().from(recurringSpeakerProfiles).where(eq(recurringSpeakerProfiles.id, recurringId)).limit(1);
    if (recurring[0]) recurringMap.set(recurringId, recurring[0].displayName);
  }

  return rows.map(row => ({
    ...row,
    delivered: Boolean(row.delivered),
    watchlistSubjectName: row.watchlistSubjectId ? subjectMap.get(row.watchlistSubjectId) ?? null : null,
    recurringProfileName: row.recurringProfileId ? recurringMap.get(row.recurringProfileId) ?? null : null,
  }));
}

export async function listWatchlistAlertEventsForSession(sessionId: number) {
  const db = await getDb();
  if (!db) return [];

  try {
    const rows = await db
      .select()
      .from(watchlistAlertEvents)
      .where(eq(watchlistAlertEvents.sessionId, sessionId))
      .orderBy(desc(watchlistAlertEvents.id));

    return enrichWatchlistAlertEvents(rows);
  } catch (error) {
    if (isSchemaAvailabilityError(error)) {
      warnSchemaFallback("Session watchlist alerts", error);
      return [];
    }
    throw error;
  }
}

export async function listWatchlistAlertEventsForOwner(ownerUserId: number) {
  const db = await getDb();
  if (!db) return [];

  try {
    const rows = await db
      .select()
      .from(watchlistAlertEvents)
      .where(eq(watchlistAlertEvents.ownerUserId, ownerUserId))
      .orderBy(desc(watchlistAlertEvents.id));

    return enrichWatchlistAlertEvents(rows);
  } catch (error) {
    if (isSchemaAvailabilityError(error)) {
      warnSchemaFallback("Owner watchlist alerts", error);
      return [];
    }
    throw error;
  }
}

export async function upsertRecurringSpeakerProfile(input: {
  ownerUserId: number;
  fingerprint: string;
  displayName: string;
  normalizedSpeakerLabel?: string | null;
  riskLevel?: "baseline" | "watch" | "high" | "critical";
  aggregateRiskScore: number;
  totalSessions?: number;
  totalTurns?: number;
  lastSeenAt?: string | null;
  profileJson?: Record<string, unknown> | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const existing = await db
    .select()
    .from(recurringSpeakerProfiles)
    .where(
      and(
        eq(recurringSpeakerProfiles.ownerUserId, input.ownerUserId),
        eq(recurringSpeakerProfiles.fingerprint, input.fingerprint),
      ),
    )
    .orderBy(desc(recurringSpeakerProfiles.id))
    .limit(1);

  const payload: InsertRecurringSpeakerProfileRecord = {
    ownerUserId: input.ownerUserId,
    fingerprint: input.fingerprint,
    displayName: input.displayName,
    normalizedSpeakerLabel: input.normalizedSpeakerLabel ?? null,
    riskLevel: input.riskLevel ?? "baseline",
    aggregateRiskScore: input.aggregateRiskScore,
    totalSessions: input.totalSessions ?? 1,
    totalTurns: input.totalTurns ?? 0,
    lastSeenAt: input.lastSeenAt ?? new Date().toISOString(),
    profileJson: serialize(input.profileJson ?? null),
  };

  if (existing[0]) {
    await db.update(recurringSpeakerProfiles).set(payload).where(eq(recurringSpeakerProfiles.id, existing[0].id));
  } else {
    await db.insert(recurringSpeakerProfiles).values(payload);
  }

  const rows = await db
    .select()
    .from(recurringSpeakerProfiles)
    .where(
      and(
        eq(recurringSpeakerProfiles.ownerUserId, input.ownerUserId),
        eq(recurringSpeakerProfiles.fingerprint, input.fingerprint),
      ),
    )
    .orderBy(desc(recurringSpeakerProfiles.id))
    .limit(1);

  return rows[0] ?? null;
}

export async function saveRecurringSpeakerMatch(input: {
  recurringProfileId: number;
  sessionId: number;
  speakerLabel: string;
  watchlistSubjectId?: number | null;
  confidenceScore: number;
  rationale?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const payload: InsertRecurringSpeakerMatchRecord = {
    recurringProfileId: input.recurringProfileId,
    sessionId: input.sessionId,
    speakerLabel: input.speakerLabel,
    watchlistSubjectId: input.watchlistSubjectId ?? null,
    confidenceScore: input.confidenceScore,
    rationale: input.rationale ?? null,
  };

  await db.insert(recurringSpeakerMatches).values(payload);
  return listRecurringSpeakerMatchesForSession(input.sessionId);
}

export async function listRecurringSpeakerProfiles(ownerUserId: number) {
  const db = await getDb();
  if (!db) return [];

  const rows = await db
    .select()
    .from(recurringSpeakerProfiles)
    .where(eq(recurringSpeakerProfiles.ownerUserId, ownerUserId))
    .orderBy(desc(recurringSpeakerProfiles.aggregateRiskScore), desc(recurringSpeakerProfiles.updatedAt), desc(recurringSpeakerProfiles.id));

  return rows.map(row => ({
    ...row,
    profile: safeJsonParse<Record<string, unknown> | null>(row.profileJson, null),
  }));
}

export async function listRecurringSpeakerMatchesForSession(sessionId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(recurringSpeakerMatches)
    .where(eq(recurringSpeakerMatches.sessionId, sessionId))
    .orderBy(desc(recurringSpeakerMatches.confidenceScore), desc(recurringSpeakerMatches.id));
}

export async function listRecurringSpeakerMatchesForOwner(ownerUserId: number) {
  const db = await getDb();
  if (!db) return [];

  const sessions = await listAnalysisSessionsForUser(ownerUserId);
  const ownedSessionIds = new Set(sessions.map(session => session.id));
  const rows = await db.select().from(recurringSpeakerMatches).orderBy(desc(recurringSpeakerMatches.id));
  return rows.filter(row => ownedSessionIds.has(row.sessionId));
}

export async function getAdminAnalytics(ownerUserId: number) {
  const [sessions, watchlistBundle, recurringProfiles, recurringMatches, alertEvents] = await Promise.all([
    listAnalysisSessionsForUser(ownerUserId),
    listWatchlistsForOwner(ownerUserId),
    listRecurringSpeakerProfiles(ownerUserId),
    listRecurringSpeakerMatchesForOwner(ownerUserId),
    listWatchlistAlertEventsForOwner(ownerUserId),
  ]);

  const totalSessions = sessions.length;
  const averageRiskScore = totalSessions
    ? Math.round(sessions.reduce((sum, session) => sum + (session.riskScore ?? 0), 0) / totalSessions)
    : 0;
  const averageThreatScore = totalSessions
    ? Math.round(sessions.reduce((sum, session) => sum + (session.threatScore ?? 0), 0) / totalSessions)
    : 0;
  const completedSessions = sessions.filter(session => session.status === "completed").length;
  const liveSessions = sessions.filter(session => session.status === "live").length;
  const highRiskSessions = sessions.filter(session => Math.max(session.riskScore ?? 0, session.threatScore ?? 0) >= 75).length;

  const sourceDistribution = sessions.reduce<Record<string, number>>((accumulator, session) => {
    accumulator[session.sourceType] = (accumulator[session.sourceType] ?? 0) + 1;
    return accumulator;
  }, { audio: 0, video: 0, text: 0 });

  const statusDistribution = sessions.reduce<Record<string, number>>((accumulator, session) => {
    accumulator[session.status] = (accumulator[session.status] ?? 0) + 1;
    return accumulator;
  }, {});

  const riskTimeline = sessions
    .map(session => ({
      sessionId: session.id,
      sessionName: session.name,
      createdAt: session.createdAt ? new Date(session.createdAt).getTime() : null,
      riskScore: session.riskScore ?? 0,
      threatScore: session.threatScore ?? 0,
      trustScore: session.trustScore ?? 0,
      status: session.status,
      sourceType: session.sourceType,
    }))
    .sort((left, right) => (left.createdAt ?? 0) - (right.createdAt ?? 0));

  const watchlistSubjectsById = new Map<number, { displayName: string; riskScore: number }>();
  watchlistBundle.forEach(list => {
    list.subjects.forEach(subject => {
      watchlistSubjectsById.set(subject.id, {
        displayName: subject.displayName,
        riskScore: subject.riskScore,
      });
    });
  });

  const recurringProfilesById = new Map<number, (typeof recurringProfiles)[number]>();
  recurringProfiles.forEach(profile => recurringProfilesById.set(profile.id, profile));
  const sessionsById = new Map<number, (typeof sessions)[number]>();
  sessions.forEach(session => sessionsById.set(session.id, session));

  const watchlistAlerts = recurringMatches
    .filter(match => Boolean(match.watchlistSubjectId))
    .map(match => {
      const recurring = recurringProfilesById.get(match.recurringProfileId);
      const subject = match.watchlistSubjectId ? watchlistSubjectsById.get(match.watchlistSubjectId) : null;
      const session = sessionsById.get(match.sessionId);

      return {
        recurringProfileId: match.recurringProfileId,
        speakerLabel: match.speakerLabel,
        confidenceScore: match.confidenceScore,
        rationale: match.rationale,
        sessionId: match.sessionId,
        sessionName: session?.name ?? `Session ${match.sessionId}`,
        sessionRiskScore: session?.riskScore ?? 0,
        displayName: recurring?.displayName ?? match.speakerLabel,
        watchlistSubject: subject?.displayName ?? "Unknown subject",
        watchlistRiskScore: subject?.riskScore ?? 0,
      };
    })
    .sort((left, right) => (right.confidenceScore + right.sessionRiskScore) - (left.confidenceScore + left.sessionRiskScore))
    .slice(0, 12);

  return {
    summary: {
      totalSessions,
      completedSessions,
      liveSessions,
      highRiskSessions,
      averageRiskScore,
      averageThreatScore,
      totalWatchlists: watchlistBundle.length,
      totalRecurringProfiles: recurringProfiles.length,
      totalWatchlistAlerts: watchlistAlerts.length,
      totalOwnerAlertEvents: alertEvents.length,
    },
    sourceDistribution,
    statusDistribution,
    riskTimeline,
    watchlists: watchlistBundle,
    recurringProfiles,
    watchlistAlerts,
    recentAlertEvents: alertEvents.slice(0, 16),
  };
}
