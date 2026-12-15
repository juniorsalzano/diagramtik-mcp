import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";
import {
  MAX_AGENT_UPDATES_PER_MINUTE,
  MAX_BROWSER_EDITS_PER_MINUTE,
  parseClientMessage,
  RateLimiter,
  SESSION_NOT_FOUND_CLOSE_CODE,
  SESSION_TTL_MS,
  type EditSource,
  type LiveSessionState,
  type LiveSnapshot,
  type ServerMessage,
  type UpdateOutcome,
} from "./protocol";

const STATE_KEY = "state";
const ONE_MINUTE_MS = 60_000;

type StoredState = Omit<LiveSessionState, "browserConnected">;

/** One live editing session: the agent pushes diagrams over RPC, browsers follow and edit over WebSocket. */
export class LiveSession extends DurableObject<Env> {
  // In-memory only: a hibernation wake-up resets them, which at worst allows a brief burst.
  private readonly agentUpdates = new RateLimiter(MAX_AGENT_UPDATES_PER_MINUTE, ONE_MINUTE_MS);
  private readonly browserEdits = new RateLimiter(MAX_BROWSER_EDITS_PER_MINUTE, ONE_MINUTE_MS);

  async start(snapshot: LiveSnapshot): Promise<void> {
    await this.save(snapshot, "agent");
  }

  async update(change: { code: string; config?: string }): Promise<UpdateOutcome> {
    const current = await this.load();
    if (!current) return { status: "not_found" };
    if (!this.agentUpdates.tryConsume()) return { status: "rate_limited" };

    const state = await this.save({ code: change.code, config: change.config ?? current.config }, "agent");
    const delivered = broadcast(this.ctx.getWebSockets(), snapshotMessage(state));
    return { status: delivered > 0 ? "delivered" : "saved" };
  }

  async read(): Promise<LiveSessionState | null> {
    const state = await this.load();
    if (!state) return null;
    return { ...state, browserConnected: this.ctx.getWebSockets().length > 0 };
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);

    const state = await this.load();
    if (state) {
      send(server, snapshotMessage(state));
    } else {
      endSession(server, "not_found");
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const current = await this.load();
    if (!current) {
      endSession(socket, "not_found");
      return;
    }
    if (!this.browserEdits.tryConsume()) {
      send(socket, { type: "error", message: "Too many edits. Wait a moment and try again." });
      return;
    }

    const result = parseClientMessage(message);
    if (!result.ok) {
      send(socket, { type: "error", message: result.error });
      return;
    }

    const state = await this.save(result.snapshot, "user");
    const others = this.ctx.getWebSockets().filter((other) => other !== socket);
    broadcast(others, snapshotMessage(state));
  }

  webSocketClose(socket: WebSocket, code: number, reason: string): void {
    // Completes the close handshake so the socket stops counting as connected.
    socket.close(closeCodeToEcho(code), reason);
  }

  async alarm(): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    // Delete first: a failing socket must never keep expired data past the TTL.
    await this.ctx.storage.deleteAll();
    for (const socket of sockets) endSession(socket, "expired");
  }

  private load(): Promise<StoredState | undefined> {
    return this.ctx.storage.get<StoredState>(STATE_KEY);
  }

  private async save(snapshot: LiveSnapshot, lastEditBy: EditSource): Promise<StoredState> {
    const now = Date.now();
    const state: StoredState = { code: snapshot.code, config: snapshot.config, lastEditBy, updatedAt: now };
    await this.ctx.storage.put(STATE_KEY, state);
    await this.ctx.storage.setAlarm(now + SESSION_TTL_MS);
    return state;
  }
}

function snapshotMessage(state: StoredState): ServerMessage {
  return { type: "snapshot", code: state.code, config: state.config, source: state.lastEditBy };
}

/** Codes that only describe a close and cannot be sent in a close frame. */
const RESERVED_CLOSE_CODES = new Set([1005, 1006, 1015]);
const NORMAL_CLOSE_CODE = 1000;

function closeCodeToEcho(code: number): number {
  return RESERVED_CLOSE_CODES.has(code) ? NORMAL_CLOSE_CODE : code;
}

/**
 * Sockets can fail independently (a peer that just vanished); one broken socket must not
 * fail the caller or stop the others. Returns whether the message was handed to the socket.
 */
function send(socket: WebSocket, message: ServerMessage): boolean {
  try {
    socket.send(JSON.stringify(message));
    return true;
  } catch {
    return false;
  }
}

/** Sends to every socket and returns how many accepted the message. */
function broadcast(sockets: WebSocket[], message: ServerMessage): number {
  return sockets.filter((socket) => send(socket, message)).length;
}

function endSession(socket: WebSocket, reason: "expired" | "not_found"): void {
  send(socket, { type: "ended", reason });
  try {
    socket.close(SESSION_NOT_FOUND_CLOSE_CODE, reason);
  } catch {
    // Same as send: a socket that is already gone needs no closing.
  }
}
