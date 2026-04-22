# True Intent Analyzer Architecture

## Product structure

The application will be implemented as an authenticated intelligence dashboard anchored by a persistent sidebar and a mission-control main workspace. The primary user journeys will be ingestion, live capture, active analysis review, historical session retrieval, and intelligence dossier export. The design will use the existing dashboard shell as the structural base, but it will be reworked into a cinematic operations console with a home button logo, glassmorphism panels, glowing neon accents, and high-density analytical widgets.

| Domain area | Purpose | Primary surfaces |
| --- | --- | --- |
| Ingestion | Accept audio, video, and transcript input with validation and storage | Upload dropzone, session creation panel, media metadata cards |
| Live capture | Record microphone input, upload rolling chunks, and surface provisional flags | Live monitor page, waveform strip, rolling transcript stream, alert rail |
| Analysis engine | Convert media and text into normalized turns and intelligence findings | Server pipeline, transcript normalization, LLM report builder |
| Intelligence review | Present micro and macro analysis with playback-linked navigation | Transcript panel, charts, speaker cards, deception timeline, dossier view |
| Persistence | Preserve sessions, report payloads, exports, and notification settings | Session history page, saved analyses, configuration controls |
| Collaboration | Let analysts annotate, bookmark, and case-tag critical turns | Segment annotation drawer, bookmark controls, case tag chips, review filters |
| Escalation | Alert the owner when threat or deception scores cross thresholds | Protected settings, server notifications, flagged segment summaries |
| Admin intelligence | Surface cross-session patterns, watchlists, and recurring risk profiles | Admin dashboard, trend charts, watchlist manager, speaker risk tables |

## Core data model

The data layer should favor a durable session-centered schema. Each analysis session will own media metadata, transcript turns, speaker summaries, report JSON, export artifacts, and live-state metadata. Structured JSON will be used for rich analytical payloads so the UI can evolve without repeated schema churn, while core relational fields remain queryable for lists, filtering, thresholds, and ownership checks.

| Table | Key fields | Notes |
| --- | --- | --- |
| `analysisSessions` | `id`, `userId`, `name`, `status`, `sourceType`, `sourceMode`, `language`, `riskScore`, `trustScore`, `durationMs`, `createdAt` | Root record for each upload or live analysis session |
| `sessionMedia` | `id`, `sessionId`, `storageKey`, `url`, `mimeType`, `fileName`, `fileSize`, `durationMs`, `waveformPeaksJson` | Holds S3-backed media references and playback metadata |
| `transcriptTurns` | `id`, `sessionId`, `segmentId`, `speakerLabel`, `text`, `startMs`, `endMs`, `sentiment`, `deceptionScore`, `confidenceScore`, `analysisJson`, `isPreliminary` | Stable turn-level rows for transcript rendering and charts |
| `speakerProfiles` | `id`, `sessionId`, `speakerLabel`, `totalTurns`, `speakingTimeMs`, `dominantSentiment`, `riskScore`, `profileJson` | Aggregated speaker intelligence summaries |
| `sessionReports` | `id`, `sessionId`, `reportJson`, `dossierJson`, `playbackHighlightsJson`, `timelineJson` | Canonical macro-level report contract |
| `notificationSettings` | `id`, `userId`, `deceptionThreshold`, `threatThreshold`, `notifyOnHighRisk`, `updatedAt` | Configurable escalation policy |
| `sessionExports` | `id`, `sessionId`, `format`, `storageKey`, `url`, `createdAt` | Tracks generated PDF and JSON dossiers |
| `liveSessionState` | `id`, `sessionId`, `lastChunkAt`, `provisionalTranscriptJson`, `rollingAnalysisJson` | Supports realtime partial transcription and intent flagging |
| `segmentAnnotations` | `id`, `sessionId`, `segmentId`, `userId`, `note`, `isBookmark`, `tagsJson`, `createdAt` | Stores analyst annotations, bookmarks, and case tags on transcript turns |
| `speakerWatchlists` | `id`, `ownerUserId`, `speakerLabel`, `displayName`, `riskLevel`, `notes`, `traitsJson` | Lets analysts/admins persist watched speaker profiles across sessions |

## Analysis pipeline

The backend pipeline will branch by source type but converge into one normalized report contract. Text transcript uploads will be parsed directly into turns. Audio and video uploads will first pass through transcription, then segment normalization, speaker labeling, and LLM analysis. Live recording will use the same contract, but it will produce provisional turns during capture and then reconcile them into finalized turns after recording stops. A websocket event layer will sit beside the mutation-based ingestion flow so clients receive `live_state`, `live_turn`, `live_flag`, and `live_complete` events continuously rather than waiting for polling refreshes.

| Stage | Responsibility | Output |
| --- | --- | --- |
| Validation | Verify type, size, ownership, and acceptable ingestion mode | Accepted source descriptor |
| Storage | Upload raw file bytes to object storage and persist metadata | Durable media reference |
| Transcription | Convert audio to text with timestamps and language detection | Segments with start and end timing |
| Diarization normalization | Convert provider output or fallback inference into stable labels `Speaker A`, `Speaker B`, and onward | Timed transcript turns |
| Turn intelligence | Score each turn for deception, evasion, confidence, aggression, emotion, and hidden agenda indicators | Turn analysis payload |
| Session intelligence | Summarize macro intent, power dynamics, trust, key moments, timeline, and recommendations | Report and dossier payload |
| Escalation | Compare session metrics against configurable thresholds and notify the owner if needed | Alert decision and summary |
| Collaboration persistence | Save annotations, bookmarks, and case tags keyed to transcript segments | Analyst review memory and case context |
| Live websocket fanout | Broadcast provisional turns, rolling metrics, and alert spikes to subscribed viewers | Continuous mission-control monitoring |
| Export | Render styled dossier PDF and structured JSON | Downloadable intelligence artifacts |
| Admin aggregation | Compute cross-session risk trends, recurring speaker patterns, and watchlist matches | Intelligence operations dashboard |

## Frontend architecture

The frontend should use a dashboard layout with dedicated routes for Overview, New Analysis, Live Monitor, Session History, and Session Detail. The session detail experience should be split into synchronized panes so that playback, transcript exploration, and charts feel like one coordinated intelligence surface rather than a sequence of static cards.

| Route | Role | Key interactions |
| --- | --- | --- |
| `/` | Command overview | Mission summary, recent sessions, quick actions, system status |
| `/new` | New analysis workflow | Dropzone upload, transcript paste, validation, naming, launch analysis |
| `/live` | Realtime monitor | Microphone capture, waveform, rolling transcript, provisional flags, stop and finalize |
| `/sessions` | History index | Search, filter, resume, duplicate, export |
| `/sessions/:id` | Detailed report | Media playback, click-to-seek transcript, speaker cards, charts, dossier preview |
| `/settings` | Escalation and defaults | Threshold configuration and owner alert policy |
| `/admin` | Cross-session intelligence | Trend detection, watchlists, recurring speaker risk profiles, and operational summaries |

## Intelligence report contract

Every detailed analysis response should return a single enriched payload that supports both live and finalized experiences. Optional fields should prefer `null` over `undefined`, and all transcript turns must include stable segment IDs. Speaker labels must be normalized consistently as `Speaker A`, `Speaker B`, and so forth across the UI, exported dossier, and notifications.

| Field | Purpose |
| --- | --- |
| `media` | Playback URL, mime type, duration, waveform availability, and live/final state |
| `turns` | Ordered transcript turns with timing, speaker label, analysis factors, and provisional state |
| `speakerProfiles` | Aggregated speaker summaries, speaking time, risk, and dominant traits |
| `overview` | Intent summary, trust score, threat score, power dynamic summary, and confidence notes |
| `playbackHighlights` | Jump targets for key deception or escalation moments |
| `charts` | Timeline-ready arrays for emotion, sentiment, deception, and dominance visuals |
| `dossier` | Structured PDF/JSON export source content with sections and recommendations |
| `annotations` | Segment-linked analyst notes, bookmarks, and case tags merged into the review experience |
| `liveStream` | Websocket channel metadata, stream status, and live metric snapshots for continuous monitoring |
| `adminSignals` | Aggregate trends, repeat speaker matches, watchlist hits, and rolling risk summaries for privileged users |

## Delivery strategy

Implementation should begin by extending the schema, websocket event plumbing, and helper functions so the frontend can bind to stable procedures and continuous live updates. Once the backend contract is solid, the UI can layer in the cinematic experience, collaborative review tools, admin-only intelligence surfaces, and synchronized playback behavior. The final hardening pass should focus on Vitest coverage, type safety, websocket lifecycle handling, and realistic empty, loading, error, and permission states.
