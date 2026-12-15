import { createMcpHandler } from "agents/mcp/server";
import type { Env } from "./env";
import { isAllowedOrigin, isValidSessionId } from "./live/protocol";
import { createLiveSessionGateway } from "./live/gateway";
import { createServer } from "./server";

export { LiveSession } from "./live/live-session";

const REPOSITORY_URL = "https://github.com/juniorsalzano/diagramtik-mcp";
const SESSION_SOCKET_PATH = /^\/sessions\/([^/]+)\/ws$/;

function handleSessionSocket(request: Request, env: Env, sessionId: string): Promise<Response> | Response {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return new Response("Expected a WebSocket upgrade", { status: 426 });
  }
  if (!isAllowedOrigin(request.headers.get("Origin"))) {
    return new Response("Origin not allowed", { status: 403 });
  }
  if (!isValidSessionId(sessionId)) return new Response("Not found", { status: 404 });

  return env.LIVE_SESSIONS.get(env.LIVE_SESSIONS.idFromName(sessionId)).fetch(request);
}

export default {
  fetch(request, env, ctx) {
    const { pathname, origin } = new URL(request.url);

    if (pathname === "/mcp") {
      const handler = createMcpHandler(() => createServer(createLiveSessionGateway(env.LIVE_SESSIONS)), { route: "/mcp" });
      return handler(request, env, ctx);
    }

    const sessionSocket = SESSION_SOCKET_PATH.exec(pathname);
    if (sessionSocket) return handleSessionSocket(request, env, sessionSocket[1]);

    if (pathname === "/health") return Response.json({ status: "ok" });

    if (pathname === "/") {
      return new Response(
        [
          "DiagramTik MCP: lets AI agents create Mermaid diagrams in DiagramTik.",
          `MCP endpoint (Streamable HTTP): ${origin}/mcp`,
          `Source and setup: ${REPOSITORY_URL}`,
        ].join("\n"),
        { headers: { "content-type": "text/plain; charset=utf-8" } },
      );
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
