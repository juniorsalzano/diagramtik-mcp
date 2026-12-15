import { Inflate, deflate } from "pako";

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
export const MAX_CONFIG_BYTES = 8_192;
/** Longest link read_diagram accepts. A 50 KB diagram compresses to far less than this. */
export const MAX_LINK_LENGTH = 100_000;
/**
 * Ceiling for the inflated JSON, to stop decompression bombs early (a 2 KB link can inflate to megabytes).
 * Generous on purpose: JSON escaping can double the size of the code; the 50 KB code limit is checked after decoding.
 */
const MAX_INFLATED_BYTES = 262_144;

const TOO_LARGE_MESSAGE = "The diagram in this link is larger than 50 KB.";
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

class InflatedTooLarge extends Error {}

/** Inflates, aborting as soon as the output passes MAX_INFLATED_BYTES. Returns null on corrupt data. */
function inflateCapped(bytes: Uint8Array): Uint8Array | null {
  const inflator = new Inflate();
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Without the `to: "string"` option, pako always emits Uint8Array chunks.
  inflator.onData = (data) => {
    const chunk = data as Uint8Array;
    size += chunk.length;
    if (size > MAX_INFLATED_BYTES) throw new InflatedTooLarge();
    chunks.push(chunk);
  };
  inflator.onEnd = () => {};
  inflator.push(bytes, true);
  if (inflator.err) return null;

  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

/**
 * Accepts the hash with or without the leading `#`. Returns null when it is not a valid state.
 * Throws DiagramLinkError when the diagram is larger than the 50 KB limit.
 */
export function decodeState(value: string): DiagramState | null {
  const hash = value.startsWith("#") ? value.slice(1) : value;
  if (!hash.startsWith(PAKO_PREFIX)) return null;

  let inflated: Uint8Array | null;
  try {
    inflated = inflateCapped(fromBase64Url(hash.slice(PAKO_PREFIX.length)));
  } catch (cause) {
    if (cause instanceof InflatedTooLarge) throw new DiagramLinkError(TOO_LARGE_MESSAGE);
    return null;
  }
  if (!inflated) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(inflated));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || typeof (parsed as DiagramState).code !== "string") {
    return null;
  }
  const state = parsed as DiagramState;
  if (new TextEncoder().encode(state.code).length > MAX_CODE_BYTES) {
    throw new DiagramLinkError(TOO_LARGE_MESSAGE);
  }
  return { ...state, mermaid: typeof state.mermaid === "string" ? state.mermaid : "{}" };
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
  if (input.length > MAX_LINK_LENGTH) {
    throw new DiagramLinkError("This link is too long to be a DiagramTik diagram (over 100 KB).");
  }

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
