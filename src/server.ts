import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import packageJson from "../package.json";
import type { LiveSessionGateway } from "./live/gateway";
import { readLiveDiagram, startLiveSession, updateLiveDiagram } from "./tools/live-handlers";
import { createDiagram, getSyntax, listDiagramTypes, readDiagram } from "./tools/handlers";

/** Builds a fresh MCP server per request (createMcpHandler calls this factory). */
export function createServer(gateway: LiveSessionGateway): McpServer {
  const server = new McpServer({ name: "diagramtik-mcp", version: packageJson.version });

  server.registerTool(
    "create_diagram",
    {
      description:
        "Create a Mermaid diagram and get a DiagramTik link to open and edit it. Show the edit link to the user. If unsure about syntax, call get_syntax first.",
      inputSchema: { code: z.string(), config: z.string().optional() },
    },
    async (input) => createDiagram(input),
  );

  server.registerTool(
    "read_diagram",
    {
      description:
        "Read the Mermaid code and config from a DiagramTik or mermaid.live link, so you can change an existing diagram.",
      inputSchema: { url: z.string() },
    },
    async (input) => readDiagram(input),
  );

  server.registerTool(
    "list_diagram_types",
    { description: "List the Mermaid diagram types DiagramTik supports, with their ids." },
    async () => listDiagramTypes(),
  );

  server.registerTool(
    "get_syntax",
    {
      description:
        "Get an example and the common pitfalls for one diagram type (use an id from list_diagram_types).",
      inputSchema: { type: z.string() },
    },
    async (input) => getSyntax(input),
  );

  server.registerTool(
    "start_live_session",
    {
      description:
        "Start a live session: the user opens the returned link in DiagramTik and sees every change you send instantly. Show the live link to the user and ask them to open it before drawing. To continue an existing diagram, read it with read_diagram and pass its code here.",
      inputSchema: { code: z.string().optional(), config: z.string().optional() },
    },
    async (input) => startLiveSession(gateway, input),
  );

  server.registerTool(
    "update_live_diagram",
    {
      description:
        "Replace the diagram in a live session with the full Mermaid code (never a diff). Call read_live_diagram first if the user may have edited it, so you do not overwrite their changes.",
      inputSchema: { sessionId: z.string(), code: z.string(), config: z.string().optional() },
    },
    async (input) => updateLiveDiagram(gateway, input),
  );

  server.registerTool(
    "read_live_diagram",
    {
      description:
        "Read the current diagram of a live session, including the user's own edits, and whether their editor is open.",
      inputSchema: { sessionId: z.string() },
    },
    async (input) => readLiveDiagram(gateway, input),
  );

  return server;
}
