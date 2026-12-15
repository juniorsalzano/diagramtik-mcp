import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { generateSessionId, type ServerMessage } from "../../src/live/protocol";

const ALLOWED_ORIGIN = "https://diagramtik.vercel.app";

interface Connection {
  socket: WebSocket;
  messages: ServerMessage[];
  closeCode: Promise<number>;
}

function stubFor(id: string) {
  return env.LIVE_SESSIONS.get(env.LIVE_SESSIONS.idFromName(id));
}

function requestSocket(id: string, headers: Record<string, string>) {
  return exports.default.fetch(`https://mcp.example/sessions/${id}/ws`, { headers });
}

async function connect(id: string, origin = ALLOWED_ORIGIN): Promise<Connection> {
  const response = await requestSocket(id, { Upgrade: "websocket", Origin: origin });
  const socket = response.webSocket;
  if (!socket) throw new Error(`Expected a WebSocket, got status ${response.status}`);
  const messages: ServerMessage[] = [];
  const closeCode = new Promise<number>((resolve) => {
    socket.addEventListener("close", (event) => resolve(event.code));
  });
  socket.addEventListener("message", (event) => {
    messages.push(JSON.parse(event.data as string) as ServerMessage);
  });
  socket.accept();
  return { socket, messages, closeCode };
}

async function waitFor(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("Timed out waiting for the condition");
}

async function waitForAsync(condition: () => Promise<boolean>): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("Timed out waiting for the condition");
}

/** Makes the Durable Object also see a socket whose send and close always throw. */
function withBrokenSocket(state: DurableObjectState): void {
  const broken = {
    send() {
      throw new Error("socket is broken");
    },
    close() {
      throw new Error("socket is broken");
    },
  } as unknown as WebSocket;
  const listSockets = state.getWebSockets.bind(state);
  vi.spyOn(state, "getWebSockets").mockImplementation((tag?: string) => [broken, ...listSockets(tag)]);
}

async function startedSession(config = "{}") {
  const id = generateSessionId();
  const stub = stubFor(id);
  await stub.start({ code: "flowchart TD\n A", config });
  return { id, stub };
}

describe("LiveSession", () => {
  it("rejects missing upgrade, other origins and malformed ids", async () => {
    const id = generateSessionId();
    expect((await requestSocket(id, { Origin: ALLOWED_ORIGIN })).status).toBe(426);
    expect((await requestSocket(id, { Upgrade: "websocket", Origin: "https://evil.com" })).status).toBe(403);
    expect((await requestSocket(id, { Upgrade: "websocket" })).status).toBe(403);
    expect((await requestSocket("abc", { Upgrade: "websocket", Origin: ALLOWED_ORIGIN })).status).toBe(404);
  });

  it("unknown session ends with not_found", async () => {
    const connection = await connect(generateSessionId());
    expect(await connection.closeCode).toBe(4404);
    expect(connection.messages).toEqual([{ type: "ended", reason: "not_found" }]);
  });

  it("browser receives the current snapshot on connect", async () => {
    const { id } = await startedSession();
    const connection = await connect(id);
    await waitFor(() => connection.messages.length > 0);
    expect(connection.messages[0]).toEqual({
      type: "snapshot",
      code: "flowchart TD\n A",
      config: "{}",
      source: "agent",
    });
  });

  it("agent update reaches the browser", async () => {
    const { id, stub } = await startedSession('{"theme":"dark"}');
    const connection = await connect(id);
    await waitFor(() => connection.messages.length === 1);

    expect(await stub.update({ code: "flowchart TD\n B" })).toEqual({ status: "delivered" });
    await waitFor(() => connection.messages.length === 2);
    expect(connection.messages[1]).toEqual({
      type: "snapshot",
      code: "flowchart TD\n B",
      config: '{"theme":"dark"}',
      source: "agent",
    });
    expect(await stub.read()).toMatchObject({ code: "flowchart TD\n B", config: '{"theme":"dark"}', lastEditBy: "agent" });
  });

  it("update without a browser is saved", async () => {
    const { stub } = await startedSession();
    expect(await stub.update({ code: "flowchart TD\n B" })).toEqual({ status: "saved" });
    expect(await stub.read()).toMatchObject({ code: "flowchart TD\n B", browserConnected: false });
  });

  it("update on an unknown session is not_found", async () => {
    const stub = stubFor(generateSessionId());
    expect(await stub.update({ code: "flowchart TD\n B" })).toEqual({ status: "not_found" });
    expect(await stub.read()).toBeNull();
  });

  it("browser edit is stored as user edit", async () => {
    const { id, stub } = await startedSession();
    const editor = await connect(id);
    const watcher = await connect(id);
    await waitFor(() => editor.messages.length === 1 && watcher.messages.length === 1);

    editor.socket.send(JSON.stringify({ type: "edit", code: "flowchart TD\n C", config: "{}" }));
    await waitFor(() => watcher.messages.length === 2);

    expect(watcher.messages[1]).toEqual({ type: "snapshot", code: "flowchart TD\n C", config: "{}", source: "user" });
    expect(await stub.read()).toMatchObject({ code: "flowchart TD\n C", lastEditBy: "user", browserConnected: true });
    expect(editor.messages).toHaveLength(1);
  });

  it("browser disconnect is reflected in read", async () => {
    const { id, stub } = await startedSession();
    const connection = await connect(id);
    await waitFor(() => connection.messages.length === 1);
    expect((await stub.read())?.browserConnected).toBe(true);

    connection.socket.close(1000, "done");
    await connection.closeCode;
    await waitForAsync(async () => (await stub.read())?.browserConnected === false);
  });

  it("browser disconnect without a close code is reflected in read", async () => {
    const { id, stub } = await startedSession();
    const connection = await connect(id);
    await waitFor(() => connection.messages.length === 1);

    connection.socket.close();
    await connection.closeCode;
    await waitForAsync(async () => (await stub.read())?.browserConnected === false);
  });

  it("a broken socket does not fail the agent update", async () => {
    const { id, stub } = await startedSession();
    const connection = await connect(id);
    await waitFor(() => connection.messages.length === 1);

    const outcome = await runInDurableObject(stub, (instance, state) => {
      withBrokenSocket(state);
      return instance.update({ code: "flowchart TD\n B" });
    });

    expect(outcome).toEqual({ status: "delivered" });
    await waitFor(() => connection.messages.length === 2);
    expect(connection.messages[1]).toMatchObject({ type: "snapshot", code: "flowchart TD\n B" });
  });

  it("a broken socket does not keep an expired session", async () => {
    const { stub } = await startedSession();

    await runInDurableObject(stub, (instance, state) => {
      withBrokenSocket(state);
      return instance.alarm();
    });

    expect(await stub.read()).toBeNull();
  });

  it("browser edit after the session expired ends with not_found", async () => {
    const { id, stub } = await startedSession();
    const connection = await connect(id);
    await waitFor(() => connection.messages.length === 1);
    await stub.update({ code: "flowchart TD\n B" });
    await waitFor(() => connection.messages.length === 2);
    await runInDurableObject(stub, (_instance, state) => state.storage.deleteAll());

    connection.socket.send(JSON.stringify({ type: "edit", code: "flowchart TD\n C", config: "{}" }));

    expect(await connection.closeCode).toBe(4404);
    expect(connection.messages[2]).toEqual({ type: "ended", reason: "not_found" });
    expect(await stub.read()).toBeNull();
  });

  it("invalid browser messages keep the session unchanged", async () => {
    const { id, stub } = await startedSession();
    const connection = await connect(id);
    await waitFor(() => connection.messages.length === 1);

    connection.socket.send("not json");
    connection.socket.send(JSON.stringify({ type: "edit", code: "x".repeat(60 * 1024), config: "{}" }));
    await waitFor(() => connection.messages.length === 3);

    expect(connection.messages[1]).toMatchObject({ type: "error" });
    expect(connection.messages[2]).toMatchObject({ type: "error" });
    expect((await stub.read())?.code).toBe("flowchart TD\n A");
  });

  it("agent updates are limited to 60 per minute", async () => {
    const { stub } = await startedSession();
    for (let call = 0; call < 60; call++) {
      expect(await stub.update({ code: `flowchart TD\n N${call}` })).not.toEqual({ status: "rate_limited" });
    }
    expect(await stub.update({ code: "flowchart TD\n Z" })).toEqual({ status: "rate_limited" });
  });

  it("alarm expires the session", async () => {
    const { id, stub } = await startedSession();
    const connection = await connect(id);
    await waitFor(() => connection.messages.length === 1);

    expect(await runDurableObjectAlarm(stub)).toBe(true);

    expect(await connection.closeCode).toBe(4404);
    expect(connection.messages[1]).toEqual({ type: "ended", reason: "expired" });
    expect(await stub.read()).toBeNull();
  });
});
