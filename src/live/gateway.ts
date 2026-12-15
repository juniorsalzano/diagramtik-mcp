import type { LiveSession } from "./live-session";
import type { LiveSessionState, LiveSnapshot, UpdateOutcome } from "./protocol";

export interface LiveSessionGateway {
  start(sessionId: string, snapshot: LiveSnapshot): Promise<void>;
  update(sessionId: string, change: { code: string; config?: string }): Promise<UpdateOutcome>;
  read(sessionId: string): Promise<LiveSessionState | null>;
}

/** Talks to the LiveSession Durable Object of each session through RPC. */
export function createLiveSessionGateway(namespace: DurableObjectNamespace<LiveSession>): LiveSessionGateway {
  const stubFor = (sessionId: string) => namespace.get(namespace.idFromName(sessionId));
  return {
    start: (sessionId, snapshot) => stubFor(sessionId).start(snapshot),
    update: (sessionId, change) => stubFor(sessionId).update(change),
    read: (sessionId) => stubFor(sessionId).read(),
  };
}
