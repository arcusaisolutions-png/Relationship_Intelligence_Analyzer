CREATE TABLE `analysis_sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`userId` integer NOT NULL,
	`name` text(255) NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`sourceType` text NOT NULL,
	`sourceMode` text NOT NULL,
	`transcriptText` text,
	`language` text(24),
	`riskScore` integer DEFAULT 0 NOT NULL,
	`threatScore` integer DEFAULT 0 NOT NULL,
	`trustScore` integer DEFAULT 0 NOT NULL,
	`durationMs` integer,
	`errorMessage` text,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`completedAt` text,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `collaboration_annotations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`turnId` integer,
	`authorUserId` integer NOT NULL,
	`title` text(255),
	`body` text NOT NULL,
	`severity` text DEFAULT 'medium' NOT NULL,
	`pinned` integer DEFAULT 0 NOT NULL,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`turnId`) REFERENCES `transcript_turns`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`authorUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `collaboration_audit_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`turnId` integer,
	`artifactType` text NOT NULL,
	`artifactId` integer,
	`actionType` text(64) NOT NULL,
	`actorUserId` integer NOT NULL,
	`subjectUserId` integer,
	`payloadJson` text,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`turnId`) REFERENCES `transcript_turns`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actorUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`subjectUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `collaboration_bookmarks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`turnId` integer,
	`authorUserId` integer NOT NULL,
	`label` text(255) NOT NULL,
	`reason` text,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`turnId`) REFERENCES `transcript_turns`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`authorUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `collaboration_case_tags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`turnId` integer,
	`authorUserId` integer NOT NULL,
	`tag` text(96) NOT NULL,
	`color` text(24),
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`turnId`) REFERENCES `transcript_turns`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`authorUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `live_session_state` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`lastChunkAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`chunkCount` integer DEFAULT 0 NOT NULL,
	`provisionalTranscriptJson` text,
	`rollingAnalysisJson` text,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `live_stream_connections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`userId` integer NOT NULL,
	`channelKey` text(128) NOT NULL,
	`status` text DEFAULT 'connected' NOT NULL,
	`lastEventType` text(64),
	`lastSequence` integer DEFAULT 0 NOT NULL,
	`connectedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`disconnectedAt` text,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `notification_settings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`userId` integer NOT NULL,
	`deceptionThreshold` integer DEFAULT 70 NOT NULL,
	`threatThreshold` integer DEFAULT 75 NOT NULL,
	`notifyOnHighRisk` integer DEFAULT 1 NOT NULL,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `recurring_speaker_matches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`recurringProfileId` integer NOT NULL,
	`sessionId` integer NOT NULL,
	`speakerLabel` text(64) NOT NULL,
	`watchlistSubjectId` integer,
	`confidenceScore` integer DEFAULT 0 NOT NULL,
	`rationale` text,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`recurringProfileId`) REFERENCES `recurring_speaker_profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`watchlistSubjectId`) REFERENCES `watchlist_subjects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `recurring_speaker_profiles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ownerUserId` integer NOT NULL,
	`fingerprint` text(255) NOT NULL,
	`displayName` text(255) NOT NULL,
	`normalizedSpeakerLabel` text(64),
	`riskLevel` text DEFAULT 'baseline' NOT NULL,
	`aggregateRiskScore` integer DEFAULT 0 NOT NULL,
	`totalSessions` integer DEFAULT 0 NOT NULL,
	`totalTurns` integer DEFAULT 0 NOT NULL,
	`lastSeenAt` text,
	`profileJson` text,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`ownerUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `session_analyst_assignments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`analystUserId` integer NOT NULL,
	`assignedByUserId` integer NOT NULL,
	`assignmentRole` text DEFAULT 'reviewer' NOT NULL,
	`notes` text,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`analystUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assignedByUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `session_exports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`format` text NOT NULL,
	`storageKey` text(512) NOT NULL,
	`url` text NOT NULL,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `session_media` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`storageKey` text(512),
	`url` text,
	`mimeType` text(128),
	`fileName` text(255),
	`fileSize` integer,
	`durationMs` integer,
	`waveformPeaksJson` text,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `session_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`reportJson` text NOT NULL,
	`dossierJson` text,
	`playbackHighlightsJson` text,
	`timelineJson` text,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `speaker_profiles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`speakerLabel` text(64) NOT NULL,
	`totalTurns` integer DEFAULT 0 NOT NULL,
	`speakingTimeMs` integer DEFAULT 0 NOT NULL,
	`dominantSentiment` text(24),
	`riskScore` integer DEFAULT 0 NOT NULL,
	`profileJson` text,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `transcript_turns` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sessionId` integer NOT NULL,
	`orderIndex` integer NOT NULL,
	`segmentId` text(96) NOT NULL,
	`speakerLabel` text(64) NOT NULL,
	`text` text NOT NULL,
	`startMs` integer,
	`endMs` integer,
	`startLabel` text(16),
	`endLabel` text(16),
	`sentiment` text(24),
	`emotionalState` text(64),
	`deceptionScore` integer DEFAULT 0 NOT NULL,
	`confidenceScore` integer DEFAULT 0 NOT NULL,
	`aggressionScore` integer DEFAULT 0 NOT NULL,
	`evasionScore` integer DEFAULT 0 NOT NULL,
	`hiddenAgendaScore` integer DEFAULT 0 NOT NULL,
	`rationale` text,
	`cuesJson` text,
	`analysisJson` text,
	`isPreliminary` integer DEFAULT 0 NOT NULL,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`openId` text(64) NOT NULL,
	`name` text,
	`email` text(320),
	`loginMethod` text(64),
	`role` text DEFAULT 'user' NOT NULL,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`lastSignedIn` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_openId_unique` ON `users` (`openId`);--> statement-breakpoint
CREATE TABLE `watchlist_alert_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ownerUserId` integer NOT NULL,
	`sessionId` integer NOT NULL,
	`turnId` integer,
	`watchlistSubjectId` integer,
	`recurringProfileId` integer,
	`triggerType` text NOT NULL,
	`title` text(255) NOT NULL,
	`message` text NOT NULL,
	`severity` text DEFAULT 'observe' NOT NULL,
	`score` integer DEFAULT 0 NOT NULL,
	`delivered` integer DEFAULT 0 NOT NULL,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`ownerUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sessionId`) REFERENCES `analysis_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`turnId`) REFERENCES `transcript_turns`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`watchlistSubjectId`) REFERENCES `watchlist_subjects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recurringProfileId`) REFERENCES `recurring_speaker_profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `watchlist_subjects` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`watchlistId` integer NOT NULL,
	`displayName` text(255) NOT NULL,
	`aliasJson` text,
	`notes` text,
	`riskScore` integer DEFAULT 0 NOT NULL,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`watchlistId`) REFERENCES `watchlists`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `watchlists` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ownerUserId` integer NOT NULL,
	`name` text(255) NOT NULL,
	`description` text,
	`riskLevel` text DEFAULT 'observe' NOT NULL,
	`createdAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updatedAt` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	FOREIGN KEY (`ownerUserId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
