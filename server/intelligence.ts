import { invokeLLM } from "./_core/llm";
import type { WhisperSegment } from "./_core/voiceTranscription";

export type Sentiment = "positive" | "negative" | "neutral" | "mixed";

export type TranscriptTurn = {
  segmentId: string;
  speakerLabel: string;
  text: string;
  startMs: number | null;
  endMs: number | null;
  startLabel: string | null;
  endLabel: string | null;
  sentiment: Sentiment;
  emotionalState: string;
  deceptionScore: number;
  confidenceScore: number;
  aggressionScore: number;
  evasionScore: number;
  hiddenAgendaScore: number;
  rationale: string;
  cues: string[];
  analysis: Record<string, unknown>;
  isPreliminary: boolean;
};

export type SpeakerProfile = {
  speakerLabel: string;
  totalTurns: number;
  speakingTimeMs: number;
  speakingTimeLabel: string;
  dominantSentiment: Sentiment;
  averageDeceptionScore: number;
  averageConfidenceScore: number;
  averageAggressionScore: number;
  averageEvasionScore: number;
  averageHiddenAgendaScore: number;
  keyPatterns: string[];
  profileSummary: string;
};

export type PlaybackHighlight = {
  id: string;
  label: string;
  speaker: string;
  startMs: number | null;
  endMs: number | null;
  summary: string;
  sentiment: Sentiment;
};

export type ReportTimelinePoint = {
  segmentId: string;
  speakerLabel: string;
  label: string;
  startMs: number | null;
  deceptionScore: number;
  aggressionScore: number;
  confidenceScore: number;
  evasionScore: number;
  hiddenAgendaScore: number;
  sentiment: Sentiment;
  emotionalState: string;
};

export type RelationshipHealth = {
  compatibilityScore: number;
  sentimentAlignment: number;
  dynamicSummary: string;
};

export type ResolutionStep = {
  step: string;
  rationale: string;
  speakerTarget: string | null;
};

export type IntelligenceReport = {
  intentSummary: string;
  powerDynamics: string;
  trustScore: number;
  threatScore: number;
  riskAssessment: string;
  recommendedFollowUpActions: string[];
  keyFindings: string[];
  relationshipHealth?: RelationshipHealth;
  resolutionRoadmap?: ResolutionStep[];
  keyDeceptionMoments: Array<{
    segmentId: string;
    speakerLabel: string;
    summary: string;
    score: number;
    startMs: number | null;
    endMs: number | null;
  }>;
  behavioralPatternTimeline: Array<{
    title: string;
    summary: string;
    startMs: number | null;
    endMs: number | null;
    speakerLabel: string;
  }>;
  diarization: {
    available: boolean;
    method: string;
    speakerCount: number;
    segmentCount: number;
    timelineCoverageSeconds: number;
  };
  media: {
    available: boolean;
    url: string | null;
    mimeType: string | null;
    durationMs: number | null;
    transcriptLinked: boolean;
  };
  speakerHighlights: SpeakerProfile[];
  playbackHighlights: PlaybackHighlight[];
  turnSentiments: TranscriptTurn[];
  charts: {
    emotionTimeline: Array<{ label: string; speakerLabel: string; emotionalState: string; intensity: number; startMs: number | null }>;
    speakerDominance: Array<{ speakerLabel: string; value: number }>;
    deceptionHeatmap: Array<{ label: string; speakerLabel: string; deceptionScore: number; aggressionScore: number; evasionScore: number }>;
    sentimentArc: Array<{ label: string; speakerLabel: string; sentimentValue: number }>;
  };
  timeline: ReportTimelinePoint[];
};

export type DossierDocument = {
  title: string;
  executiveSummary: string;
  speakerProfiles: SpeakerProfile[];
  keyFindings: string[];
  riskAssessment: string;
  recommendedFollowUpActions: string[];
  flaggedSegments: PlaybackHighlight[];
};

const MAX_SCORE = 100;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function clamp(value: number, min = 0, max = MAX_SCORE) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function average(values: number[]) {
  if (!values.length) return 0;
  return clamp(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function uniq<T>(values: T[]) {
  return Array.from(new Set(values));
}

export function msToTimestampLabel(ms: number | null): string | null {
  if (ms === null || Number.isNaN(ms)) return null;
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function parseTimestampToMs(label: string): number | null {
  const clean = label.trim();
  const parts = clean.split(":").map(Number);
  if (parts.some(part => Number.isNaN(part))) return null;
  if (parts.length === 2) {
    return (parts[0]! * 60 + parts[1]!) * 1000;
  }
  if (parts.length === 3) {
    return (parts[0]! * 3600 + parts[1]! * 60 + parts[2]!) * 1000;
  }
  return null;
}

function makeSpeakerLabel(index: number) {
  const safeIndex = Math.max(0, index);
  const letter = LETTERS[safeIndex] ?? `X${safeIndex + 1}`;
  return `Speaker ${letter}`;
}

function normalizeSpeakerConvention(rawSpeakers: string[]) {
  const map = new Map<string, string>();
  rawSpeakers.forEach(raw => {
    const normalized = raw.trim().replace(/\s+/g, " ").toLowerCase();
    if (!map.has(normalized)) {
      map.set(normalized, makeSpeakerLabel(map.size));
    }
  });
  return map;
}

function baseTurn(input: Partial<TranscriptTurn> & Pick<TranscriptTurn, "segmentId" | "speakerLabel" | "text">): TranscriptTurn {
  return {
    segmentId: input.segmentId,
    speakerLabel: input.speakerLabel,
    text: input.text.trim(),
    startMs: input.startMs ?? null,
    endMs: input.endMs ?? null,
    startLabel: input.startLabel ?? msToTimestampLabel(input.startMs ?? null),
    endLabel: input.endLabel ?? msToTimestampLabel(input.endMs ?? null),
    sentiment: input.sentiment ?? "neutral",
    emotionalState: input.emotionalState ?? "guarded",
    deceptionScore: clamp(input.deceptionScore ?? 0),
    confidenceScore: clamp(input.confidenceScore ?? 50),
    aggressionScore: clamp(input.aggressionScore ?? 0),
    evasionScore: clamp(input.evasionScore ?? 0),
    hiddenAgendaScore: clamp(input.hiddenAgendaScore ?? 0),
    rationale: input.rationale ?? "Initial transcript normalization completed.",
    cues: input.cues ?? [],
    analysis: input.analysis ?? {},
    isPreliminary: input.isPreliminary ?? false,
  };
}

function tokenizeTranscriptParagraphs(text: string) {
  return text
    .split(/\n{2,}/)
    .map(item => item.trim())
    .filter(Boolean);
}

export function parseTranscriptText(rawText: string): TranscriptTurn[] {
  const text = rawText.trim();
  if (!text) return [];

  const lines = text.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const timestampRegex = /^([^\[:]{1,64})\s*\[(\d{1,2}:\d{2}(?::\d{2})?)(?:\s*-\s*(\d{1,2}:\d{2}(?::\d{2})?))?\]\s*:?\s*(.+)$/i;
  const speakerRegex = /^([^:]{1,64}):\s+(.+)$/;

  const timestampMatches = lines
    .map((line, index) => ({ line, index, match: line.match(timestampRegex) }))
    .filter(item => item.match);

  if (timestampMatches.length >= 1) {
    const speakerMap = normalizeSpeakerConvention(timestampMatches.map(item => item.match?.[1] ?? "Speaker"));
    return timestampMatches.map(({ match, index }) => {
      const rawSpeaker = match?.[1]?.trim() ?? "Speaker";
      const speakerLabel = speakerMap.get(rawSpeaker.toLowerCase()) ?? makeSpeakerLabel(index % 2);
      const startMs = parseTimestampToMs(match?.[2] ?? "") ?? null;
      const endMs = parseTimestampToMs(match?.[3] ?? "") ?? null;
      return baseTurn({
        segmentId: `segment-${index + 1}`,
        speakerLabel,
        text: match?.[4] ?? "",
        startMs,
        endMs,
      });
    });
  }

  const speakerMatches = lines
    .map((line, index) => ({ line, index, match: line.match(speakerRegex) }))
    .filter(item => item.match);

  if (speakerMatches.length >= 2) {
    const speakerMap = normalizeSpeakerConvention(speakerMatches.map(item => item.match?.[1] ?? "Speaker"));
    return speakerMatches.map(({ match, index }) => {
      const rawSpeaker = match?.[1]?.trim() ?? `Speaker ${index + 1}`;
      const speakerLabel = speakerMap.get(rawSpeaker.toLowerCase()) ?? makeSpeakerLabel(index % 2);
      return baseTurn({
        segmentId: `segment-${index + 1}`,
        speakerLabel,
        text: match?.[2] ?? "",
      });
    });
  }

  return tokenizeTranscriptParagraphs(text).map((paragraph, index) =>
    baseTurn({
      segmentId: `segment-${index + 1}`,
      speakerLabel: makeSpeakerLabel(index % 2),
      text: paragraph,
    }),
  );
}

function heuristicSignals(text: string) {
  const lower = text.toLowerCase();
  const cues: string[] = [];

  const countMatches = (phrases: string[]) =>
    phrases.reduce((total, phrase) => total + (lower.includes(phrase) ? 1 : 0), 0);

  const deceptionMarkers = ["honestly", "to be honest", "believe me", "trust me", "frankly", "not gonna lie", "actually", "basically"];
  const evasionMarkers = ["i don't know", "not sure", "maybe", "sort of", "kind of", "later", "rather not", "it depends", "hard to say"];
  const aggressionMarkers = ["listen", "never", "always", "you need to", "immediately", "stop", "enough", "shut up"];
  const hiddenAgendaMarkers = ["between us", "off the record", "keep this quiet", "don't mention", "you should just", "let me handle it"];
  const confidenceMarkers = ["definitely", "absolutely", "clearly", "certainly", "i know", "i can confirm", "without question"];
  const fearMarkers = ["worried", "afraid", "concerned", "anxious", "nervous", "panic"];
  const angerMarkers = ["angry", "furious", "annoyed", "frustrated", "mad", "outrageous"];
  const positiveMarkers = ["good", "great", "appreciate", "thank you", "confident", "calm", "pleased"];
  const negativeMarkers = ["problem", "issue", "bad", "wrong", "fail", "risk", "threat"];

  const deceptionHits = countMatches(deceptionMarkers);
  const evasionHits = countMatches(evasionMarkers);
  const aggressionHits = countMatches(aggressionMarkers) + (text.includes("!") ? 1 : 0);
  const hiddenAgendaHits = countMatches(hiddenAgendaMarkers);
  const confidenceHits = countMatches(confidenceMarkers);
  const fearHits = countMatches(fearMarkers);
  const angerHits = countMatches(angerMarkers);
  const positiveHits = countMatches(positiveMarkers);
  const negativeHits = countMatches(negativeMarkers);

  if (deceptionHits) cues.push("qualifier-heavy phrasing");
  if (evasionHits) cues.push("evasive language");
  if (aggressionHits) cues.push("pressure or command language");
  if (hiddenAgendaHits) cues.push("concealment cues");
  if (fearHits) cues.push("anxious affect");
  if (angerHits) cues.push("anger markers");

  const deceptionScore = clamp(10 + deceptionHits * 18 + evasionHits * 6 + hiddenAgendaHits * 9);
  const evasionScore = clamp(8 + evasionHits * 20 + (text.includes("?") ? 4 : 0));
  const aggressionScore = clamp(5 + aggressionHits * 22 + angerHits * 12);
  const hiddenAgendaScore = clamp(6 + hiddenAgendaHits * 24 + deceptionHits * 6);
  const confidenceScore = clamp(40 + confidenceHits * 14 - evasionHits * 8 - fearHits * 5);

  let sentiment: Sentiment = "neutral";
  if (positiveHits > 0 && negativeHits > 0) sentiment = "mixed";
  else if (negativeHits > positiveHits) sentiment = "negative";
  else if (positiveHits > negativeHits) sentiment = "positive";

  let emotionalState = "guarded";
  if (aggressionScore >= 55) emotionalState = "agitated";
  else if (fearHits > 0) emotionalState = "anxious";
  else if (confidenceScore >= 72) emotionalState = "controlled";
  else if (positiveHits > negativeHits) emotionalState = "composed";

  const rationaleParts = [
    deceptionScore >= 55 ? "multiple verbal qualifiers and distancing cues were detected" : null,
    evasionScore >= 55 ? "responses appear indirect or non-committal" : null,
    aggressionScore >= 55 ? "directive or adversarial phrasing increases interpersonal pressure" : null,
    hiddenAgendaScore >= 55 ? "language suggests concealment or steering behavior" : null,
    confidenceScore >= 70 ? "delivery appears assertive and deliberate" : null,
  ].filter(Boolean);

  return {
    deceptionScore,
    evasionScore,
    aggressionScore,
    hiddenAgendaScore,
    confidenceScore,
    sentiment,
    emotionalState,
    cues,
    rationale: rationaleParts.join("; ") || "Baseline heuristic pass indicates low-salience behavioral signals.",
  };
}

export function enrichTurnsHeuristically(turns: TranscriptTurn[], isPreliminary = false): TranscriptTurn[] {
  return turns.map(turn => {
    const signals = heuristicSignals(turn.text);
    return {
      ...turn,
      ...signals,
      startLabel: turn.startLabel ?? msToTimestampLabel(turn.startMs),
      endLabel: turn.endLabel ?? msToTimestampLabel(turn.endMs),
      analysis: {
        heuristic: true,
        cueCount: signals.cues.length,
      },
      isPreliminary,
    };
  });
}

function speakerOrderFromTurns(turns: Array<{ speakerLabel: string }>) {
  return uniq(turns.map(turn => turn.speakerLabel));
}

function fallbackAssignSpeakers(turns: TranscriptTurn[]) {
  return turns.map((turn, index) => ({
    ...turn,
    speakerLabel: makeSpeakerLabel(index % 2),
  }));
}

export async function inferSpeakersForTurns(turns: TranscriptTurn[]): Promise<TranscriptTurn[]> {
  if (!turns.length) return [];

  try {
    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content:
            "You are a conservative conversation diarization analyst. Assign stable generic labels using only the pattern Speaker A, Speaker B, Speaker C, and so on. Minimize unnecessary speaker switching. Preserve each segmentId exactly.",
        },
        {
          role: "user",
          content: JSON.stringify({
            instructions: [
              "Return one item for every input segment in the same order.",
              "Use only labels Speaker A through Speaker F.",
              "Do not change or rewrite the text.",
              "Prefer 2 speakers unless the language strongly suggests more.",
            ],
            turns: turns.map(turn => ({
              segmentId: turn.segmentId,
              text: turn.text,
              startMs: turn.startMs,
              endMs: turn.endMs,
            })),
          }),
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "speaker_assignment",
          strict: true,
          schema: {
            type: "object",
            properties: {
              assignments: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    segmentId: { type: "string" },
                    speakerLabel: { type: "string" },
                  },
                  required: ["segmentId", "speakerLabel"],
                  additionalProperties: false,
                },
              },
            },
            required: ["assignments"],
            additionalProperties: false,
          },
        },
      },
    });

    const content = response.choices[0]?.message.content;
    const text = typeof content === "string"
      ? content
      : content?.map(part => ("text" in part ? part.text : "")).join("") ?? "{}";
    const parsed = JSON.parse(text) as { assignments?: Array<{ segmentId: string; speakerLabel: string }> };
    const speakerMap = new Map(parsed.assignments?.map(item => [item.segmentId, item.speakerLabel]) ?? []);

    if (speakerMap.size !== turns.length) {
      return fallbackAssignSpeakers(turns);
    }

    const convention = normalizeSpeakerConvention(Array.from(speakerMap.values()));

    return turns.map((turn, index) => {
      const raw = speakerMap.get(turn.segmentId) ?? makeSpeakerLabel(index % 2);
      const normalized = convention.get(raw.trim().toLowerCase()) ?? makeSpeakerLabel(index % 2);
      return {
        ...turn,
        speakerLabel: normalized,
      };
    });
  } catch {
    return fallbackAssignSpeakers(turns);
  }
}

export async function normalizeWhisperSegments(segments: WhisperSegment[]): Promise<TranscriptTurn[]> {
  const baseTurns = segments
    .filter(segment => segment.text?.trim())
    .map(segment =>
      baseTurn({
        segmentId: `segment-${segment.id + 1}`,
        speakerLabel: makeSpeakerLabel(segment.id % 2),
        text: segment.text.trim(),
        startMs: Math.round(segment.start * 1000),
        endMs: Math.round(segment.end * 1000),
      }),
    );

  const diarized = await inferSpeakersForTurns(baseTurns);
  return enrichTurnsHeuristically(diarized);
}

async function refineAnalysisWithLLM(turns: TranscriptTurn[]) {
  try {
    const response = await invokeLLM({
      messages: [
        {
          role: "system",
          content:
            "You are an intelligence analyst producing structured behavioral assessments. Evaluate conversational intent carefully, avoid certainty inflation, and use numeric scores from 0 to 100.",
        },
        {
          role: "user",
          content: JSON.stringify({
            instructions: [
              "Analyze each turn for deception indicators, emotional state, confidence, aggression, evasion, and hidden agenda risk.",
              "Evaluate the relationship dynamic between speakers, calculating a Compatibility Score (0-100) and Sentiment Alignment.",
              "Generate a 'Conflict Resolution Roadmap' with at least 3 actionable steps if tension or aggression is detected.",
              "Return speaker labels exactly as provided.",
              "Generate a macro-level conversation report with realistic, cautious wording.",
              "Recommended follow-up actions should be practical and investigative in tone.",
            ],
            turns: turns.map(turn => ({
              segmentId: turn.segmentId,
              speakerLabel: turn.speakerLabel,
              text: turn.text,
              startMs: turn.startMs,
              endMs: turn.endMs,
            })),
          }),
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "conversation_intelligence_report",
          strict: true,
          schema: {
            type: "object",
            properties: {
              turns: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    segmentId: { type: "string" },
                    sentiment: { type: "string" },
                    emotionalState: { type: "string" },
                    deceptionScore: { type: "integer" },
                    confidenceScore: { type: "integer" },
                    aggressionScore: { type: "integer" },
                    evasionScore: { type: "integer" },
                    hiddenAgendaScore: { type: "integer" },
                    rationale: { type: "string" },
                    cues: {
                      type: "array",
                      items: { type: "string" },
                    },
                  },
                  required: [
                    "segmentId",
                    "sentiment",
                    "emotionalState",
                    "deceptionScore",
                    "confidenceScore",
                    "aggressionScore",
                    "evasionScore",
                    "hiddenAgendaScore",
                    "rationale",
                    "cues"
                  ],
                  additionalProperties: false,
                },
              },
              overview: {
                type: "object",
                properties: {
                  intentSummary: { type: "string" },
                  powerDynamics: { type: "string" },
                  trustScore: { type: "integer" },
                  threatScore: { type: "integer" },
                  riskAssessment: { type: "string" },
                  recommendedFollowUpActions: {
                    type: "array",
                    items: { type: "string" },
                  },
                  keyFindings: {
                    type: "array",
                    items: { type: "string" },
                  },
                  relationshipHealth: {
                    type: "object",
                    properties: {
                      compatibilityScore: { type: "integer" },
                      sentimentAlignment: { type: "integer" },
                      dynamicSummary: { type: "string" },
                    },
                    required: ["compatibilityScore", "sentimentAlignment", "dynamicSummary"],
                    additionalProperties: false,
                  },
                  resolutionRoadmap: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        step: { type: "string" },
                        rationale: { type: "string" },
                        speakerTarget: { type: ["string", "null"] },
                      },
                      required: ["step", "rationale", "speakerTarget"],
                      additionalProperties: false,
                    },
                  },
                },
                required: [
                  "intentSummary",
                  "powerDynamics",
                  "trustScore",
                  "threatScore",
                  "riskAssessment",
                  "recommendedFollowUpActions",
                  "keyFindings",
                  "relationshipHealth",
                  "resolutionRoadmap"
                ],
                additionalProperties: false,
              },
            },
            required: ["turns", "overview"],
            additionalProperties: false,
          },
        },
      },
    });

    const content = response.choices[0]?.message.content;
    const text = typeof content === "string"
      ? content
      : content?.map(part => ("text" in part ? part.text : "")).join("") ?? "{}";

    return JSON.parse(text) as {
      turns: Array<{
        segmentId: string;
        sentiment: string;
        emotionalState: string;
        deceptionScore: number;
        confidenceScore: number;
        aggressionScore: number;
        evasionScore: number;
        hiddenAgendaScore: number;
        rationale: string;
        cues: string[];
      }>;
      overview: {
        intentSummary: string;
        powerDynamics: string;
        trustScore: number;
        threatScore: number;
        riskAssessment: string;
        recommendedFollowUpActions: string[];
        keyFindings: string[];
        relationshipHealth: RelationshipHealth;
        resolutionRoadmap: ResolutionStep[];
      };
    };
  } catch {
    return null;
  }
}

function mergeTurnAnalyses(baseTurns: TranscriptTurn[], llmResult: Awaited<ReturnType<typeof refineAnalysisWithLLM>>) {
  if (!llmResult) return baseTurns;
  const mapped = new Map(llmResult.turns.map(turn => [turn.segmentId, turn]));
  return baseTurns.map(turn => {
    const llmTurn = mapped.get(turn.segmentId);
    if (!llmTurn) return turn;
    const normalizedSentiment: Sentiment = ["positive", "negative", "neutral", "mixed"].includes(llmTurn.sentiment)
      ? (llmTurn.sentiment as Sentiment)
      : turn.sentiment;
    return {
      ...turn,
      sentiment: normalizedSentiment,
      emotionalState: llmTurn.emotionalState || turn.emotionalState,
      deceptionScore: clamp((turn.deceptionScore + llmTurn.deceptionScore) / 2),
      confidenceScore: clamp((turn.confidenceScore + llmTurn.confidenceScore) / 2),
      aggressionScore: clamp((turn.aggressionScore + llmTurn.aggressionScore) / 2),
      evasionScore: clamp((turn.evasionScore + llmTurn.evasionScore) / 2),
      hiddenAgendaScore: clamp((turn.hiddenAgendaScore + llmTurn.hiddenAgendaScore) / 2),
      rationale: llmTurn.rationale || turn.rationale,
      cues: uniq([...(turn.cues ?? []), ...(llmTurn.cues ?? [])]),
      analysis: {
        ...turn.analysis,
        llm: true,
      },
    };
  });
}

function dominantSentimentForTurns(turns: TranscriptTurn[]): Sentiment {
  const counts = turns.reduce<Record<Sentiment, number>>((acc, turn) => {
    acc[turn.sentiment] += 1;
    return acc;
  }, { positive: 0, negative: 0, neutral: 0, mixed: 0 });

  return (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] as Sentiment) ?? "neutral";
}

function buildSpeakerProfiles(turns: TranscriptTurn[]): SpeakerProfile[] {
  return speakerOrderFromTurns(turns).map(speakerLabel => {
    const speakerTurns = turns.filter(turn => turn.speakerLabel === speakerLabel);
    const speakingTimeMs = speakerTurns.reduce((sum, turn) => sum + Math.max(0, (turn.endMs ?? turn.startMs ?? 0) - (turn.startMs ?? 0)), 0);
    const dominantSentiment = dominantSentimentForTurns(speakerTurns);
    const averageDeceptionScore = average(speakerTurns.map(turn => turn.deceptionScore));
    const averageConfidenceScore = average(speakerTurns.map(turn => turn.confidenceScore));
    const averageAggressionScore = average(speakerTurns.map(turn => turn.aggressionScore));
    const averageEvasionScore = average(speakerTurns.map(turn => turn.evasionScore));
    const averageHiddenAgendaScore = average(speakerTurns.map(turn => turn.hiddenAgendaScore));
    const keyPatterns = uniq(speakerTurns.flatMap(turn => turn.cues)).slice(0, 4);

    return {
      speakerLabel,
      totalTurns: speakerTurns.length,
      speakingTimeMs,
      speakingTimeLabel: msToTimestampLabel(speakingTimeMs) ?? "00:00",
      dominantSentiment,
      averageDeceptionScore,
      averageConfidenceScore,
      averageAggressionScore,
      averageEvasionScore,
      averageHiddenAgendaScore,
      keyPatterns,
      profileSummary:
        `${speakerLabel} delivered ${speakerTurns.length} turns with a ${dominantSentiment} baseline, ` +
        `average confidence ${averageConfidenceScore}, deception risk ${averageDeceptionScore}, and evasion ${averageEvasionScore}.`,
    };
  });
}

function buildPlaybackHighlights(turns: TranscriptTurn[]): PlaybackHighlight[] {
  return turns
    .filter(turn => turn.deceptionScore >= 58 || turn.aggressionScore >= 58 || turn.hiddenAgendaScore >= 58 || turn.evasionScore >= 58)
    .slice(0, 8)
    .map(turn => ({
      id: turn.segmentId,
      label: `${turn.speakerLabel} · ${turn.startLabel ?? turn.segmentId}`,
      speaker: turn.speakerLabel,
      startMs: turn.startMs,
      endMs: turn.endMs,
      summary: turn.rationale,
      sentiment: turn.sentiment,
    }));
}

function sentimentToValue(sentiment: Sentiment) {
  if (sentiment === "positive") return 1;
  if (sentiment === "negative") return -1;
  if (sentiment === "mixed") return 0;
  return 0;
}

function buildCharts(turns: TranscriptTurn[], speakerProfiles: SpeakerProfile[]) {
  return {
    emotionTimeline: turns.map(turn => ({
      label: turn.startLabel ?? turn.segmentId,
      speakerLabel: turn.speakerLabel,
      emotionalState: turn.emotionalState,
      intensity: average([turn.deceptionScore, turn.aggressionScore, turn.evasionScore]),
      startMs: turn.startMs,
    })),
    speakerDominance: speakerProfiles.map(profile => ({
      speakerLabel: profile.speakerLabel,
      value: Math.max(1, profile.speakingTimeMs || profile.totalTurns * 1000),
    })),
    deceptionHeatmap: turns.map(turn => ({
      label: turn.startLabel ?? turn.segmentId,
      speakerLabel: turn.speakerLabel,
      deceptionScore: turn.deceptionScore,
      aggressionScore: turn.aggressionScore,
      evasionScore: turn.evasionScore,
    })),
    sentimentArc: turns.map(turn => ({
      label: turn.startLabel ?? turn.segmentId,
      speakerLabel: turn.speakerLabel,
      sentimentValue: sentimentToValue(turn.sentiment),
    })),
  };
}

function buildMacroSummary(turns: TranscriptTurn[], speakerProfiles: SpeakerProfile[]) {
  const trustScore = clamp(100 - average(turns.map(turn => (turn.deceptionScore + turn.hiddenAgendaScore + turn.evasionScore) / 3)));
  const threatScore = average(turns.map(turn => (turn.aggressionScore + turn.hiddenAgendaScore) / 2));
  const keyFindings = uniq([
    ...speakerProfiles.map(profile => `${profile.speakerLabel} shows ${profile.dominantSentiment} affect with confidence ${profile.averageConfidenceScore}.`),
    turns.some(turn => turn.deceptionScore >= 65) ? "The transcript contains moments with elevated deception indicators and distancing language." : "No extreme deception spike was identified, though several guarded statements merit review.",
    turns.some(turn => turn.aggressionScore >= 60) ? "Interpersonal pressure and directive phrasing are present in critical moments." : "Aggression remains moderate overall, suggesting controlled rather than openly hostile delivery.",
  ]).slice(0, 6);

  const mostDominant = [...speakerProfiles].sort((a, b) => (b.speakingTimeMs + b.totalTurns * 500) - (a.speakingTimeMs + a.totalTurns * 500))[0];
  const powerDynamics = mostDominant
    ? `${mostDominant.speakerLabel} appears to control the exchange most consistently through speaking time, initiation cadence, and confidence markers.`
    : "Power dynamics are diffuse and no single speaker clearly dominates the exchange.";

  const intentSummary =
    trustScore < 50
      ? "The conversation presents a guarded and strategically managed exchange with multiple signals of evasion, message control, or concealment."
      : "The conversation appears mixed but comparatively stable, with selective guardedness rather than pervasive high-risk signaling.";

  const riskAssessment =
    threatScore >= 70
      ? "High operational risk. Escalation, coercive language, and concealment cues warrant immediate follow-up review."
      : threatScore >= 50 || trustScore <= 50
        ? "Moderate risk. Several segments show deception or pressure cues that justify targeted follow-up and corroboration."
        : "Low to moderate risk. Indicators are present but not sufficiently concentrated to support a high-risk conclusion without external corroboration.";

  const recommendedFollowUpActions = uniq([
    "Re-examine the flagged moments with transcript and media playback aligned to each highlighted segment.",
    trustScore <= 55 ? "Seek corroborating evidence for the most evasive or qualifying statements before drawing conclusions." : "Compare reported claims against external facts to validate the speaker narratives.",
    threatScore >= 60 ? "Prioritize a supervisory review of the highest-pressure segments and consider escalation protocols." : "Use a secondary analyst review to test the consistency of the behavioral interpretation.",
  ]);

  const relationshipHealth = {
    compatibilityScore: Math.round(trustScore * 0.8),
    sentimentAlignment: 50,
    dynamicSummary: "Baseline relationship dynamic inferred from transcript cues."
  };

  const resolutionRoadmap = [
    { step: "Review Flagged Turns", rationale: "Analyze highest risk segments for context.", speakerTarget: null }
  ];

  return { trustScore, threatScore, keyFindings, powerDynamics, intentSummary, riskAssessment, recommendedFollowUpActions, relationshipHealth, resolutionRoadmap };
}

export async function analyzeConversation(turns: TranscriptTurn[], media?: { url: string | null; mimeType: string | null; durationMs: number | null; method?: string | null }) {
  const heuristicTurns = enrichTurnsHeuristically(turns);
  const llmResult = await refineAnalysisWithLLM(heuristicTurns);
  const enrichedTurns = mergeTurnAnalyses(heuristicTurns, llmResult);
  const speakerProfiles = buildSpeakerProfiles(enrichedTurns);
  const playbackHighlights = buildPlaybackHighlights(enrichedTurns);
  const fallbackOverview = buildMacroSummary(enrichedTurns, speakerProfiles);
  const overview = llmResult?.overview
    ? {
        intentSummary: llmResult.overview.intentSummary,
        powerDynamics: llmResult.overview.powerDynamics,
        trustScore: clamp((fallbackOverview.trustScore + llmResult.overview.trustScore) / 2),
        threatScore: clamp((fallbackOverview.threatScore + llmResult.overview.threatScore) / 2),
        riskAssessment: llmResult.overview.riskAssessment,
        recommendedFollowUpActions: uniq([...(llmResult.overview.recommendedFollowUpActions ?? []), ...fallbackOverview.recommendedFollowUpActions]),
        keyFindings: uniq([...(llmResult.overview.keyFindings ?? []), ...fallbackOverview.keyFindings]),
        relationshipHealth: llmResult.overview.relationshipHealth ?? fallbackOverview.relationshipHealth,
        resolutionRoadmap: llmResult.overview.resolutionRoadmap ?? fallbackOverview.resolutionRoadmap,
      }
    : fallbackOverview;

  const behavioralPatternTimeline = playbackHighlights.map(highlight => ({
    title: highlight.label,
    summary: highlight.summary,
    startMs: highlight.startMs,
    endMs: highlight.endMs,
    speakerLabel: highlight.speaker,
  }));

  const timeline = enrichedTurns.map(turn => ({
    segmentId: turn.segmentId,
    speakerLabel: turn.speakerLabel,
    label: turn.startLabel ?? turn.segmentId,
    startMs: turn.startMs,
    deceptionScore: turn.deceptionScore,
    aggressionScore: turn.aggressionScore,
    confidenceScore: turn.confidenceScore,
    evasionScore: turn.evasionScore,
    hiddenAgendaScore: turn.hiddenAgendaScore,
    sentiment: turn.sentiment,
    emotionalState: turn.emotionalState,
  }));

  const report: IntelligenceReport = {
    intentSummary: overview.intentSummary,
    powerDynamics: overview.powerDynamics,
    trustScore: overview.trustScore,
    threatScore: overview.threatScore,
    riskAssessment: overview.riskAssessment,
    recommendedFollowUpActions: overview.recommendedFollowUpActions,
    keyFindings: overview.keyFindings,
    relationshipHealth: overview.relationshipHealth,
    resolutionRoadmap: overview.resolutionRoadmap,
    keyDeceptionMoments: enrichedTurns
      .filter(turn => turn.deceptionScore >= 58 || turn.hiddenAgendaScore >= 58 || turn.evasionScore >= 58)
      .slice(0, 8)
      .map(turn => ({
        segmentId: turn.segmentId,
        speakerLabel: turn.speakerLabel,
        summary: turn.rationale,
        score: average([turn.deceptionScore, turn.hiddenAgendaScore, turn.evasionScore]),
        startMs: turn.startMs,
        endMs: turn.endMs,
      })),
    behavioralPatternTimeline,
    diarization: {
      available: true,
      method: media?.method ?? "llm-assisted normalization",
      speakerCount: speakerProfiles.length,
      segmentCount: enrichedTurns.length,
      timelineCoverageSeconds: Math.max(0, Math.round((Math.max(...enrichedTurns.map(turn => turn.endMs ?? turn.startMs ?? 0), 0)) / 1000)),
    },
    media: {
      available: Boolean(media?.url),
      url: media?.url ?? null,
      mimeType: media?.mimeType ?? null,
      durationMs: media?.durationMs ?? null,
      transcriptLinked: enrichedTurns.some(turn => turn.startMs !== null),
    },
    speakerHighlights: speakerProfiles,
    playbackHighlights,
    turnSentiments: enrichedTurns,
    charts: buildCharts(enrichedTurns, speakerProfiles),
    timeline,
  };

  return report;
}

export function buildDossier(report: IntelligenceReport): DossierDocument {
  return {
    title: "True Intent Intelligence Dossier",
    executiveSummary: report.intentSummary,
    speakerProfiles: report.speakerHighlights,
    keyFindings: report.keyFindings,
    riskAssessment: report.riskAssessment,
    recommendedFollowUpActions: report.recommendedFollowUpActions,
    flaggedSegments: report.playbackHighlights,
  };
}

export function normalizeStoredReport(report: Partial<IntelligenceReport> | null | undefined): IntelligenceReport {
  const safeTurns = (report?.turnSentiments ?? []).map(turn => baseTurn(turn));
  const speakerHighlights = report?.speakerHighlights ?? buildSpeakerProfiles(safeTurns);
  const playbackHighlights = report?.playbackHighlights ?? buildPlaybackHighlights(safeTurns);
  const timeline = report?.timeline ?? safeTurns.map(turn => ({
    segmentId: turn.segmentId,
    speakerLabel: turn.speakerLabel,
    label: turn.startLabel ?? turn.segmentId,
    startMs: turn.startMs,
    deceptionScore: turn.deceptionScore,
    aggressionScore: turn.aggressionScore,
    confidenceScore: turn.confidenceScore,
    evasionScore: turn.evasionScore,
    hiddenAgendaScore: turn.hiddenAgendaScore,
    sentiment: turn.sentiment,
    emotionalState: turn.emotionalState,
  }));

  const macro = buildMacroSummary(safeTurns, speakerHighlights);

  return {
    intentSummary: report?.intentSummary ?? macro.intentSummary,
    powerDynamics: report?.powerDynamics ?? macro.powerDynamics,
    trustScore: report?.trustScore ?? macro.trustScore,
    threatScore: report?.threatScore ?? macro.threatScore,
    riskAssessment: report?.riskAssessment ?? macro.riskAssessment,
    recommendedFollowUpActions: report?.recommendedFollowUpActions ?? macro.recommendedFollowUpActions,
    keyFindings: report?.keyFindings ?? macro.keyFindings,
    keyDeceptionMoments: report?.keyDeceptionMoments ?? [],
    behavioralPatternTimeline: report?.behavioralPatternTimeline ?? playbackHighlights.map(item => ({
      title: item.label,
      summary: item.summary,
      startMs: item.startMs,
      endMs: item.endMs,
      speakerLabel: item.speaker,
    })),
    diarization: report?.diarization ?? {
      available: safeTurns.length > 0,
      method: "normalized-report",
      speakerCount: speakerHighlights.length,
      segmentCount: safeTurns.length,
      timelineCoverageSeconds: Math.max(0, Math.round((Math.max(...safeTurns.map(turn => turn.endMs ?? turn.startMs ?? 0), 0)) / 1000)),
    },
    media: report?.media ?? {
      available: false,
      url: null,
      mimeType: null,
      durationMs: null,
      transcriptLinked: safeTurns.some(turn => turn.startMs !== null),
    },
    speakerHighlights,
    playbackHighlights,
    turnSentiments: safeTurns,
    charts: report?.charts ?? buildCharts(safeTurns, speakerHighlights),
    timeline,
  };
}
