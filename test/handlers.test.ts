import { describe, expect, it } from "vitest";
import { buildDiagramUrls, createState, encodeState, parseDiagramUrl } from "../src/diagram-link";
import { DIAGRAM_TYPES, findDiagramType } from "../src/syntax/catalog";
import { createDiagram, getSyntax, listDiagramTypes, readDiagram } from "../src/tools/handlers";

const CODE = "flowchart TD\n  A[Pedido] --> B[Pagamento]";
const DIAGRAMTIK_LINK =
  "https://diagramtik.vercel.app/edit#pako:eNpVkFFrgzAQgP9KyFMLbX9AHway0jEopbWyh2kfbubUgOYkJuuc-t93ToUtkJDL990duU6mpFDuZVbSIy3AOhEdEiN4BZfXmLd4AYcPaO9iu33qA-8KsvobL9BWaFwvbm_PqzkQDdpPneJ6KsDkN4e8-6CvXkRdV09is4OljhqGyY5GV5ziE6oc7f3v4zk-k9OZTsFpMs0_dowDw8yCVziDo9juuG0GZUG-F2EcorPtDMMJYpOTG-nhdI1XfKyZy42s0FagFQ-kG_1EugIrTOSerwoz8KVLZGIGVnM7es563EhLPi_knls2HNVg3omqBfJf6daadIl9rXikBw25hVkafgAIR4HX";

const textOf = (result: { content: { text: string }[] }) =>
  result.content.map((item) => item.text).join("\n");
const editUrlOf = (text: string) => text.match(/https:\/\/diagramtik\.vercel\.app\/edit#\S+/)?.[0] ?? "";

describe("createDiagram", () => {
  it("returns edit and view links", () => {
    const result = createDiagram({ code: CODE });
    const { editUrl, viewUrl } = buildDiagramUrls(createState(CODE));
    expect(result.isError).toBeUndefined();
    expect(textOf(result)).toContain(editUrl);
    expect(textOf(result)).toContain(viewUrl);
  });

  it("uses the given config", () => {
    const result = createDiagram({ code: CODE, config: '{"theme":"dark"}' });
    expect(parseDiagramUrl(editUrlOf(textOf(result))).mermaid).toBe('{"theme":"dark"}');
  });

  it("rejects empty code", () => {
    const result = createDiagram({ code: "   \n" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/empty/i);
  });

  it("rejects code over 50 KB", () => {
    const result = createDiagram({ code: "flowchart TD\n" + "A-->B\n".repeat(9000) });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("50 KB");
  });

  it("rejects a config that is not a JSON object", () => {
    for (const config of ["theme: dark", "[]"]) {
      expect(createDiagram({ code: CODE, config }).isError, config).toBe(true);
    }
  });
});

describe("readDiagram", () => {
  it("returns code and config", () => {
    const text = textOf(readDiagram({ url: DIAGRAMTIK_LINK }));
    expect(text).toContain("API[API Gateway] -->|AuthorizePayment| SVC(Payment service)");
    expect(text).toContain('"theme": "default"');
  });

  it("reports invalid links", () => {
    const result = readDiagram({ url: "https://example.com" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("DiagramTik or mermaid.live");
  });
});

describe("listDiagramTypes", () => {
  it("lists all ids", () => {
    const text = textOf(listDiagramTypes());
    for (const type of DIAGRAM_TYPES) expect(text).toContain(type.id);
  });
});

describe("getSyntax", () => {
  it("returns example and tips", () => {
    const sequence = findDiagramType("sequence")!;
    const text = textOf(getSyntax({ type: "Sequence" }));
    expect(text).toContain(sequence.example.trim());
    for (const tip of sequence.tips) expect(text).toContain(tip);
  });

  it("rejects unknown types listing valid ids", () => {
    const result = getSyntax({ type: "flow" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("flowchart");
  });
});

describe("size limits in tools", () => {
  it("readDiagram reports a link whose diagram is too large", () => {
    const bomb = `https://diagramtik.vercel.app/edit#${encodeState(createState("A".repeat(2_000_000)))}`;
    const result = readDiagram({ url: bomb });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("50 KB");
  });

  it("createDiagram rejects a config over 8 KB", () => {
    const config = JSON.stringify({ theme: "dark", padding: "x".repeat(9000) });
    const result = createDiagram({ code: CODE, config });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("8 KB");
  });
});
