import { describe, expect, it } from "vitest";
import { DIAGRAM_TYPES, findDiagramType } from "../src/syntax/catalog";

describe("syntax catalog", () => {
  it("has the 22 DiagramTik types", () => {
    expect(DIAGRAM_TYPES).toHaveLength(22);
    expect(new Set(DIAGRAM_TYPES.map((type) => type.id)).size).toBe(22);
  });

  it("every example starts with its keyword", () => {
    for (const type of DIAGRAM_TYPES) {
      expect(type.example.trimStart().startsWith(type.keyword), type.id).toBe(true);
    }
  });

  it("core types have tips", () => {
    for (const id of ["flowchart", "sequence", "class", "state", "er", "gantt"]) {
      expect(findDiagramType(id)?.tips.length ?? 0, id).toBeGreaterThanOrEqual(3);
    }
  });

  it("findDiagramType ignores case and spaces", () => {
    expect(findDiagramType(" Sequence ")?.keyword).toBe("sequenceDiagram");
    expect(findDiagramType("flow")).toBeUndefined();
  });
});
