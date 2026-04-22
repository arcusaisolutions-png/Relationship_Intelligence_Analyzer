import "dotenv/config";
import { upsertUser, getDb, createAnalysisSession, replaceTranscriptTurns, saveSessionReport, getUserByOpenId } from "./db";

async function main() {
  console.log("🚀 Initializing State-of-the-Art Seed Data...");

  const db = await getDb();
  if (!db) {
    console.error("❌ Database connection failed.");
    process.exit(1);
  }

  // 1. Seed Test User
  console.log("👤 Seeding Test User...");
  await upsertUser({
    openId: "test-user-123",
    name: "Alex Johnson",
    email: "alex@example.com",
    role: "user",
    loginMethod: "mock",
    lastSignedIn: new Date().toISOString(),
  });

  const testUser = await getUserByOpenId("test-user-123");

  if (!testUser) throw new Error("Failed to create test user");

  // 2. Seed Relationship Session
  console.log("📊 Seeding Relationship Sessions...");
  const session = await createAnalysisSession({
    userId: testUser.id,
    name: "Planning Future Goals",
    status: "completed",
    sourceType: "text",
    sourceMode: "text",
    transcriptText: "Partner A: I really value our growth together.\nPartner B: Me too, let's keep building.",
    riskScore: 15,
    threatScore: 5,
    trustScore: 92,
  });

  // 3. Seed Transcript Turns
  console.log("💬 Seeding Transcript Dynamics...");
  await replaceTranscriptTurns(session.id, [
    {
      segmentId: "t1",
      speakerLabel: "Partner A",
      text: "I really value our growth together and how we've handled challenges lately.",
      startMs: 0,
      endMs: 5000,
      startLabel: "00:00",
      endLabel: "00:05",
      sentiment: "positive",
      emotionalState: "vulnerable",
      deceptionScore: 5,
      confidenceScore: 95,
      aggressionScore: 0,
      evasionScore: 0,
      hiddenAgendaScore: 0,
      rationale: "High degree of openness and eye contact imitation.",
      cues: ["direct gaze", "soft tone"],
      analysis: {},
      isPreliminary: false,
    },
    {
      segmentId: "t2",
      speakerLabel: "Partner B",
      text: "Me too. I've been a bit stressed at work, but arriving home to you makes it all better.",
      startMs: 6000,
      endMs: 12000,
      startLabel: "00:06",
      endLabel: "00:12",
      sentiment: "positive",
      emotionalState: "relieved",
      deceptionScore: 10,
      confidenceScore: 88,
      aggressionScore: 0,
      evasionScore: 5,
      hiddenAgendaScore: 0,
      rationale: "Authentic relief detected in vocal modulation.",
      cues: ["sigh of relief", "warm smile"],
      analysis: {},
      isPreliminary: false,
    }
  ]);

  // 4. Seed Intelligence Report
  console.log("🧠 Seeding Intelligence Reports...");
  await saveSessionReport(session.id, {
    summary: "A constructive session focused on mutual appreciation and long-term stability.",
    overallRisk: "low",
    keyFindings: ["High trust alignment", "Effective stress management communication"],
    emotionalDynamics: {
      primary: "stable",
      secondary: "growing",
      tensions: "negligible"
    },
    playbackHighlights: [],
    timeline: []
  } as any, {
    summary: "Dossier indicates strong alignment on domestic goals.",
    riskAssessments: [],
    recommendations: ["Maintain current communication rituals"]
  } as any);

  console.log("✅ State-of-the-Art Seeding Complete.");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Seeding failed:", err);
  process.exit(1);
});
