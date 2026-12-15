import { deflate, inflate } from "pako";

/**
 * Encodes and decodes DiagramTik links.
 *
 * The format must stay byte-for-byte compatible with DiagramTik (and mermaid.live):
 * `#pako:<base64url(deflate(json))>`, deflate level 9, no `=` padding.
 */

export const DIAGRAMTIK_URL = "https://diagramtik.vercel.app";

/** Same text as DiagramTik's DEFAULT_MERMAID_CONFIG, so new links open with the editor's default theme. */
export const DEFAULT_MERMAID_CONFIG = JSON.stringify({ theme: "redux-color" }, null, 2);

export const MAX_CODE_BYTES = 51_200;

const PAKO_PREFIX = "pako:";
const ACCEPTED_HOSTS = new Set(["diagramtik.vercel.app", "mermaid.live", "localhost"]);

export interface DiagramState {
  code: string;
  mermaid: string;
  [key: string]: unknown;
}

export class DiagramLinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiagramLinkError";
  }
}

/** Builds a state with DiagramTik's defaults, in the same key order the editor writes. */
export function createState(code: string, config: string = DEFAULT_MERMAID_CONFIG): DiagramState {
  return {
    code,
    mermaid: config,
    grid: true,
    rough: false,
    panZoom: true,
    autoSync: true,
    updateDiagram: true,
  };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function encodeState(state: DiagramState): string {
  const compressed = deflate(new TextEncoder().encode(JSON.stringify(state)), { level: 9 });
  return `${PAKO_PREFIX}${toBase64Url(compressed)}`;
}

/** Accepts the hash with or without the leading `#`. Returns null when it is not a valid state. */
export function decodeState(value: string): DiagramState | null {
  const hash = value.startsWith("#") ? value.slice(1) : value;
  if (!hash.startsWith(PAKO_PREFIX)) return null;

  try {
    const json = new TextDecoder().decode(inflate(fromBase64Url(hash.slice(PAKO_PREFIX.length))));
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || typeof (parsed as DiagramState).code !== "string") {
      return null;
    }
    const state = parsed as DiagramState;
    return { ...state, mermaid: typeof state.mermaid === "string" ? state.mermaid : "{}" };
  } catch {
    return null;
  }
}

export function buildDiagramUrls(state: DiagramState): { editUrl: string; viewUrl: string } {
  const hash = encodeState(state);
  return {
    editUrl: `${DIAGRAMTIK_URL}/edit#${hash}`,
    viewUrl: `${DIAGRAMTIK_URL}/view#${hash}`,
  };
}

/** Reads a DiagramTik or mermaid.live link. Throws DiagramLinkError when it is not one. */
export function parseDiagramUrl(input: string): DiagramState {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new DiagramLinkError("This is not a valid URL.");
  }

  if (!ACCEPTED_HOSTS.has(url.hostname)) {
    throw new DiagramLinkError("Only DiagramTik or mermaid.live links are supported.");
  }

  const state = decodeState(url.hash);
  if (!state) {
    throw new DiagramLinkError("The link does not contain a valid diagram (expected #pako:...).");
  }
  return state;
}
