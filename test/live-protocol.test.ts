import { describe, expect, it } from "vitest";
import {
  RateLimiter,
  buildLiveUrl,
  generateSessionId,
  isAllowedOrigin,
  isValidSessionId,
  parseClientMessage,
} from "../src/live/protocol";

describe("session id", () => {
  it("generateSessionId returns 22 url-safe chars, unique", () => {
    const ids = new Set(Array.from({ length: 100 }, () => generateSessionId()));
    expect(ids.size).toBe(100);
    for (const id of ids) expect(isValidSessionId(id)).toBe(true);
  });

  it("isValidSessionId rejects other shapes", () => {
    for (const value of ["abc", "a".repeat(23), "a".repeat(21) + "/", ""]) {
      expect(isValidSessionId(value)).toBe(false);
    }
  });
});

describe("isAllowedOrigin", () => {
  it("accepts DiagramTik and local dev origins", () => {
    for (const origin of ["https://diagramtik.vercel.app", "http://localhost:3000", "http://127.0.0.1:5173"]) {
      expect(isAllowedOrigin(origin)).toBe(true);
    }
  });

  it("rejects everything else", () => {
    for (const origin of [
      null,
      "https://diagramtik.vercel.app.evil.com",
      "https://evil.com",
      "http://diagramtik.vercel.app",
      "https://localhost:3000",
      "not a url",
    ]) {
      expect(isAllowedOrigin(origin)).toBe(false);
    }
  });
});

describe("buildLiveUrl", () => {
  it("builds the live edit url", () => {
    const id = generateSessionId();
    expect(buildLiveUrl(id)).toBe("https://diagramtik.vercel.app/edit?live=" + id);
  });
});

describe("parseClientMessage", () => {
  it("accepts an edit", () => {
    expect(parseClientMessage('{"type":"edit","code":"flowchart TD\\n A","config":"{}"}')).toEqual({
      ok: true,
      snapshot: { code: "flowchart TD\n A", config: "{}" },
    });
  });

  it("accepts an edit with empty code", () => {
    expect(parseClientMessage('{"type":"edit","code":"","config":"{}"}')).toEqual({
      ok: true,
      snapshot: { code: "", config: "{}" },
    });
  });

  it.each(['""', '"  "'])("normalizes a blank config (%s) to {}", (blank) => {
    expect(parseClientMessage(`{"type":"edit","code":"flowchart TD\\n A","config":${blank}}`)).toEqual({
      ok: true,
      snapshot: { code: "flowchart TD\n A", config: "{}" },
    });
  });

  it("accepts an ArrayBuffer", () => {
    const buffer = new TextEncoder().encode('{"type":"edit","code":"x","config":"{}"}').buffer;
    expect(parseClientMessage(buffer).ok).toBe(true);
  });

  it("rejects bad input", () => {
    const inputs = [
      "not json",
      '{"type":"hello"}',
      '{"type":"edit","code":1,"config":"{}"}',
      '{"type":"edit","code":"x","config":"[]"}',
      JSON.stringify({ type: "edit", code: "a".repeat(51_201), config: "{}" }),
      "a".repeat(65_537),
    ];
    for (const input of inputs) {
      const result = parseClientMessage(input);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).not.toBe("");
    }
  });
});

describe("RateLimiter", () => {
  it("allows limit per window", () => {
    let now = 0;
    const limiter = new RateLimiter(60, 60_000, () => now);
    for (let i = 0; i < 60; i++) expect(limiter.tryConsume()).toBe(true);
    expect(limiter.tryConsume()).toBe(false);
    now = 60_001;
    expect(limiter.tryConsume()).toBe(true);
  });
});
