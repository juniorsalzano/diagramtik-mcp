import { DEFAULT_MERMAID_CONFIG } from "../diagram-link";
import type { LiveSessionGateway } from "../live/gateway";
import { buildLiveUrl, generateSessionId, isValidSessionId, LIVE_PLACEHOLDER_CODE } from "../live/protocol";
import { error, text, type ToolResult } from "./handlers";
import { validateDiagramInput } from "./validation";

const NOT_FOUND = "Unknown or expired live session. Start a new one with start_live_session.";
const RATE_LIMITED = "Too many updates (limit: 60 per minute). Wait a moment and send fewer, larger updates.";

export async function startLiveSession(
  gateway: LiveSessionGateway,
  input: { code?: string; config?: string },
  newId: () => string = generateSessionId,
): Promise<ToolResult> {
  const code = input.code ?? LIVE_PLACEHOLDER_CODE;
  const problem = validateDiagramInput(code, input.config);
  if (problem) return error(problem);

  const sessionId = newId();
  await gateway.start(sessionId, { code, config: input.config ?? DEFAULT_MERMAID_CONFIG });
  return text(
    [
      `Live session: ${sessionId}`,
      `Live link: ${buildLiveUrl(sessionId)}`,
      "Ask the user to open the live link now. Then send the full diagram with update_live_diagram; it appears in their editor instantly.",
    ].join("\n"),
  );
}

export async function updateLiveDiagram(
  gateway: LiveSessionGateway,
  input: { sessionId: string; code: string; config?: string },
): Promise<ToolResult> {
  if (!isValidSessionId(input.sessionId)) return error(NOT_FOUND);
  const problem = validateDiagramInput(input.code, input.config);
  if (problem) return error(problem);

  const { status } = await gateway.update(input.sessionId, { code: input.code, config: input.config });
  switch (status) {
    case "delivered":
      return text("Updated. The diagram is shown in the user's editor.");
    case "saved":
      return text(`Saved, but the live link is not open yet. Ask the user to open: ${buildLiveUrl(input.sessionId)}`);
    case "rate_limited":
      return error(RATE_LIMITED);
    case "not_found":
      return error(NOT_FOUND);
  }
}

export async function readLiveDiagram(
  gateway: LiveSessionGateway,
  input: { sessionId: string },
): Promise<ToolResult> {
  if (!isValidSessionId(input.sessionId)) return error(NOT_FOUND);
  const state = await gateway.read(input.sessionId);
  if (!state) return error(NOT_FOUND);
  return text(
    `Mermaid code:\n${state.code}\n\nConfig:\n${state.config}\n\nLast edit by: ${state.lastEditBy}\nEditor open: ${state.browserConnected ? "yes" : "no"}`,
  );
}
