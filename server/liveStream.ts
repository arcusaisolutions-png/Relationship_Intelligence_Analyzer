import { createHash, randomUUID } from "crypto";
import type { Server as HttpServer } from "http";
import { URL } from "url";
import { WebSocketServer, type WebSocket } from "ws";

export type LiveStreamEventType =
  | "connection.ready"
  | "turn.appended"
  | "turn.revised"
  | "analysis.updated"
  | "annotation.created"
  | "bookmark.created"
  | "case_tag.created"
  | "session.finalized";

export type LiveStreamEvent = {
  type: LiveStreamEventType;
  sessionId: number;
  sequence: number;
  emittedAt: number;
  payload: Record<string, unknown>;
};

type ChannelRecord = {
  sessionId: number;
  userId: number;
  channelKey: string;
  token: string;
  tokenHash: string;
  createdAt: number;
  expiresAt: number;
};

type SocketContext = {
  socket: WebSocket;
  sessionId: number;
  userId: number;
  channelKey: string;
};

const channelByTokenHash = new Map<string, ChannelRecord>();
const socketsBySession = new Map<number, Set<SocketContext>>();
const sequenceBySession = new Map<number, number>();
let liveWss: WebSocketServer | null = null;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function nextSequence(sessionId: number) {
  const next = (sequenceBySession.get(sessionId) ?? 0) + 1;
  sequenceBySession.set(sessionId, next);
  return next;
}

function cleanExpiredChannels() {
  const now = Date.now();
  Array.from(channelByTokenHash.entries()).forEach(([tokenHash, record]) => {
    if (record.expiresAt <= now) {
      channelByTokenHash.delete(tokenHash);
    }
  });
}

function sendJson(socket: WebSocket, value: unknown) {
  if (socket.readyState !== socket.OPEN) return;
  socket.send(JSON.stringify(value));
}

export function issueLiveStreamAccess(params: { sessionId: number; userId: number; expiresInMs?: number }) {
  cleanExpiredChannels();
  const token = randomUUID();
  const channelKey = `live-${params.sessionId}-${randomUUID()}`;
  const expiresAt = Date.now() + (params.expiresInMs ?? 1000 * 60 * 60 * 4);
  const tokenHash = hashToken(token);

  channelByTokenHash.set(tokenHash, {
    sessionId: params.sessionId,
    userId: params.userId,
    channelKey,
    token,
    tokenHash,
    createdAt: Date.now(),
    expiresAt,
  });

  return {
    sessionId: params.sessionId,
    userId: params.userId,
    channelKey,
    token,
    expiresAt,
    path: `/ws/live?token=${encodeURIComponent(token)}`,
  };
}

export function revokeLiveStreamAccess(token: string) {
  channelByTokenHash.delete(hashToken(token));
}

export function publishLiveStreamEvent(sessionId: number, type: LiveStreamEventType, payload: Record<string, unknown>) {
  const sequence = nextSequence(sessionId);
  const event: LiveStreamEvent = {
    type,
    sessionId,
    sequence,
    emittedAt: Date.now(),
    payload,
  };

  const sockets = socketsBySession.get(sessionId);
  if (!sockets?.size) {
    return event;
  }

  Array.from(sockets).forEach(entry => {
    sendJson(entry.socket, event);
  });

  return event;
}

export function closeLiveStreamSession(sessionId: number, reason = "session-closed") {
  const sockets = socketsBySession.get(sessionId);
  if (!sockets?.size) return;

  Array.from(sockets).forEach(entry => {
    sendJson(entry.socket, {
      type: "session.finalized",
      sessionId,
      emittedAt: Date.now(),
      payload: { reason },
    });
    entry.socket.close(1000, reason);
  });

  socketsBySession.delete(sessionId);
}

export function setupLiveStreamServer(server: HttpServer, hooks?: {
  onConnected?: (params: { sessionId: number; userId: number; channelKey: string }) => Promise<void> | void;
  onDisconnected?: (params: { sessionId: number; userId: number; channelKey: string }) => Promise<void> | void;
}) {
  if (liveWss) {
    return liveWss;
  }

  const wss = new WebSocketServer({ noServer: true });
  liveWss = wss;

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (url.pathname !== "/ws/live") {
      return;
    }

    cleanExpiredChannels();
    const token = url.searchParams.get("token");
    if (!token) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    const channel = channelByTokenHash.get(hashToken(token));
    if (!channel || channel.expiresAt <= Date.now()) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, ws => {
      (ws as WebSocket & { __channel?: ChannelRecord }).__channel = channel;
      wss.emit("connection", ws, request);
    });
  });

  wss.on("connection", async socket => {
    const channel = (socket as WebSocket & { __channel?: ChannelRecord }).__channel;
    if (!channel) {
      socket.close(1008, "missing-channel");
      return;
    }

    const entry: SocketContext = {
      socket,
      sessionId: channel.sessionId,
      userId: channel.userId,
      channelKey: channel.channelKey,
    };

    const bucket = socketsBySession.get(channel.sessionId) ?? new Set<SocketContext>();
    bucket.add(entry);
    socketsBySession.set(channel.sessionId, bucket);

    await hooks?.onConnected?.({
      sessionId: channel.sessionId,
      userId: channel.userId,
      channelKey: channel.channelKey,
    });

    sendJson(socket, {
      type: "connection.ready",
      sessionId: channel.sessionId,
      sequence: nextSequence(channel.sessionId),
      emittedAt: Date.now(),
      payload: {
        channelKey: channel.channelKey,
        connectedAt: Date.now(),
      },
    } satisfies LiveStreamEvent);

    socket.on("message", raw => {
      try {
        const parsed = JSON.parse(raw.toString()) as { type?: string; payload?: Record<string, unknown> };
        if (parsed?.type === "ping") {
          sendJson(socket, {
            type: "analysis.updated",
            sessionId: channel.sessionId,
            sequence: nextSequence(channel.sessionId),
            emittedAt: Date.now(),
            payload: {
              kind: "pong",
              receivedAt: Date.now(),
            },
          } satisfies LiveStreamEvent);
        }
      } catch {
        sendJson(socket, {
          type: "analysis.updated",
          sessionId: channel.sessionId,
          sequence: nextSequence(channel.sessionId),
          emittedAt: Date.now(),
          payload: {
            kind: "warning",
            message: "Malformed live stream message ignored.",
          },
        } satisfies LiveStreamEvent);
      }
    });

    socket.on("close", async () => {
      const sessionSockets = socketsBySession.get(channel.sessionId);
      if (sessionSockets) {
        sessionSockets.forEach(item => {
          if (item.socket === socket) {
            sessionSockets.delete(item);
          }
        });
        if (!sessionSockets.size) {
          socketsBySession.delete(channel.sessionId);
        }
      }

      await hooks?.onDisconnected?.({
        sessionId: channel.sessionId,
        userId: channel.userId,
        channelKey: channel.channelKey,
      });
    });
  });

  return wss;
}
