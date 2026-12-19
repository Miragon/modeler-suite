import { describe, expect, it } from "vitest";
import {
  DOCUMENT_PROBLEM_CODES,
  EMPTY_DOCUMENT,
  EXAMPLE_DOCUMENT,
  documentProblems,
  type DocumentProblem,
} from "../src/index.js";

function story(businessObjects: unknown[], extra: Record<string, unknown> = {}): string {
  return JSON.stringify(
    {
      iconSet: { name: "", actors: {}, workObjects: {} },
      domainStory: { businessObjects, title: "", description: "", version: "4.0.0", ...extra },
    },
    null,
    2,
  );
}

const ICON_SET = { name: "", actors: {}, workObjects: {} };

const ACTOR = { id: "shape_a", type: "domainStory:actorPerson", name: "A", x: 0, y: 0 };

function codes(text: string): string[] {
  return documentProblems(text).map((problem) => problem.code);
}

/** The text a finding marks. */
function marked(text: string, problem: DocumentProblem): string {
  return text.slice(problem.offset, problem.offset + problem.length);
}

describe("documentProblems", () => {
  it("finds nothing in a blank text, which opens as the empty story", () => {
    expect(documentProblems("")).toEqual([]);
    expect(documentProblems(" \r\n\t")).toEqual([]);
  });

  it("finds nothing in the empty story, the example or a legacy DST array", () => {
    expect(documentProblems(EMPTY_DOCUMENT)).toEqual([]);
    expect(documentProblems(EXAMPLE_DOCUMENT)).toEqual([]);
    expect(documentProblems(JSON.stringify([ACTOR, { version: "1.5.0" }]))).toEqual([]);
    expect(
      documentProblems(JSON.stringify({ domain: JSON.stringify(ICON_SET), dst: "[]" })),
    ).toEqual([]);
  });

  it("reports a JSON syntax error at its line and column", () => {
    const text = '{\n  "domainStory": {\n    "title": "x",,\n  }\n}';
    const [first] = documentProblems(text);
    expect(first).toMatchObject({
      code: "json-unreadable",
      severity: "error",
      start: { line: 2, character: 17 },
    });
    expect(first!.message).toMatch(/^Invalid JSON: /);
  });

  it("reports comments and trailing commas, which egon-core's JSON.parse rejects", () => {
    expect(codes('// a note\n{"domainStory": {"businessObjects": []}}')).toContain(
      "json-unreadable",
    );
    expect(codes('{"domainStory": {"businessObjects": [],}}')).toContain("json-unreadable");
  });

  it("reports a cut-off text at its end", () => {
    const text = EXAMPLE_DOCUMENT.slice(0, 200);
    const problems = documentProblems(text);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.code === "json-unreadable")).toBe(true);
  });

  it.each([["null"], ["42"], ['"a domain story"'], ["true"]])(
    "reports %s as no domain story",
    (text) => {
      expect(documentProblems(text)).toEqual([
        expect.objectContaining({
          code: "document-unreadable",
          severity: "error",
          offset: 0,
          start: { line: 0, character: 0 },
        }),
      ]);
    },
  );

  it("reports a JSON object without a story", () => {
    expect(codes('{"iconSet": {"name": "", "actors": {}, "workObjects": {}}}')).toEqual([
      "story-missing",
    ]);
    expect(codes("{}")).toEqual(["story-missing"]);
  });

  it("reports a story without its element list, at its key", () => {
    const text = '{\n  "domainStory": {\n    "title": "x"\n  }\n}';
    const [problem] = documentProblems(text);
    expect(problem).toMatchObject({ code: "elements-missing", start: { line: 1, character: 2 } });
    expect(marked(text, problem!)).toBe('"domainStory"');
  });

  it("warns of a version newer than the one it writes, and accepts older ones", () => {
    const text = story([], { version: "5.0.0" });
    const [problem] = documentProblems(text);
    expect(problem).toMatchObject({ code: "version-unknown", severity: "warning" });
    expect(marked(text, problem!)).toBe('"5.0.0"');
    expect(codes(story([], { version: "4.1.0" }))).toEqual(["version-unknown"]);
    expect(codes(story([], { version: "four" }))).toEqual(["version-unknown"]);
    expect(codes(story([], { version: "2.2.0" }))).toEqual([]);
    expect(codes(story([], { version: "4.0.0" }))).toEqual([]);
  });

  it("reports a version that is no text as an error", () => {
    expect(documentProblems(story([], { version: 4 }))).toEqual([
      expect.objectContaining({ code: "version-unreadable", severity: "error" }),
    ]);
  });

  it("reports an element without an id, at the element", () => {
    const text = story([{ type: "domainStory:actorPerson", x: 0, y: 0 }]);
    const [problem] = documentProblems(text);
    expect(problem).toMatchObject({ code: "id-missing", severity: "error" });
    expect(marked(text, problem!).startsWith("{")).toBe(true);
  });

  it("reports the second element with an id, at its id", () => {
    const text = story([ACTOR, { ...ACTOR, x: 90 }]);
    const problems = documentProblems(text);
    expect(problems).toEqual([expect.objectContaining({ code: "id-duplicate" })]);
    expect(marked(text, problems[0]!)).toBe('"shape_a"');
    expect(problems[0]!.offset).toBeGreaterThan(text.indexOf('"shape_a"'));
  });

  it("reports an element without a type, or of another notation", () => {
    expect(codes(story([{ id: "shape_1" }]))).toEqual(["type-missing"]);
    const text = story([{ ...ACTOR, type: "bpmn:Task" }]);
    const [problem] = documentProblems(text);
    expect(problem!.code).toBe("type-unknown");
    expect(marked(text, problem!)).toBe('"bpmn:Task"');
  });

  it("reports a shape without a place or with a size of nothing, at the field", () => {
    expect(codes(story([{ id: "shape_1", type: "domainStory:actorPerson" }]))).toEqual([
      "position-unreadable",
      "position-unreadable",
    ]);
    const text = story([{ ...ACTOR, x: "100", width: 0 }]);
    const problems = documentProblems(text);
    expect(problems.map((problem) => [problem.code, marked(text, problem)])).toEqual([
      ["position-unreadable", '"100"'],
      ["size-unreadable", "0"],
    ]);
  });

  it("reports a shape placed further out than a 32-bit float, which the canvas cannot draw", () => {
    const largest = 3.4028234663852886e38;
    expect(codes(story([{ ...ACTOR, x: largest, y: -largest }]))).toEqual([]);
    const text = story([{ ...ACTOR, x: 3.5e38, y: -1e39 }]);
    const problems = documentProblems(text);
    expect(problems.map((problem) => [problem.code, marked(text, problem)])).toEqual([
      ["position-outside-limits", "3.5e+38"],
      ["position-outside-limits", "-1e+39"],
    ]);
    expect(codes(story([{ id: "shape_g", type: "domainStory:group", x: 1e308, y: 0 }]))).toEqual([
      "position-outside-limits",
    ]);
  });

  it("reports an activity or a connection without one of its ends", () => {
    const activity = { id: "connection_1", type: "domainStory:activity", source: "shape_a" };
    expect(codes(story([ACTOR, activity]))).toEqual(["target-missing"]);
    const connection = {
      id: "connection_2",
      type: "domainStory:connection",
      source: "",
      target: 7,
    };
    expect(codes(story([connection]))).toEqual(["source-missing", "target-missing"]);
  });

  it("reports an element that is no object", () => {
    expect(codes(story([42]))).toEqual(["element-unreadable"]);
  });

  it("reads a story or a legacy list written as JSON text, and reports one that does not read", () => {
    expect(codes(JSON.stringify({ domainStory: JSON.stringify([ACTOR]) }))).toEqual([]);
    const text = JSON.stringify({ domainStory: "garbage" });
    const [problem] = documentProblems(text);
    expect(problem).toMatchObject({ code: "story-unreadable", severity: "error" });
    expect(marked(text, problem!)).toBe('"garbage"');
    expect(codes(JSON.stringify({ dst: "garbage" }))).toEqual(["story-unreadable"]);
    expect(codes(JSON.stringify({ dst: 5 }))).toEqual(["story-unreadable"]);
    expect(codes(JSON.stringify({ dst: JSON.stringify({ businessObjects: [] }) }))).toEqual([
      "story-unreadable",
    ]);
  });

  it("points every finding in a level written as JSON text at that text", () => {
    const text = JSON.stringify({ dst: JSON.stringify([ACTOR, { ...ACTOR, x: 9 }]) });
    const [problem] = documentProblems(text);
    expect(problem!.code).toBe("id-duplicate");
    expect(marked(text, problem!).startsWith('"[')).toBe(true);
  });

  it("checks the elements of a legacy list as those of a story", () => {
    expect(codes(JSON.stringify({ dst: [ACTOR, { ...ACTOR, x: 9 }] }))).toEqual(["id-duplicate"]);
    expect(codes(JSON.stringify([ACTOR, { ...ACTOR, x: 9 }]))).toEqual(["id-duplicate"]);
    expect(codes(JSON.stringify([ACTOR, { version: 5 }]))).toEqual(["version-unreadable"]);
    expect(codes(JSON.stringify({ dst: [ACTOR, { info: 5 }] }))).toEqual([
      "description-unreadable",
    ]);
    expect(codes(JSON.stringify({ dst: [{ info: 5 }, { info: "later" }] }))).toEqual([]);
  });

  it("reports an icon set that does not read, wherever the file keeps it", () => {
    expect(codes(JSON.stringify({ iconSet: 5, domainStory: { businessObjects: [] } }))).toEqual([
      "icon-set-unreadable",
    ]);
    expect(codes(JSON.stringify({ domain: "{", dst: [] }))).toEqual(["icon-set-unreadable"]);
    expect(codes(JSON.stringify({ domain: "{}", dst: "[]" }))).toEqual([
      "icon-set-unreadable",
      "icon-set-unreadable",
    ]);
    const text = story([], {});
    const broken = text.replace('"actors": {}', '"actors": { "Person": 5 }');
    const [problem] = documentProblems(broken);
    expect(problem).toMatchObject({ code: "icon-set-unreadable" });
    expect(marked(broken, problem!)).toBe("5");
  });

  it("reports a title, a description or a scope that does not read", () => {
    expect(codes(story([], { title: 5 }))).toEqual(["title-unreadable"]);
    expect(codes(story([], { description: {} }))).toEqual(["description-unreadable"]);
    expect(codes(story([], { scope: "sea-level" }))).toEqual(["scope-unreadable"]);
    expect(codes(story([], { scope: [] }))).toEqual(["scope-unreadable"]);
    expect(codes(story([], { scope: { granularity: 5 } }))).toEqual(["scope-unreadable"]);
  });

  // egon-core 0.6 reads a null title or description as none, and keeps a scope it does not know.
  it("opens a null title, description or scope, and any text in the scope", () => {
    expect(codes(story([], { title: null, description: null, scope: null }))).toEqual([]);
    expect(
      codes(
        story([], {
          scope: { granularity: "sky-level", pointInTime: null, domainPurity: "pure", other: 1 },
        }),
      ),
    ).toEqual([]);
  });

  it("reports an empty or reserved id, and a type of no element family", () => {
    expect(codes(story([{ ...ACTOR, id: "" }]))).toEqual(["id-missing"]);
    expect(codes(story([{ ...ACTOR, id: "__implicitroot_1" }]))).toEqual(["id-reserved"]);
    expect(codes(story([{ ...ACTOR, type: "" }]))).toEqual(["type-missing"]);
    expect(codes(story([{ ...ACTOR, type: "domainStory:banana" }]))).toEqual(["type-unknown"]);
  });

  it("reports an element field of the wrong kind, at the field", () => {
    const text = story([
      { ...ACTOR, name: 5, children: ["a", 1], number: "1", multipleNumberAllowed: "yes" },
    ]);
    const problems = documentProblems(text);
    expect(problems.map((problem) => [problem.code, marked(text, problem)])).toEqual([
      ["property-unreadable", "5"],
      ["property-unreadable", '"children"'],
      ["property-unreadable", '"1"'],
      ["property-unreadable", '"yes"'],
    ]);
  });

  it("reports an activity between two shapes that has no line, and not one the import drops", () => {
    const target = { ...ACTOR, id: "shape_b", x: 200 };
    const activity = {
      id: "connection_1",
      type: "domainStory:activity",
      source: "shape_a",
      target: "shape_b",
    };
    expect(codes(story([ACTOR, target, activity]))).toEqual(["waypoints-unreadable"]);
    expect(codes(story([ACTOR, target, { ...activity, waypoints: [{ x: 0, y: 0 }] }]))).toEqual([
      "waypoints-unreadable",
    ]);
    const crooked = {
      ...activity,
      waypoints: [
        { x: 0, y: 0 },
        { x: "1", y: 1 },
      ],
    };
    expect(codes(story([ACTOR, target, crooked]))).toEqual(["waypoints-unreadable"]);
    const dangling = { ...activity, target: "shape_gone" };
    expect(codes(story([ACTOR, dangling]))).toEqual([]);
  });

  it("reports an annotation whose legacy number, its height, is no size", () => {
    const annotation = { id: "shape_n", type: "domainStory:textAnnotation", x: 0, y: 0 };
    expect(codes(story([{ ...annotation, number: 0 }]))).toEqual(["size-unreadable"]);
    expect(codes(story([{ ...annotation, number: 40 }]))).toEqual([]);
    expect(codes(story([{ ...annotation, number: 0, height: 30 }]))).toEqual([]);
  });

  it("counts positions in UTF-16 code units, as editors do", () => {
    const text = '{"🎟": }';
    const [problem] = documentProblems(text);
    expect(problem!.start).toEqual({ line: 0, character: 7 });
  });

  it("names every code <subject>-<problem> from the suite's vocabulary", () => {
    const problemsOfTheVocabulary =
      /-(unknown|unreadable|missing|not-found|duplicate|repeated|not-allowed|misplaced|ignored|unclosed|clamped|replaced|escaped|reserved|empty|outside-limits|not-whole-pixels)$/;
    for (const code of DOCUMENT_PROBLEM_CODES) {
      expect(code).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(code).toMatch(problemsOfTheVocabulary);
    }
    expect(new Set(DOCUMENT_PROBLEM_CODES).size).toBe(DOCUMENT_PROBLEM_CODES.length);
  });

  it("reports a text nested deeper than egon-core reads, deeper than a tree parser descends too", () => {
    const deep = `${"[".repeat(20_000)}${"]".repeat(20_000)}`;
    const problems = documentProblems(deep);
    expect(problems).toEqual([
      expect.objectContaining({ code: "value-nesting-outside-limits", severity: "error" }),
    ]);
    expect(problems[0]!.offset).toBe(1000);
  });

  // egon-core 0.6 refuses an object or list more than 1,000 levels deep, the document being level 1.
  it("reports a value more than 1000 levels deep, and takes one at 1000", () => {
    const listsDeep = (levels: number): unknown =>
      Array.from({ length: levels }).reduce<unknown>((value) => [value], 1);
    // The document 1, domainStory 2, businessObjects 3, the element 4, its field 5.
    const reaching = (levels: number) => story([{ ...ACTOR, extra: listsDeep(levels - 4) }]);
    expect(codes(reaching(1000))).toEqual([]);
    const text = reaching(1001);
    const [problem] = documentProblems(text);
    expect(problem).toMatchObject({ code: "value-nesting-outside-limits", severity: "error" });
    expect(marked(text, problem!)).toBe("[");
    expect(codes(text)).toEqual(["value-nesting-outside-limits"]);
  });

  it("counts a level written as JSON text from level 2, and points at that text", () => {
    const listsDeep = (levels: number): unknown =>
      Array.from({ length: levels }).reduce<unknown>((value) => [value], 1);
    // The list 2, the element 3, its field 4.
    const dst = (fieldLevels: number) =>
      JSON.stringify({ dst: JSON.stringify([{ ...ACTOR, extra: listsDeep(fieldLevels) }]) });
    expect(codes(dst(997))).toEqual([]);
    const text = dst(998);
    const [problem] = documentProblems(text);
    expect(problem).toMatchObject({ code: "value-nesting-outside-limits" });
    expect(marked(text, problem!).startsWith('"[')).toBe(true);
    expect(
      codes(
        JSON.stringify({ domain: JSON.stringify({ ...ICON_SET, x: listsDeep(999) }), dst: [] }),
      ),
    ).toEqual(["value-nesting-outside-limits"]);
  });

  it("judges the nesting of the value JSON.parse reads, where a later key wins", () => {
    const shadowed = `{"domainStory":{"businessObjects":[],"x":${"[".repeat(1100)}${"]".repeat(1100)},"x":1}}`;
    expect(codes(shadowed)).toEqual([]);
  });

  it("checks the story of a text whose shadowed value is too deep for a tree parser, on its first line", () => {
    const shadowing = (element: unknown) =>
      `{"iconSet":${JSON.stringify(ICON_SET)},\n"domainStory":{"businessObjects":[${JSON.stringify(element)}],"x":${"[".repeat(20_000)}${"]".repeat(20_000)},"x":1}}`;
    expect(codes(shadowing(ACTOR))).toEqual([]);
    const text = shadowing({ ...ACTOR, name: 5 });
    const problems = documentProblems(text);
    expect(problems).toEqual([
      expect.objectContaining({ code: "property-unreadable", severity: "error", offset: 0 }),
    ]);
    expect(marked(text, problems[0]!)).toBe(`{"iconSet":${JSON.stringify(ICON_SET)},`);
  });

  it("reports an id every JavaScript object already has", () => {
    for (const id of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      expect(codes(story([{ ...ACTOR, id }])), id).toEqual(["id-reserved"]);
    }
  });

  describe("group nesting, as egon-core's import nests groups", () => {
    const group = (id: string, parent?: string) => ({
      id,
      type: "domainStory:group",
      x: 0,
      y: 0,
      ...(parent === undefined ? {} : { parent }),
    });
    const chain = (depth: number, outermostParent?: string) =>
      Array.from({ length: depth }, (_, index) =>
        group(`g${index + 1}`, index === 0 ? outermostParent : `g${index}`),
      );

    it("takes groups 1000 deep and reports the group at 1001, at its parent", () => {
      expect(codes(story(chain(1000)))).toEqual([]);
      const text = story(chain(1001));
      const problems = documentProblems(text);
      expect(problems).toEqual([
        expect.objectContaining({ code: "group-nesting-outside-limits", severity: "error" }),
      ]);
      expect(marked(text, problems[0]!)).toBe('"g1000"');
      expect(codes(story(chain(1001).reverse()))).toEqual(["group-nesting-outside-limits"]);
      expect(codes(story(chain(1500)))).toEqual(["group-nesting-outside-limits"]);
    });

    it("keeps a group in a group whose own reference does not resolve (egon-core#395)", () => {
      expect(codes(story(chain(1000, "shape_deleted")))).toEqual([]);
      expect(codes(story(chain(1001, "shape_deleted")))).toEqual(["group-nesting-outside-limits"]);
    });

    it("puts a group whose parent names no group, or that lies on a cycle, at the root", () => {
      expect(codes(story([ACTOR, ...chain(1000, ACTOR.id)]))).toEqual([]);
      const cycle = [group("c1", "c2"), group("c2", "c1")];
      expect(codes(story([...cycle, ...chain(999, "c1")]))).toEqual([]);
      expect(codes(story([...cycle, ...chain(1000, "c1")]))).toEqual([
        "group-nesting-outside-limits",
      ]);
      expect(codes(story([group("g", "g")]))).toEqual([]);
    });

    it("reads a chain of 20000 groups without overflowing the stack", () => {
      expect(codes(story(chain(20_000)))).toEqual(["group-nesting-outside-limits"]);
    });
  });
});
