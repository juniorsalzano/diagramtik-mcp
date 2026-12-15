import { MAX_CODE_BYTES, MAX_CONFIG_BYTES } from "../diagram-link";

const encoder = new TextEncoder();

export function isJsonObject(value: string): boolean {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

/** Size and config checks shared by every entry point. Returns an error message, or null when valid. */
export function validateDiagramLimits(code: string, config?: string): string | null {
  if (encoder.encode(code).length > MAX_CODE_BYTES) {
    return "The Mermaid code is larger than 50 KB. Split it into smaller diagrams.";
  }
  if (config !== undefined && encoder.encode(config).length > MAX_CONFIG_BYTES) {
    return "The config is larger than 8 KB. Send only the Mermaid options you need.";
  }
  if (config !== undefined && !isJsonObject(config)) {
    return 'The config must be a JSON object, for example {"theme": "dark"}.';
  }
  return null;
}

/** Validation for creating a diagram: empty code is an error. Returns an error message, or null when valid. */
export function validateDiagramInput(code: string, config?: string): string | null {
  if (code.trim() === "") {
    return "The Mermaid code is empty. Send the full diagram code.";
  }
  return validateDiagramLimits(code, config);
}
