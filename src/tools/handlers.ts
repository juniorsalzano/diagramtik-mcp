import {
  DiagramLinkError,
  MAX_CODE_BYTES,
  MAX_CONFIG_BYTES,
  buildDiagramUrls,
  createState,
  parseDiagramUrl,
} from "../diagram-link";
import { DIAGRAM_TYPES, findDiagramType } from "../syntax/catalog";

/**
 * Pure tool handlers: validated input in, MCP tool result out.
 * Errors are returned as results with `isError: true`, never thrown, so the agent can read and fix them.
 */

export type ToolResult = { content: { type: "text"; text: string }[]; isError?: true };

const text = (value: string): ToolResult => ({ content: [{ type: "text", text: value }] });
const error = (value: string): ToolResult => ({ ...text(value), isError: true });

const validIds = () => DIAGRAM_TYPES.map((type) => type.id).join(", ");

function isJsonObject(value: string): boolean {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

export function createDiagram(input: { code: string; config?: string }): ToolResult {
  if (input.code.trim() === "") {
    return error("The Mermaid code is empty. Send the full diagram code.");
  }
  if (new TextEncoder().encode(input.code).length > MAX_CODE_BYTES) {
    return error("The Mermaid code is larger than 50 KB. Split it into smaller diagrams.");
  }
  if (input.config !== undefined && new TextEncoder().encode(input.config).length > MAX_CONFIG_BYTES) {
    return error("The config is larger than 8 KB. Send only the Mermaid options you need.");
  }
  if (input.config !== undefined && !isJsonObject(input.config)) {
    return error('The config must be a JSON object, for example {"theme": "dark"}.');
  }

  const { editUrl, viewUrl } = buildDiagramUrls(createState(input.code, input.config));
  return text(
    [
      `Edit: ${editUrl}`,
      `View: ${viewUrl}`,
      "Show the edit link to the user: it opens the diagram in DiagramTik, ready to edit.",
    ].join("\n"),
  );
}

export function readDiagram(input: { url: string }): ToolResult {
  try {
    const state = parseDiagramUrl(input.url);
    return text(`Mermaid code:\n${state.code}\n\nConfig:\n${state.mermaid}`);
  } catch (cause) {
    if (cause instanceof DiagramLinkError) return error(cause.message);
    throw cause;
  }
}

export function listDiagramTypes(): ToolResult {
  return text(DIAGRAM_TYPES.map((type) => `${type.id}: ${type.name}. ${type.summary}`).join("\n"));
}

export function getSyntax(input: { type: string }): ToolResult {
  const type = findDiagramType(input.type);
  if (!type) {
    return error(`Unknown diagram type "${input.type}". Valid ids: ${validIds()}.`);
  }
  return text(
    [
      `${type.name} (${type.keyword}): ${type.summary}`,
      "",
      "Example:",
      type.example.trim(),
      "",
      "Tips:",
      ...type.tips.map((tip) => `- ${tip}`),
    ].join("\n"),
  );
}
