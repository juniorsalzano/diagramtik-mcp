import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server";

const REPOSITORY_URL = "https://github.com/juniorsalzano/diagramtik-mcp";

const mcpHandler = createMcpHandler(createServer, { route: "/mcp" });

export default {
  fetch(request, env, ctx) {
    const { pathname, origin } = new URL(request.url);

    if (pathname === "/mcp") return mcpHandler(request, env, ctx);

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
} satisfies ExportedHandler;
