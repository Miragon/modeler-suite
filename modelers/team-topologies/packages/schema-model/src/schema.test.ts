import { describe, expect, it } from "vitest";
import { DIAGRAM_ROOT_ID, DocumentIdRules, associationId } from "./ids.js";
import { DocumentParser, MAX_NESTING_DEPTH } from "./schema.js";
import { SAMPLE_DOCUMENT } from "./sample.js";
import { DOCUMENT_VERSION } from "./types.js";

describe("parseDocument", () => {
  it("accepts the sample document", () => {
    const result = new DocumentParser(SAMPLE_DOCUMENT).result();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.document.nodes).toHaveLength(6);
      expect(result.document.interactions).toHaveLength(4);
      expect(result.document.flows).toHaveLength(1);
      expect(result.document.annotations).toHaveLength(1);
    }
  });

  it("fills in defaults for a sparse object (migration)", () => {
    const result = new DocumentParser({ nodes: [], interactions: [] }).result();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.document.version).toBe(DOCUMENT_VERSION);
      expect(typeof result.document.title).toBe("string");
      expect(result.document.flows).toEqual([]);
      expect(result.document.annotations).toEqual([]);
    }
  });

  it("drops legacy v1 edge interactions and the showFlowOfChange flag", () => {
    const result = new DocumentParser({
      version: 1,
      title: "x",
      showFlowOfChange: true,
      nodes: [
        {
          id: "a",
          type: "platform",
          label: "A",
          position: { x: 0, y: 0 },
          size: { width: 10, height: 10 },
        },
      ],
      // v1 edge shape: no position/size → not a placeable shape → dropped.
      interactions: [{ id: "e1", mode: "collaboration", source: "a", target: "b" }],
    }).result();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.document.version).toBe(DOCUMENT_VERSION);
      expect(result.document.interactions).toHaveLength(0);
      expect("showFlowOfChange" in result.document).toBe(false);
    }
  });

  describe("after dropping legacy interactions", () => {
    const placed = (id: string, mode: string) => ({
      id,
      mode,
      position: { x: 0, y: 0 },
      size: { width: 100, height: 60 },
    });
    const legacy = (id: string) => ({ id, mode: "collaboration", source: "a", target: "b" });
    const issuesOf = (interactions: unknown[]) => {
      const result = new DocumentParser({
        version: 1,
        title: "x",
        nodes: [],
        interactions,
      }).result();
      if (result.ok) throw new Error("expected the document to be refused");
      return result;
    };

    it("reports a schema issue at the file's index", () => {
      const result = issuesOf([
        legacy("e1"),
        placed("i1", "collaboration"),
        legacy("e2"),
        placed("i2", "handover"),
      ]);
      expect(result.issues.map(({ path }) => path)).toEqual([["interactions", 3, "mode"]]);
      expect(result.error).toMatch(/^interactions\.3\.mode: /);
    });

    it("reports an id problem at the file's index", () => {
      const result = issuesOf([
        legacy("e1"),
        placed("i1", "collaboration"),
        placed("i1", "facilitating"),
      ]);
      expect(result.issues).toEqual([
        {
          code: "id-duplicate",
          path: ["interactions", 2, "id"],
          message: expect.stringMatching(/^duplicate id "i1"/),
        },
      ]);
    });

    it("leaves the paths of other collections alone", () => {
      const result = new DocumentParser({
        version: 1,
        title: "x",
        nodes: [{ id: "a", type: "not-a-team" }],
        interactions: [legacy("e1")],
      }).result();
      if (result.ok) throw new Error("expected the document to be refused");
      expect(result.issues.every(({ path }) => path[0] === "nodes" && path[1] === 0)).toBe(true);
    });
  });

  it.each([2, DOCUMENT_VERSION])(
    "refuses a version %i interaction without a size at its path instead of dropping it",
    (version) => {
      const result = new DocumentParser({
        version,
        title: "x",
        nodes: [],
        interactions: [
          { id: "i1", mode: "collaboration", position: { x: 0, y: 0 } },
          { id: "e1", mode: "collaboration", source: "a", target: "b" },
        ],
        flows: [],
      }).result();
      if (result.ok) throw new Error("expected the document to be refused");
      expect(result.issues.map(({ path }) => path)).toEqual([
        ["interactions", 0, "size"],
        ["interactions", 1, "position"],
        ["interactions", 1, "size"],
      ]);
    },
  );

  it("accepts a placed interaction shape", () => {
    const result = new DocumentParser({
      version: 2,
      title: "x",
      nodes: [],
      interactions: [
        {
          id: "i1",
          mode: "collaboration",
          position: { x: 1, y: 2 },
          size: { width: 100, height: 60 },
        },
      ],
      flows: [],
    }).result();
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.document.interactions).toHaveLength(1);
  });

  it("migrates a v2 document by adding an empty annotations list", () => {
    const result = new DocumentParser({
      version: 2,
      title: "x",
      nodes: [],
      interactions: [],
      flows: [],
    }).result();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.document.version).toBe(DOCUMENT_VERSION);
      expect(result.document.annotations).toEqual([]);
    }
  });

  it("accepts free-standing and attached annotations", () => {
    const result = new DocumentParser({
      version: 3,
      title: "x",
      nodes: [],
      interactions: [],
      flows: [],
      annotations: [
        {
          id: "a1",
          text: "Line one\nLine two",
          position: { x: 0, y: 0 },
          size: { width: 200, height: 64 },
        },
        {
          id: "a2",
          text: "Splits in Q3",
          position: { x: 0, y: 100 },
          size: { width: 200, height: 64 },
          attachedTo: "team_x",
        },
      ],
    }).result();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.document.annotations[0].text).toBe("Line one\nLine two");
      expect(result.document.annotations[1].attachedTo).toBe("team_x");
    }
  });

  it("rejects an annotation without text", () => {
    const result = new DocumentParser({
      version: 3,
      title: "x",
      nodes: [],
      interactions: [],
      flows: [],
      annotations: [{ id: "a1", position: { x: 0, y: 0 }, size: { width: 200, height: 64 } }],
    }).result();
    expect(result.ok).toBe(false);
  });

  it("rejects an invalid team type", () => {
    const result = new DocumentParser({
      version: 2,
      title: "x",
      nodes: [
        {
          id: "a",
          type: "not-a-team",
          label: "A",
          position: { x: 0, y: 0 },
          size: { width: 10, height: 10 },
        },
      ],
      interactions: [],
      flows: [],
    }).result();
    expect(result.ok).toBe(false);
  });

  it("rejects a non-object", () => {
    expect(new DocumentParser(42).result().ok).toBe(false);
    expect(new DocumentParser(null).result().ok).toBe(false);
  });

  it("keeps fields it does not know, on the document and on its elements", () => {
    const result = new DocumentParser({
      ...SAMPLE_DOCUMENT,
      "x-vendor": { keep: "me" },
      nodes: [{ ...SAMPLE_DOCUMENT.nodes[0], "x-owner": "team-a" }],
    }).result();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect((result.document as unknown as Record<string, unknown>)["x-vendor"]).toEqual({
      keep: "me",
    });
    expect((result.document.nodes[0] as unknown as Record<string, unknown>)["x-owner"]).toBe(
      "team-a",
    );
  });
});

describe("parseDocument: ids", () => {
  const team = (id: string) => ({
    id,
    type: "platform",
    label: id,
    position: { x: 0, y: 0 },
    size: { width: 10, height: 10 },
  });
  const note = (id: string) => ({
    id,
    text: id,
    position: { x: 0, y: 0 },
    size: { width: 10, height: 10 },
  });
  const documentWith = (nodes: { id: string }[], annotations: { id: string }[] = []) => ({
    version: DOCUMENT_VERSION,
    title: "x",
    nodes,
    interactions: [],
    flows: [],
    annotations,
  });

  it("rejects an id used twice, across collections too", () => {
    const result = new DocumentParser(documentWith([team("a")], [note("a")])).result();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/annotations\.0\.id: duplicate id "a"/);
      expect(result.issues).toEqual([
        {
          code: "id-duplicate",
          path: ["annotations", 0, "id"],
          message: expect.stringMatching(/^duplicate id "a"/),
        },
      ]);
    }
  });

  it("rejects the diagram's own id and diagram-js root ids", () => {
    expect(new DocumentParser(documentWith([team(DIAGRAM_ROOT_ID)])).result().ok).toBe(false);
    expect(new DocumentParser(documentWith([team("__implicitroot_0")])).result().ok).toBe(false);
  });

  it("rejects ids that name built-in object properties, at their path", () => {
    for (const id of ["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf"]) {
      const result = new DocumentParser(documentWith([team("a")], [note(id)])).result();
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.issues).toEqual([
          {
            code: "id-reserved",
            path: ["annotations", 0, "id"],
            message: `"${id}" is reserved: it names a built-in property of JavaScript objects`,
          },
        ]);
      }
    }
    expect(
      new DocumentParser(documentWith([team("team_constructor"), team("Constructor")])).result().ok,
    ).toBe(true);
  });

  it("rejects the id an annotation's connector takes", () => {
    const result = new DocumentParser(
      documentWith([team(associationId("ann_1"))], [note("ann_1")]),
    ).result();
    expect(result.ok).toBe(false);
    expect(new DocumentIdRules(documentWith([team("a")], [note("b")])).problems()).toEqual([]);
  });
});

describe("parseDocument: nesting depth", () => {
  const arraysNestedLevelsDeep = (levels: number): unknown[] => {
    let value: unknown[] = [];
    for (let level = 1; level < levels; level += 1) value = [value];
    return value;
  };
  const withVendorData = (data: unknown) => ({ ...SAMPLE_DOCUMENT, "x-vendor": data });
  const tooDeep = (path: (string | number)[]) => ({
    code: "nesting-outside-limits",
    path,
    message: `objects and arrays may nest at most ${MAX_NESTING_DEPTH} levels deep`,
  });
  const zeros = (count: number): number[] => Array<number>(count).fill(0);

  it("accepts objects and arrays nested as deep as the limit, the document as the first level", () => {
    const result = new DocumentParser(
      withVendorData(arraysNestedLevelsDeep(MAX_NESTING_DEPTH - 1)),
    ).result();
    expect(result.ok).toBe(true);
  });

  it("refuses one level more, with an issue at the first level too deep", () => {
    const result = new DocumentParser(
      withVendorData(arraysNestedLevelsDeep(MAX_NESTING_DEPTH)),
    ).result();
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toEqual([tooDeep(["x-vendor", ...zeros(MAX_NESTING_DEPTH - 1)])]);
  });

  it("counts the levels of an element's own fields and reports every branch in document order", () => {
    const node = {
      ...SAMPLE_DOCUMENT.nodes[0],
      "x-owner": arraysNestedLevelsDeep(MAX_NESTING_DEPTH - 2),
    };
    const result = new DocumentParser({
      ...withVendorData(arraysNestedLevelsDeep(MAX_NESTING_DEPTH)),
      nodes: [node],
    }).result();
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toEqual([
      tooDeep(["nodes", 0, "x-owner", ...zeros(MAX_NESTING_DEPTH - 3)]),
      tooDeep(["x-vendor", ...zeros(MAX_NESTING_DEPTH - 1)]),
    ]);
  });

  it("refuses a document nested far deeper than a recursive walk reaches", () => {
    const result = new DocumentParser(withVendorData(arraysNestedLevelsDeep(100_000))).result();
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toHaveLength(1);
  });

  const arraysAround = (levels: number, innermost: unknown[]): unknown[] => {
    let value = innermost;
    for (let level = 0; level < levels; level += 1) value = [value];
    return value;
  };

  it("reports at most 100 containers too deep, the first ones in document order", () => {
    // The vendor field's value is the second level and the 98 arrays around the wide one end at
    // the 99th, so the wide array is the 100th level and each empty array in it one level too many.
    const wide = Array.from({ length: 100_000 }, (): unknown[] => []);
    const result = new DocumentParser(withVendorData(arraysAround(98, wide))).result();
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toEqual(
      Array.from({ length: 100 }, (_, index) => tooDeep(["x-vendor", ...zeros(98), index])),
    );
    expect(result.error.split("; ")).toHaveLength(100);
  });

  it("accepts a wide array of containers at the last level, and finds the one container below it", () => {
    const wide = Array.from({ length: 200_000 }, (): unknown[] => []);
    expect(new DocumentParser(withVendorData(arraysAround(97, wide))).result().ok).toBe(true);

    wide[199_999] = [[]];
    const result = new DocumentParser(withVendorData(arraysAround(97, wide))).result();
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toEqual([tooDeep(["x-vendor", ...zeros(97), 199_999, 0])]);
  });

  it("walks a container a caller shares or nests in itself without growing exponentially", () => {
    let shared: unknown = 0;
    for (let level = 0; level < 60; level += 1) shared = [shared, shared];
    expect(new DocumentParser(withVendorData(shared)).result().ok).toBe(true);

    const cycle: Record<string, unknown> = {};
    cycle.left = cycle;
    cycle.right = cycle;
    const result = new DocumentParser(withVendorData(cycle)).result();
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const lefts = (count: number): string[] => Array<string>(count).fill("left");
    expect(result.issues).toEqual([
      tooDeep(["x-vendor", ...lefts(MAX_NESTING_DEPTH - 1)]),
      tooDeep(["x-vendor", ...lefts(MAX_NESTING_DEPTH - 2), "right"]),
    ]);
  });
});
