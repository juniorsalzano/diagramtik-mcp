import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import packageJson from "../package.json";
import { createDiagram, getSyntax, listDiagramTypes, readDiagram } from "./tools/handlers";

/** Builds a fresh MCP server per request (createMcpHandler calls this factory). */
export function createServer(): McpServer {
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

  return server;
}
