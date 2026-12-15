import { DIAGRAMTIK_URL } from "../diagram-link";
import { validateDiagramLimits } from "../tools/validation";

export const SESSION_TTL_MS = 7_200_000;
export const MAX_SOCKET_MESSAGE_BYTES = 65_536;
export const MAX_AGENT_UPDATES_PER_MINUTE = 60;
export const MAX_BROWSER_EDITS_PER_MINUTE = 120;
export const SESSION_NOT_FOUND_CLOSE_CODE = 4404;
export const LIVE_PLACEHOLDER_CODE = 'flowchart TD\n    agent["Waiting for the agent…"]';

export interface LiveSnapshot {
  code: string;
  config: string;
}

export type EditSource = "agent" | "user";

export interface LiveSessionState extends LiveSnapshot {
  lastEditBy: EditSource;
  updatedAt: number;
  browserConnected: boolean;
}

export type UpdateOutcome = { status: "delivered" | "saved" | "not_found" | "rate_limited" };

export type ServerMessage =
  | { type: "snapshot"; code: string; config: string; source: EditSource }
  | { type: "error"; message: string }
  | { type: "ended"; reason: "expired" | "not_found" };

export type ClientMessageResult = { ok: true; snapshot: LiveSnapshot } | { ok: false; error: string };

const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

/** 16 random bytes as base64url, 22 chars. */
export function generateSessionId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function isValidSessionId(value: string): boolean {
  return SESSION_ID_PATTERN.test(value);
}

export function isAllowedOrigin(origin: string | null): boolean {
  if (origin === null) return false;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol === "https:") return url.host === "diagramtik.vercel.app";
  if (url.protocol === "http:") return url.hostname === "localhost" || url.hostname === "127.0.0.1";
  return false;
}

export function buildLiveUrl(sessionId: string): string {
  return `${DIAGRAMTIK_URL}/edit?live=${sessionId}`;
}

export function parseClientMessage(raw: string | ArrayBuffer): ClientMessageResult {
  const size = typeof raw === "string" ? new TextEncoder().encode(raw).length : raw.byteLength;
  if (size > MAX_SOCKET_MESSAGE_BYTES) {
    return { ok: false, error: "The message is larger than 64 KB." };
  }

  let message: unknown;
  try {
    message = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw));
  } catch {
    return { ok: false, error: "The message is not valid JSON." };
  }

  if (typeof message !== "object" || message === null) {
    return { ok: false, error: "The message must be a JSON object." };
  }
  const { type, code, config: rawConfig } = message as Record<string, unknown>;
  if (type !== "edit") {
    return { ok: false, error: 'Unknown message type. Expected "edit".' };
  }
  if (typeof code !== "string" || typeof rawConfig !== "string") {
    return { ok: false, error: "An edit needs a string code and a string config." };
  }
  // DiagramTik treats a blank config as {}, so a person emptying the Config tab must not be rejected.
  const config = rawConfig.trim() === "" ? "{}" : rawConfig;

  const limitError = validateDiagramLimits(code, config);
  if (limitError) return { ok: false, error: limitError };
  return { ok: true, snapshot: { code, config } };
}

/** Sliding-window rate limiter. */
export class RateLimiter {
  private readonly hits: number[] = [];

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  tryConsume(): boolean {
    const current = this.now();
    while (this.hits.length > 0 && current - this.hits[0] >= this.windowMs) {
      this.hits.shift();
    }
    if (this.hits.length >= this.limit) return false;
    this.hits.push(current);
    return true;
  }
}
