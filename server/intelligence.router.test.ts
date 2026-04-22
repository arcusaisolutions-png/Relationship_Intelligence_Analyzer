import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function createContext(user: TrpcContext["user"]): TrpcContext {
  return {
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: () => undefined,
    } as TrpcContext["res"],
  };
}

function createAnonymousContext(): TrpcContext {
  return createContext(null);
}

function createAuthenticatedContext(role: "user" | "admin" = "user"): TrpcContext {
  return createContext({
    id: 7,
    openId: "owner-open-id",
    name: "Analyst",
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as TrpcContext["user"]);
}

describe("intelligence router protection", () => {
  it("rejects unauthenticated session history access", async () => {
    const caller = appRouter.createCaller(createAnonymousContext());

    await expect(caller.intelligence.listSessions()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);
  });

  it("rejects unauthenticated notification settings access", async () => {
    const caller = appRouter.createCaller(createAnonymousContext());

    await expect(caller.intelligence.getNotificationSettings()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);
  });

  it("rejects unauthenticated dossier export attempts", async () => {
    const caller = appRouter.createCaller(createAnonymousContext());

    await expect(caller.intelligence.exportDossier({ sessionId: 1, format: "pdf" })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);
  });

  it("rejects unauthenticated live session startup", async () => {
    const caller = appRouter.createCaller(createAnonymousContext());

    await expect(caller.intelligence.liveStart({ name: "Live intercept" })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);

    await expect(caller.intelligence.liveIssueAccess({ sessionId: 1 })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);

    await expect(caller.intelligence.liveAppendChunk({
      sessionId: 1,
      chunkIndex: 0,
      chunkBase64: "dGVzdA==",
      mimeType: "audio/webm",
      startOffsetMs: 0,
    })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);
  });

  it("rejects unauthenticated collaboration artifact creation", async () => {
    const caller = appRouter.createCaller(createAnonymousContext());

    await expect(caller.intelligence.createAnnotation({
      sessionId: 1,
      turnId: null,
      body: "Escalate for immediate analyst review.",
      severity: "high",
      pinned: true,
    })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);

    await expect(caller.intelligence.createBookmark({
      sessionId: 1,
      turnId: null,
      label: "Key contradiction",
      reason: "Matches prior offshore transfer language.",
    })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);

    await expect(caller.intelligence.createCaseTag({
      sessionId: 1,
      turnId: null,
      tag: "offshore-transfer",
      color: "#22d3ee",
    })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);
  });

  it("rejects unauthenticated session review and assignment access", async () => {
    const caller = appRouter.createCaller(createAnonymousContext());

    await expect(caller.intelligence.getSessionReview({ sessionId: 1 })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);

    await expect(caller.intelligence.listSessionAssignments({ sessionId: 1 })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);

    await expect(caller.intelligence.listAssignableAnalysts()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);

    await expect(caller.intelligence.assignAnalyst({
      sessionId: 1,
      analystUserId: 9,
      assignmentRole: "lead",
    })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    } satisfies Partial<TRPCError>);
  });
});

describe("admin intelligence protection", () => {
  it("rejects non-admin analytics access", async () => {
    const caller = appRouter.createCaller(createAuthenticatedContext("user"));

    await expect(caller.admin.getAnalytics()).rejects.toMatchObject({
      code: "FORBIDDEN",
    } satisfies Partial<TRPCError>);
  });

  it("rejects non-admin watchlist creation", async () => {
    const caller = appRouter.createCaller(createAuthenticatedContext("user"));

    await expect(caller.admin.createWatchlist({
      name: "Counterparty network",
      description: "Monitor recurring aliases and elevated-risk mentions.",
      riskLevel: "elevated",
    })).rejects.toMatchObject({
      code: "FORBIDDEN",
    } satisfies Partial<TRPCError>);
  });

  it("rejects non-admin alert event visibility", async () => {
    const caller = appRouter.createCaller(createAuthenticatedContext("user"));

    await expect(caller.admin.listAlertEvents()).rejects.toMatchObject({
      code: "FORBIDDEN",
    } satisfies Partial<TRPCError>);
  });

  it("rejects basic users from analyst assignment directories", async () => {
    const caller = appRouter.createCaller(createAuthenticatedContext("user"));

    await expect(caller.intelligence.listAssignableAnalysts()).rejects.toMatchObject({
      code: "FORBIDDEN",
    } satisfies Partial<TRPCError>);
  });
});
