import { describe, expect, it } from "vitest";
import { DEFAULT_MERMAID_CONFIG } from "../src/diagram-link";
import type { LiveSessionGateway } from "../src/live/gateway";
import {
  buildLiveUrl,
  LIVE_PLACEHOLDER_CODE,
  type LiveSessionState,
  type LiveSnapshot,
  type UpdateOutcome,
} from "../src/live/protocol";
import { readLiveDiagram, startLiveSession, updateLiveDiagram } from "../src/tools/live-handlers";

const ID = "AAAAAAAAAAAAAAAAAAAAAA";

class FakeGateway implements LiveSessionGateway {
  started = new Map<string, LiveSnapshot>();
  calls = 0;
  outcome: UpdateOutcome = { status: "delivered" };
  state: LiveSessionState | null = null;

  async start(sessionId: string, snapshot: LiveSnapshot) {
    this.started.set(sessionId, snapshot);
  }
  async update() {
    this.calls++;
    return this.outcome;
  }
  async read() {
    this.calls++;
    return this.state;
  }
}

const textOf = (result: { content: { text: string }[] }) => result.content[0].text;

describe("live handlers", () => {
  it("start creates a session and returns the live link", async () => {
    const fake = new FakeGateway();
    const code = "flowchart TD\n A";
    const result = await startLiveSession(fake, { code }, () => ID);
    expect(textOf(result)).toContain(ID);
    expect(textOf(result)).toContain(buildLiveUrl(ID));
    expect(fake.started.get(ID)).toEqual({ code, config: DEFAULT_MERMAID_CONFIG });
  });

  it("start without code uses the placeholder", async () => {
    const fake = new FakeGateway();
    await startLiveSession(fake, {}, () => ID);
    expect(fake.started.get(ID)?.code).toBe(LIVE_PLACEHOLDER_CODE);
  });

  it("start validates like create_diagram", async () => {
    const fake = new FakeGateway();
    expect((await startLiveSession(fake, { code: "  " }, () => ID)).isError).toBe(true);
    expect((await startLiveSession(fake, { code: "flowchart TD\n A", config: "[]" }, () => ID)).isError).toBe(true);
    expect(fake.started.size).toBe(0);
  });

  it("update reports delivered and saved", async () => {
    const fake = new FakeGateway();
    const input = { sessionId: ID, code: "flowchart TD\n A" };
    expect(textOf(await updateLiveDiagram(fake, input))).toContain("shown in the user's editor");
    fake.outcome = { status: "saved" };
    const saved = textOf(await updateLiveDiagram(fake, input));
    expect(saved).toContain("not open yet");
    expect(saved).toContain(buildLiveUrl(ID));
  });

  it("update on unknown or malformed sessions asks for a new one", async () => {
    const fake = new FakeGateway();
    fake.outcome = { status: "not_found" };
    const unknown = await updateLiveDiagram(fake, { sessionId: ID, code: "flowchart TD\n A" });
    expect(unknown.isError).toBe(true);
    expect(textOf(unknown)).toContain("start_live_session");

    fake.calls = 0;
    const malformed = await updateLiveDiagram(fake, { sessionId: "abc", code: "flowchart TD\n A" });
    expect(malformed.isError).toBe(true);
    expect(textOf(malformed)).toContain("start_live_session");
    expect(fake.calls).toBe(0);
  });

  it("update rejects invalid input without calling the gateway", async () => {
    const fake = new FakeGateway();
    expect((await updateLiveDiagram(fake, { sessionId: ID, code: " " })).isError).toBe(true);
    expect(fake.calls).toBe(0);
  });

  it("update rate limited", async () => {
    const fake = new FakeGateway();
    fake.outcome = { status: "rate_limited" };
    const result = await updateLiveDiagram(fake, { sessionId: ID, code: "flowchart TD\n A" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("Wait a moment");
    expect(textOf(result)).toContain("fewer");
  });

  it("read returns code, config, who edited last and connection", async () => {
    const fake = new FakeGateway();
    fake.state = { code: "flowchart TD\n B", config: '{"theme":"dark"}', lastEditBy: "user", updatedAt: 1, browserConnected: true };
    const text = textOf(await readLiveDiagram(fake, { sessionId: ID }));
    expect(text).toContain("flowchart TD\n B");
    expect(text).toContain('{"theme":"dark"}');
    expect(text).toContain("Last edit by: user");
    expect(text).toContain("Editor open: yes");
  });

  it("read on unknown session", async () => {
    const fake = new FakeGateway();
    const result = await readLiveDiagram(fake, { sessionId: ID });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("start_live_session");
    expect((await readLiveDiagram(fake, { sessionId: "abc" })).isError).toBe(true);
  });
});
