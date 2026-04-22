import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = sqliteTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: text("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: text("email", { length: 320 }),
  loginMethod: text("loginMethod", { length: 64 }),
  role: text("role", { enum: ["user", "analyst", "admin"] }).default("user").notNull(),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
  lastSignedIn: text("lastSignedIn").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
});

export const analysisSessions = sqliteTable("analysis_sessions", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull().references(() => users.id),
  name: text("name", { length: 255 }).notNull(),
  status: text("status", { enum: ["draft", "uploaded", "processing", "completed", "error", "live"] }).default("draft").notNull(),
  sourceType: text("sourceType", { enum: ["audio", "video", "text"] }).notNull(),
  sourceMode: text("sourceMode", { enum: ["upload", "live", "text"] }).notNull(),
  transcriptText: text("transcriptText"),
  language: text("language", { length: 24 }),
  riskScore: integer("riskScore").default(0).notNull(),
  threatScore: integer("threatScore").default(0).notNull(),
  trustScore: integer("trustScore").default(0).notNull(),
  durationMs: integer("durationMs"),
  errorMessage: text("errorMessage"),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
  completedAt: text("completedAt"),
});

export const sessionMedia = sqliteTable("session_media", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  storageKey: text("storageKey", { length: 512 }),
  url: text("url"),
  mimeType: text("mimeType", { length: 128 }),
  fileName: text("fileName", { length: 255 }),
  fileSize: integer("fileSize"),
  durationMs: integer("durationMs"),
  waveformPeaksJson: text("waveformPeaksJson"),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const transcriptTurns = sqliteTable("transcript_turns", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  orderIndex: integer("orderIndex").notNull(),
  segmentId: text("segmentId", { length: 96 }).notNull(),
  speakerLabel: text("speakerLabel", { length: 64 }).notNull(),
  text: text("text").notNull(),
  startMs: integer("startMs"),
  endMs: integer("endMs"),
  startLabel: text("startLabel", { length: 16 }),
  endLabel: text("endLabel", { length: 16 }),
  sentiment: text("sentiment", { length: 24 }),
  emotionalState: text("emotionalState", { length: 64 }),
  deceptionScore: integer("deceptionScore").default(0).notNull(),
  confidenceScore: integer("confidenceScore").default(0).notNull(),
  aggressionScore: integer("aggressionScore").default(0).notNull(),
  evasionScore: integer("evasionScore").default(0).notNull(),
  hiddenAgendaScore: integer("hiddenAgendaScore").default(0).notNull(),
  rationale: text("rationale"),
  cuesJson: text("cuesJson"),
  analysisJson: text("analysisJson"),
  isPreliminary: integer("isPreliminary").default(0).notNull(),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const speakerProfiles = sqliteTable("speaker_profiles", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  speakerLabel: text("speakerLabel", { length: 64 }).notNull(),
  totalTurns: integer("totalTurns").default(0).notNull(),
  speakingTimeMs: integer("speakingTimeMs").default(0).notNull(),
  dominantSentiment: text("dominantSentiment", { length: 24 }),
  riskScore: integer("riskScore").default(0).notNull(),
  profileJson: text("profileJson"),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const sessionReports = sqliteTable("session_reports", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  reportJson: text("reportJson").notNull(),
  dossierJson: text("dossierJson"),
  playbackHighlightsJson: text("playbackHighlightsJson"),
  timelineJson: text("timelineJson"),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const notificationSettings = sqliteTable("notification_settings", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull().references(() => users.id),
  deceptionThreshold: integer("deceptionThreshold").default(70).notNull(),
  threatThreshold: integer("threatThreshold").default(75).notNull(),
  notifyOnHighRisk: integer("notifyOnHighRisk").default(1).notNull(),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const sessionExports = sqliteTable("session_exports", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  format: text("format", { enum: ["pdf", "json"] }).notNull(),
  storageKey: text("storageKey", { length: 512 }).notNull(),
  url: text("url").notNull(),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
});

export const liveSessionState = sqliteTable("live_session_state", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  lastChunkAt: text("lastChunkAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  chunkCount: integer("chunkCount").default(0).notNull(),
  provisionalTranscriptJson: text("provisionalTranscriptJson"),
  rollingAnalysisJson: text("rollingAnalysisJson"),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const liveStreamConnections = sqliteTable("live_stream_connections", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  userId: integer("userId").notNull().references(() => users.id),
  channelKey: text("channelKey", { length: 128 }).notNull(),
  status: text("status", { enum: ["connected", "closed"] }).default("connected").notNull(),
  lastEventType: text("lastEventType", { length: 64 }),
  lastSequence: integer("lastSequence").default(0).notNull(),
  connectedAt: text("connectedAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  disconnectedAt: text("disconnectedAt"),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const collaborationAnnotations = sqliteTable("collaboration_annotations", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  turnId: integer("turnId").references(() => transcriptTurns.id),
  authorUserId: integer("authorUserId").notNull().references(() => users.id),
  title: text("title", { length: 255 }),
  body: text("body").notNull(),
  severity: text("severity", { enum: ["low", "medium", "high", "critical"] }).default("medium").notNull(),
  pinned: integer("pinned").default(0).notNull(),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const collaborationBookmarks = sqliteTable("collaboration_bookmarks", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  turnId: integer("turnId").references(() => transcriptTurns.id),
  authorUserId: integer("authorUserId").notNull().references(() => users.id),
  label: text("label", { length: 255 }).notNull(),
  reason: text("reason"),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
});

export const collaborationCaseTags = sqliteTable("collaboration_case_tags", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  turnId: integer("turnId").references(() => transcriptTurns.id),
  authorUserId: integer("authorUserId").notNull().references(() => users.id),
  tag: text("tag", { length: 96 }).notNull(),
  color: text("color", { length: 24 }),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
});

export const sessionAnalystAssignments = sqliteTable("session_analyst_assignments", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  analystUserId: integer("analystUserId").notNull().references(() => users.id),
  assignedByUserId: integer("assignedByUserId").notNull().references(() => users.id),
  assignmentRole: text("assignmentRole", { enum: ["lead", "reviewer", "observer"] }).default("reviewer").notNull(),
  notes: text("notes"),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const collaborationAuditEvents = sqliteTable("collaboration_audit_events", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  turnId: integer("turnId").references(() => transcriptTurns.id),
  artifactType: text("artifactType", { enum: ["annotation", "bookmark", "case_tag", "assignment", "alert"] }).notNull(),
  artifactId: integer("artifactId"),
  actionType: text("actionType", { length: 64 }).notNull(),
  actorUserId: integer("actorUserId").notNull().references(() => users.id),
  subjectUserId: integer("subjectUserId").references(() => users.id),
  payloadJson: text("payloadJson"),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
});

export const watchlistAlertEvents = sqliteTable("watchlist_alert_events", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  ownerUserId: integer("ownerUserId").notNull().references(() => users.id),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  turnId: integer("turnId").references(() => transcriptTurns.id),
  watchlistSubjectId: integer("watchlistSubjectId").references(() => watchlistSubjects.id),
  recurringProfileId: integer("recurringProfileId").references(() => recurringSpeakerProfiles.id),
  triggerType: text("triggerType", { enum: ["recurring_speaker", "flagged_turn", "live_flagged_turn"] }).notNull(),
  title: text("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  severity: text("severity", { enum: ["observe", "elevated", "severe"] }).default("observe").notNull(),
  score: integer("score").default(0).notNull(),
  delivered: integer("delivered").default(0).notNull(),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
});

export const watchlists = sqliteTable("watchlists", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  ownerUserId: integer("ownerUserId").notNull().references(() => users.id),
  name: text("name", { length: 255 }).notNull(),
  description: text("description"),
  riskLevel: text("riskLevel", { enum: ["observe", "elevated", "severe"] }).default("observe").notNull(),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const watchlistSubjects = sqliteTable("watchlist_subjects", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  watchlistId: integer("watchlistId").notNull().references(() => watchlists.id),
  displayName: text("displayName", { length: 255 }).notNull(),
  aliasJson: text("aliasJson"),
  notes: text("notes"),
  riskScore: integer("riskScore").default(0).notNull(),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const recurringSpeakerProfiles = sqliteTable("recurring_speaker_profiles", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  ownerUserId: integer("ownerUserId").notNull().references(() => users.id),
  fingerprint: text("fingerprint", { length: 255 }).notNull(),
  displayName: text("displayName", { length: 255 }).notNull(),
  normalizedSpeakerLabel: text("normalizedSpeakerLabel", { length: 64 }),
  riskLevel: text("riskLevel", { enum: ["baseline", "watch", "high", "critical"] }).default("baseline").notNull(),
  aggregateRiskScore: integer("aggregateRiskScore").default(0).notNull(),
  totalSessions: integer("totalSessions").default(0).notNull(),
  totalTurns: integer("totalTurns").default(0).notNull(),
  lastSeenAt: text("lastSeenAt"),
  profileJson: text("profileJson"),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
  updatedAt: text("updatedAt").default(sql`(CURRENT_TIMESTAMP)`).$onUpdate(() => new Date().toISOString()).notNull(),
});

export const recurringSpeakerMatches = sqliteTable("recurring_speaker_matches", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  recurringProfileId: integer("recurringProfileId").notNull().references(() => recurringSpeakerProfiles.id),
  sessionId: integer("sessionId").notNull().references(() => analysisSessions.id),
  speakerLabel: text("speakerLabel", { length: 64 }).notNull(),
  watchlistSubjectId: integer("watchlistSubjectId").references(() => watchlistSubjects.id),
  confidenceScore: integer("confidenceScore").default(0).notNull(),
  rationale: text("rationale"),
  createdAt: text("createdAt").default(sql`(CURRENT_TIMESTAMP)`).notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type AnalysisSession = typeof analysisSessions.$inferSelect;
export type InsertAnalysisSession = typeof analysisSessions.$inferInsert;
export type SessionMedia = typeof sessionMedia.$inferSelect;
export type InsertSessionMedia = typeof sessionMedia.$inferInsert;
export type TranscriptTurnRecord = typeof transcriptTurns.$inferSelect;
export type InsertTranscriptTurnRecord = typeof transcriptTurns.$inferInsert;
export type SpeakerProfileRecord = typeof speakerProfiles.$inferSelect;
export type InsertSpeakerProfileRecord = typeof speakerProfiles.$inferInsert;
export type SessionReportRecord = typeof sessionReports.$inferSelect;
export type InsertSessionReportRecord = typeof sessionReports.$inferInsert;
export type NotificationSettingsRecord = typeof notificationSettings.$inferSelect;
export type InsertNotificationSettingsRecord = typeof notificationSettings.$inferInsert;
export type SessionExportRecord = typeof sessionExports.$inferSelect;
export type InsertSessionExportRecord = typeof sessionExports.$inferInsert;
export type LiveSessionStateRecord = typeof liveSessionState.$inferSelect;
export type InsertLiveSessionStateRecord = typeof liveSessionState.$inferInsert;
export type LiveStreamConnectionRecord = typeof liveStreamConnections.$inferSelect;
export type InsertLiveStreamConnectionRecord = typeof liveStreamConnections.$inferInsert;
export type CollaborationAnnotationRecord = typeof collaborationAnnotations.$inferSelect;
export type InsertCollaborationAnnotationRecord = typeof collaborationAnnotations.$inferInsert;
export type CollaborationBookmarkRecord = typeof collaborationBookmarks.$inferSelect;
export type InsertCollaborationBookmarkRecord = typeof collaborationBookmarks.$inferInsert;
export type CollaborationCaseTagRecord = typeof collaborationCaseTags.$inferSelect;
export type InsertCollaborationCaseTagRecord = typeof collaborationCaseTags.$inferInsert;
export type SessionAnalystAssignmentRecord = typeof sessionAnalystAssignments.$inferSelect;
export type InsertSessionAnalystAssignmentRecord = typeof sessionAnalystAssignments.$inferInsert;
export type CollaborationAuditEventRecord = typeof collaborationAuditEvents.$inferSelect;
export type InsertCollaborationAuditEventRecord = typeof collaborationAuditEvents.$inferInsert;
export type WatchlistAlertEventRecord = typeof watchlistAlertEvents.$inferSelect;
export type InsertWatchlistAlertEventRecord = typeof watchlistAlertEvents.$inferInsert;
export type WatchlistRecord = typeof watchlists.$inferSelect;
export type InsertWatchlistRecord = typeof watchlists.$inferInsert;
export type WatchlistSubjectRecord = typeof watchlistSubjects.$inferSelect;
export type InsertWatchlistSubjectRecord = typeof watchlistSubjects.$inferInsert;
export type RecurringSpeakerProfileRecord = typeof recurringSpeakerProfiles.$inferSelect;
export type InsertRecurringSpeakerProfileRecord = typeof recurringSpeakerProfiles.$inferInsert;
export type RecurringSpeakerMatchRecord = typeof recurringSpeakerMatches.$inferSelect;
export type InsertRecurringSpeakerMatchRecord = typeof recurringSpeakerMatches.$inferInsert;
