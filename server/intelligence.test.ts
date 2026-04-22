import { beforeEach, describe, expect, it, vi } from "vitest";

const invokeLLMMock = vi.fn();

vi.mock("./_core/llm", () => ({
  invokeLLM: (...args: unknown[]) => invokeLLMMock(...args),
}));

const intelligenceModule = await import("./intelligence");
const {
  analyzeConversation,
  buildDossier,
  enrichTurnsHeuristically,
  msToTimestampLabel,
  normalizeStoredReport,
  parseTranscriptText,
} = intelligenceModule;

describe("conversation intelligence engine", () => {
  beforeEach(() => {
    invokeLLMMock.mockReset();
  });

  it("normalizes speaker labels to the Speaker A convention when parsing timestamped transcripts", () => {
    const turns = parseTranscriptText([
      "Agent [00:01 - 00:04]: State your name for the record.",
      "Witness [00:05 - 00:09]: Honestly, I already told you everything.",
      "Agent [00:10 - 00:13]: Why was the transfer omitted?",
    ].join("\n"));

    expect(turns).toHaveLength(3);
    expect(turns.map(turn => turn.speakerLabel)).toEqual(["Speaker A", "Speaker B", "Speaker A"]);
    expect(turns[0]).toMatchObject({
      segmentId: "segment-1",
      startMs: 1000,
      endMs: 4000,
      startLabel: "00:01",
      endLabel: "00:04",
    });
  });

  it("applies heuristic behavioral scoring and preserves preliminary status when enriching turns", () => {
    const [turn] = enrichTurnsHeuristically([
      {
        segmentId: "segment-1",
        speakerLabel: "Speaker A",
        text: "Honestly, maybe we should keep this quiet for now.",
        startMs: 0,
        endMs: 3000,
        startLabel: null,
        endLabel: null,
        sentiment: "neutral",
        emotionalState: "guarded",
        deceptionScore: 0,
        confidenceScore: 50,
        aggressionScore: 0,
        evasionScore: 0,
        hiddenAgendaScore: 0,
        rationale: "",
        cues: [],
        analysis: {},
        isPreliminary: false,
      },
    ], true);

    expect(turn.isPreliminary).toBe(true);
    expect(turn.speakerLabel).toBe("Speaker A");
    expect(turn.startLabel).toBe("00:00");
    expect(turn.deceptionScore).toBeGreaterThan(30);
    expect(turn.evasionScore).toBeGreaterThan(20);
    expect(turn.hiddenAgendaScore).toBeGreaterThan(20);
    expect(turn.cues).toEqual(expect.arrayContaining(["qualifier-heavy phrasing", "evasive language", "concealment cues"]));
  });

  it("builds a structured report and dossier while honoring llm-enriched fields", async () => {
    invokeLLMMock
      .mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                assignments: [
                  { segmentId: "segment-1", speakerLabel: "Interviewer" },
                  { segmentId: "segment-2", speakerLabel: "Subject" },
                ],
              }),
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                turns: [
                  {
                    segmentId: "segment-1",
                    sentiment: "neutral",
                    emotionalState: "controlled",
                    deceptionScore: 36,
                    confidenceScore: 84,
                    aggressionScore: 12,
                    evasionScore: 18,
                    hiddenAgendaScore: 20,
                    rationale: "The speaker remains composed and direct.",
                    cues: ["controlled delivery"],
                  },
                  {
                    segmentId: "segment-2",
                    sentiment: "negative",
                    emotionalState: "guarded",
                    deceptionScore: 96,
                    confidenceScore: 44,
                    aggressionScore: 52,
                    evasionScore: 94,
                    hiddenAgendaScore: 92,
                    rationale: "The response contains distancing language and omission risk.",
                    cues: ["distancing language", "concealment cues"],
                  },
                ],
                overview: {
                  intentSummary: "The exchange suggests selective disclosure under pressure.",
                  powerDynamics: "Speaker A controls the framing while Speaker B responds defensively.",
                  trustScore: 38,
                  threatScore: 61,
                  riskAssessment: "Moderate risk with multiple segments requiring corroboration.",
                  recommendedFollowUpActions: [
                    "Revisit the highest-risk segment with aligned media playback.",
                    "Compare the claim chronology against external records.",
                  ],
                  keyFindings: [
                    "Speaker B shows elevated deception and evasion indicators.",
                  ],
                },
              }),
            },
          },
        ],
      });

    const whisperTurns = await intelligenceModule.normalizeWhisperSegments([
      { id: 0, start: 0, end: 2.4, text: "State your purpose for joining this meeting." },
      { id: 1, start: 2.5, end: 6.2, text: "Honestly, I may have left out part of the transfer, so keep this quiet because it looked bad." },
    ] as any);

    const report = await analyzeConversation(whisperTurns, {
      url: "https://cdn.example.com/session-audio.webm",
      mimeType: "audio/webm",
      durationMs: 6200,
      method: "whisper + llm",
    });

    const dossier = buildDossier(report);

    expect(whisperTurns.map(turn => turn.speakerLabel)).toEqual(["Speaker A", "Speaker B"]);
    expect(report.intentSummary).toContain("selective disclosure");
    expect(report.powerDynamics).toContain("Speaker A");
    expect(report.media).toMatchObject({
      available: true,
      mimeType: "audio/webm",
      transcriptLinked: true,
    });
    expect(report.diarization).toMatchObject({
      available: true,
      method: "whisper + llm",
      speakerCount: 2,
      segmentCount: 2,
    });
    expect(report.playbackHighlights.length).toBeGreaterThan(0);
    expect(report.keyDeceptionMoments[0]).toMatchObject({
      speakerLabel: "Speaker B",
    });
    expect(report.charts.speakerDominance).toHaveLength(2);
    expect(dossier).toMatchObject({
      title: "True Intent Intelligence Dossier",
      executiveSummary: report.intentSummary,
      riskAssessment: report.riskAssessment,
    });
    expect(dossier.speakerProfiles.map(profile => profile.speakerLabel)).toEqual(["Speaker A", "Speaker B"]);
    expect(dossier.flaggedSegments[0]?.speaker).toBe("Speaker B");
  });

  it("reconstructs a safe normalized report when persisted data is partial", () => {
    const normalized = normalizeStoredReport({
      turnSentiments: [
        {
          segmentId: "segment-1",
          speakerLabel: "Speaker A",
          text: "I can confirm the timeline.",
          startMs: 0,
          endMs: 2000,
          confidenceScore: 76,
          deceptionScore: 18,
          aggressionScore: 8,
          evasionScore: 10,
          hiddenAgendaScore: 12,
          sentiment: "positive",
          emotionalState: "controlled",
          rationale: "Direct answer.",
          cues: ["controlled delivery"],
          analysis: {},
          isPreliminary: false,
        },
      ],
    });

    expect(normalized.turnSentiments).toHaveLength(1);
    expect(normalized.speakerHighlights[0]).toMatchObject({
      speakerLabel: "Speaker A",
      totalTurns: 1,
    });
    expect(normalized.diarization).toMatchObject({
      available: true,
      speakerCount: 1,
      segmentCount: 1,
    });
    expect(normalized.media.available).toBe(false);
    expect(normalized.timeline[0]).toMatchObject({
      label: msToTimestampLabel(0),
      speakerLabel: "Speaker A",
    });
    expect(normalized.charts.emotionTimeline[0]?.speakerLabel).toBe("Speaker A");
  });
});
