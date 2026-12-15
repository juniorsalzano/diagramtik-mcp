import type { LiveSession } from "./live/live-session";

export interface Env {
  LIVE_SESSIONS: DurableObjectNamespace<LiveSession>;
}
