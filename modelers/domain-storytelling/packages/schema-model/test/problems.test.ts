import { readFileSync } from "node:fs";
import { checkStoryDocumentText } from "egon-core/document";
import { describe, expect, it } from "vitest";
import {
  DOCUMENT_PROBLEM_CODES,
  EMPTY_DOCUMENT,
  EXAMPLE_DOCUMENT,
  documentProblems,
  type DocumentProblem,
} from "../src/index.js";

const ICON_SET = { name: "", actors: {}, workObjects: {} };

const ACTOR = { id: "shape_a", type: "domainStory:actorPerson", name: "A", x: 0, y: 0 };
const OTHER_ACTOR = { ...ACTOR, id: "shape_b", x: 200 };
const ACTIVITY = {
  id: "connection_a_b",
  type: "domainStory:activity",
  source: "shape_a",
  target: "shape_b",
  waypoints: [
    { x: 38, y: 38 },
    { x: 238, y: 38 },
  ],
};

function story(businessObjects: unknown[], extra: Record<string, unknown> = {}): string {
  return JSON.stringify(
    {
      iconSet: ICON_SET,
      domainStory: { businessObjects, title: "", description: "", version: "4.0.0", ...extra },
    },
    null,
    2,
  );
}

/** A list `levels` deep around a number. */
function listsDeep(levels: number): unknown {
  let value: unknown = 1;
  for (let level = 0; level < levels; level += 1) value = [value];
  return value;
}

function codes(text: string): string[] {
  return documentProblems(text).map((problem) => problem.code);
}

/** The text a finding marks. */
function marked(text: string, problem: DocumentProblem): string {
  return text.slice(problem.offset, problem.offset + problem.length);
}

/** The one finding of a text, its code and the text it marks. */
function only(text: string): [string, string] {
  const problems = documentProblems(text);
  expect(problems).toHaveLength(1);
  return [problems[0]!.code, marked(text, problems[0]!)];
}

describe("documentProblems", () => {
  it("finds nothing in a blank text, which opens as the empty story", () => {
    expect(documentProblems("")).toEqual([]);
    expect(documentProblems(" \r\n\t")).toEqual([]);
  });

  it("finds nothing in the empty story, the example or the formats egon.io wrote", () => {
    expect(documentProblems(EMPTY_DOCUMENT)).toEqual([]);
    expect(documentProblems(EXAMPLE_DOCUMENT)).toEqual([]);
    expect(documentProblems(JSON.stringify([ACTOR, { version: "1.5.0" }]))).toEqual([]);
    expect(
      documentProblems(JSON.stringify({ domain: JSON.stringify(ICON_SET), dst: "[]" })),
    ).toEqual([]);
  });

  it("reports the one reason egon-core's import refuses a text, with its message", () => {
    const text = story([{ ...ACTOR, name: 5, x: "100" }]);
    const problems = documentProblems(text);
    expect(problems).toEqual([
      expect.objectContaining({
        code: "property-unreadable",
        severity: "error",
        message: checkStoryDocumentText(text)!.message,
      }),
    ]);
    expect(problems[0]!.message).toContain("name");
  });

  describe("invalid-json", () => {
    it("reports a JSON syntax error at the spot a reader stops", () => {
      const text = '{\n  "domainStory": {\n    "title": "x",,\n  }\n}';
      const [first] = documentProblems(text);
      expect(first).toMatchObject({
        code: "json-unreadable",
        severity: "error",
        start: { line: 2, character: 17 },
      });
      expect(first!.message).toBe(checkStoryDocumentText(text)!.message);
    });

    it("reports comments and trailing commas, which egon-core's JSON.parse rejects", () => {
      expect(codes('// a note\n{"domainStory": {"businessObjects": []}}')).toEqual([
        "json-unreadable",
      ]);
      expect(codes('{"domainStory": {"businessObjects": [],}}')).toEqual(["json-unreadable"]);
    });

    it("reports a cut-off text once, at its end", () => {
      const text = EXAMPLE_DOCUMENT.slice(0, 200);
      const [problem] = documentProblems(text);
      expect(documentProblems(text)).toHaveLength(1);
      expect(problem).toMatchObject({
        code: "json-unreadable",
        start: { line: text.split("\n").length - 1 },
      });
    });

    it("reports a text of markup at its start", () => {
      expect(documentProblems('<?xml version="1.0"?><definitions/>')).toEqual([
        expect.objectContaining({ code: "json-unreadable", offset: 0 }),
      ]);
    });

    it("reports a JSON text that holds no JSON, on its first line", () => {
      const text = '"a domain story"';
      expect(documentProblems(text)).toEqual([
        expect.objectContaining({ code: "json-unreadable", offset: 0, length: text.length }),
      ]);
    });

    it("reports a level written as JSON text that is no JSON, at that text", () => {
      expect(only(JSON.stringify({ domainStory: "garbage" }))).toEqual([
        "story-unreadable",
        '"garbage"',
      ]);
      expect(only(JSON.stringify({ dst: "garbage" }))).toEqual(["story-unreadable", '"garbage"']);
      expect(only(JSON.stringify({ domain: "{", dst: [] }))).toEqual([
        "icon-set-unreadable",
        '"{"',
      ]);
    });
  });

  describe("unrecognized-format", () => {
    it.each([["null"], ["42"], ["true"]])("reports %s as no domain story", (text) => {
      expect(documentProblems(text)).toEqual([
        expect.objectContaining({
          code: "document-unreadable",
          severity: "error",
          offset: 0,
          start: { line: 0, character: 0 },
        }),
      ]);
    });

    it("reports a JSON object without a story, on its first line", () => {
      expect(codes('{"iconSet": {"name": "", "actors": {}, "workObjects": {}}}')).toEqual([
        "story-missing",
      ]);
      expect(only("{}\n")).toEqual(["story-missing", "{}"]);
    });

    it("reports a story without its element list, at its key", () => {
      const text = '{\n  "domainStory": {\n    "title": "x"\n  }\n}';
      const [problem] = documentProblems(text);
      expect(problem).toMatchObject({
        code: "elements-missing",
        start: { line: 1, character: 2 },
      });
      expect(marked(text, problem!)).toBe('"domainStory"');
      expect(codes(JSON.stringify({ dst: {} }))).toEqual(["elements-missing"]);
    });

    it("reports a story that is no list of elements, or JSON text of none", () => {
      expect(only(JSON.stringify({ dst: 5 }))).toEqual(["story-unreadable", "5"]);
      const text = JSON.stringify({ dst: JSON.stringify({ businessObjects: [] }) });
      expect(only(text)).toEqual(["story-unreadable", JSON.stringify(JSON.parse(text).dst)]);
    });

    // A story written as JSON text must hold a list: adding businessObjects would not open it.
    it("reports JSON text of a story object as no story, not as one without its elements", () => {
      const text = JSON.stringify({ dst: JSON.stringify({ title: "x" }) });
      expect(only(text)).toEqual(["story-unreadable", JSON.stringify(JSON.parse(text).dst)]);
      expect(codes(JSON.stringify({ domainStory: JSON.stringify({}) }))).toEqual([
        "story-unreadable",
      ]);
    });
  });

  describe("a document written as JSON text, which the import opens", () => {
    it("judges the JSON in the text as the document itself, on its first line", () => {
      expect(only(JSON.stringify("{}"))).toEqual(["story-missing", '"{}"']);
      expect(only(JSON.stringify("42"))).toEqual(["document-unreadable", '"42"']);
      expect(only(JSON.stringify(JSON.stringify("{}")))).toEqual([
        "document-unreadable",
        JSON.stringify(JSON.stringify("{}")),
      ]);
      expect(codes(JSON.stringify(JSON.stringify({ domainStory: { title: "x" } })))).toEqual([
        "elements-missing",
      ]);
      expect(
        codes(JSON.stringify(JSON.stringify({ dst: JSON.stringify({ title: "x" }) }))),
      ).toEqual(["story-unreadable"]);
    });

    it("finds nothing in a story it opens, and reads the fields inside it", () => {
      expect(documentProblems(JSON.stringify(EXAMPLE_DOCUMENT))).toEqual([]);
      expect(documentProblems(JSON.stringify(JSON.stringify([ACTOR])))).toEqual([]);
      expect(codes(JSON.stringify(story([{ ...ACTOR, id: 42 }])))).toEqual(["id-unreadable"]);
      expect(codes(JSON.stringify(JSON.stringify([ACTOR, ACTOR])))).toEqual(["id-duplicate"]);
      expect(codes(JSON.stringify(JSON.stringify({ domain: "{", dst: [] })))).toEqual([
        "icon-set-unreadable",
      ]);
    });

    it("warns of a version it does not know, at the text", () => {
      const text = JSON.stringify(story([], { version: "5.0.0" }));
      expect(documentProblems(text)).toEqual([
        expect.objectContaining({ code: "version-unknown", severity: "warning", offset: 0 }),
      ]);
      expect(codes(JSON.stringify(JSON.stringify([ACTOR, { version: "9.0.0" }])))).toEqual([
        "version-unknown",
      ]);
    });
  });

  describe("nested-too-deep", () => {
    // egon-core refuses an object or list more than 1,000 levels deep, the document being level 1.
    it("reports a value more than 1000 levels deep at its bracket, and takes one at 1000", () => {
      // The document 1, domainStory 2, businessObjects 3, the element 4, its field 5.
      const reaching = (levels: number) => story([{ ...ACTOR, extra: listsDeep(levels - 4) }]);
      expect(codes(reaching(1000))).toEqual([]);
      expect(only(reaching(1001))).toEqual(["value-nesting-outside-limits", "["]);
    });

    it("reports a text nested deeper than a tree parser descends, at its first bracket past 1000 levels", () => {
      const deep = `${"[".repeat(20_000)}${"]".repeat(20_000)}`;
      const problems = documentProblems(deep);
      expect(problems).toEqual([
        expect.objectContaining({ code: "value-nesting-outside-limits", severity: "error" }),
      ]);
      expect(problems[0]!.offset).toBe(1000);
    });

    // egon-core#457, fixed in 0.7.0 (#475): a legacy story counts as deep as its EGN 4.0.0 export
    // puts it, which the next import must take, so a legacy text at the old bound is refused.
    it("counts a legacy story as deep as its EGN 4.0.0 export, and points at a JSON text", () => {
      const legacy = (fieldLevels: number) =>
        JSON.stringify({ dst: [{ ...ACTOR, extra: listsDeep(fieldLevels) }] });
      expect(codes(legacy(996))).toEqual([]);
      expect(only(legacy(997))).toEqual(["value-nesting-outside-limits", "["]);
      const text = JSON.stringify({
        dst: JSON.stringify([{ ...ACTOR, extra: listsDeep(997) }]),
      });
      const [code, spot] = only(text);
      expect(code).toBe("value-nesting-outside-limits");
      expect(spot.startsWith('"[')).toBe(true);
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

    it("checks a text whose shadowed value is too deep for a tree parser, on its first line", () => {
      const shadowing = (element: unknown) =>
        `{"iconSet":${JSON.stringify(ICON_SET)},\n"domainStory":{"businessObjects":[${JSON.stringify(element)}],"x":${"[".repeat(20_000)}${"]".repeat(20_000)},"x":1}}`;
      expect(codes(shadowing(ACTOR))).toEqual([]);
      const text = shadowing({ ...ACTOR, name: 5 });
      expect(only(text)).toEqual([
        "property-unreadable",
        `{"iconSet":${JSON.stringify(ICON_SET)},`,
      ]);
    });
  });

  describe("groups-nested-too-deep, as egon-core's import nests groups", () => {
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
      expect(only(story(chain(1001)))).toEqual(["group-nesting-outside-limits", '"g1000"']);
      expect(codes(story(chain(1001).reverse()))).toEqual(["group-nesting-outside-limits"]);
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
    });

    it("reads a chain of 20000 groups without overflowing the stack", () => {
      expect(codes(story(chain(20_000)))).toEqual(["group-nesting-outside-limits"]);
    });
  });

  describe("not-an-object", () => {
    it("reports an element that is no object, at the element", () => {
      expect(only(story([42]))).toEqual(["element-unreadable", "42"]);
    });

    it("reports an icon set or a scope that is no object", () => {
      expect(only(JSON.stringify({ iconSet: 5, domainStory: { businessObjects: [] } }))).toEqual([
        "icon-set-unreadable",
        "5",
      ]);
      expect(only(JSON.stringify({ domain: "{}", dst: "[]" }))).toEqual([
        "icon-set-unreadable",
        '"{}"',
      ]);
      expect(only(story([], { scope: [] }))).toEqual(["scope-unreadable", '"scope"']);
      expect(only(story([], { scope: "sea-level" }))).toEqual(["scope-unreadable", '"sea-level"']);
    });
  });

  describe("not-a-string", () => {
    it("reports a story field that is no text, at its value", () => {
      expect(only(story([], { title: 5 }))).toEqual(["title-unreadable", "5"]);
      expect(only(story([], { description: {} }))).toEqual([
        "description-unreadable",
        '"description"',
      ]);
      expect(only(story([], { version: 4 }))).toEqual(["version-unreadable", "4"]);
      expect(only(story([], { scope: { granularity: 5 } }))).toEqual(["scope-unreadable", "5"]);
    });

    it("reports an icon set's name or artwork that is no text", () => {
      const text = story([]);
      expect(only(text.replace('"actors": {}', '"actors": { "Person": 5 }'))).toEqual([
        "icon-set-unreadable",
        "5",
      ]);
      expect(only(text.replace('"name": ""', '"name": 7'))).toEqual(["icon-set-unreadable", "7"]);
    });

    it("reports an element without an id or a type at the element, and a field at its value", () => {
      const [code, spot] = only(story([{ type: "domainStory:actorPerson", x: 0, y: 0 }]));
      expect(code).toBe("id-missing");
      expect(spot.startsWith("{")).toBe(true);
      expect(codes(story([{ ...ACTOR, id: null }]))).toEqual(["id-missing"]);
      expect(codes(story([{ id: "shape_1" }]))).toEqual(["type-missing"]);
      expect(codes(story([{ ...ACTOR, type: null }]))).toEqual(["type-missing"]);
      expect(only(story([{ ...ACTOR, name: 5 }]))).toEqual(["property-unreadable", "5"]);
      expect(only(story([{ ...ACTOR, pickedColor: null }]))).toEqual([
        "property-unreadable",
        "null",
      ]);
    });

    it("reports an activity or a connection without one of its ends", () => {
      const activity = { ...ACTIVITY, target: undefined };
      expect(codes(story([ACTOR, activity]))).toEqual(["target-missing"]);
      expect(codes(story([ACTOR, OTHER_ACTOR, { ...ACTIVITY, source: null }]))).toEqual([
        "source-missing",
      ]);
    });

    it("tells an id, type, source or target of the wrong kind from an absent one, at its value", () => {
      expect(only(story([{ ...ACTOR, id: 42 }]))).toEqual(["id-unreadable", "42"]);
      expect(only(story([{ ...ACTOR, type: 7 }]))).toEqual(["type-unknown", "7"]);
      expect(only(story([ACTOR, OTHER_ACTOR, { ...ACTIVITY, source: 7 }]))).toEqual([
        "source-unreadable",
        "7",
      ]);
      expect(only(story([ACTOR, OTHER_ACTOR, { ...ACTIVITY, target: ["shape_b"] }]))).toEqual([
        "target-unreadable",
        '"target"',
      ]);
      expect(codes(JSON.stringify({ dst: JSON.stringify([{ ...ACTOR, id: false }]) }))).toEqual([
        "id-unreadable",
      ]);
    });

    it("reports a legacy version or info that is no text, at its value", () => {
      expect(only(JSON.stringify([ACTOR, { version: 5 }]))).toEqual(["version-unreadable", "5"]);
      expect(only(JSON.stringify({ dst: [ACTOR, { info: 5 }] }))).toEqual([
        "description-unreadable",
        "5",
      ]);
      expect(codes(JSON.stringify({ dst: [{ info: 5 }, { info: "later" }] }))).toEqual([]);
    });
  });

  describe("empty-string", () => {
    it("reports an empty id, type, source or target", () => {
      expect(only(story([{ ...ACTOR, id: "" }]))).toEqual(["id-empty", '""']);
      expect(only(story([{ ...ACTOR, type: "" }]))).toEqual(["type-empty", '""']);
      const connection = { ...ACTIVITY, type: "domainStory:connection", source: "" };
      expect(only(story([ACTOR, OTHER_ACTOR, connection]))).toEqual(["source-empty", '""']);
      expect(codes(story([ACTOR, OTHER_ACTOR, { ...ACTIVITY, target: "" }]))).toEqual([
        "target-empty",
      ]);
    });
  });

  describe("not-a-boolean and not-an-array-of-strings", () => {
    it("reports an element field of the wrong kind, at the field", () => {
      expect(only(story([{ ...ACTOR, multipleNumberAllowed: "yes" }]))).toEqual([
        "property-unreadable",
        '"yes"',
      ]);
      expect(only(story([{ ...ACTOR, children: ["a", 1] }]))).toEqual([
        "property-unreadable",
        '"children"',
      ]);
    });
  });

  describe("not-a-finite-number", () => {
    it("reports a shape without a place at the shape, and a place that is no number at it", () => {
      const [code, spot] = only(story([{ id: "shape_1", type: "domainStory:actorPerson" }]));
      expect(code).toBe("position-unreadable");
      expect(spot.startsWith("{")).toBe(true);
      expect(only(story([{ ...ACTOR, x: "100" }]))).toEqual(["position-unreadable", '"100"']);
    });

    it("reports a size, a sequence number and a waypoint that are no number", () => {
      expect(only(story([{ ...ACTOR, width: null }]))).toEqual(["size-unreadable", "null"]);
      expect(only(story([{ ...ACTOR, number: "1" }]))).toEqual(["property-unreadable", '"1"']);
      const crooked = {
        ...ACTIVITY,
        waypoints: [
          { x: 0, y: 0 },
          { x: "1", y: 1 },
        ],
      };
      expect(only(story([ACTOR, OTHER_ACTOR, crooked]))).toEqual(["waypoints-unreadable", '"1"']);
      const original = {
        ...ACTIVITY,
        waypoints: [
          { x: 0, y: 0, original: { x: 0 } },
          { x: 1, y: 0 },
        ],
      };
      expect(only(story([ACTOR, OTHER_ACTOR, original]))).toEqual([
        "waypoints-unreadable",
        '"original"',
      ]);
    });
  });

  describe("not-positive", () => {
    it("reports a size of nothing, an annotation's legacy height included", () => {
      expect(only(story([{ ...ACTOR, width: 0 }]))).toEqual(["size-unreadable", "0"]);
      const annotation = { id: "shape_n", type: "domainStory:textAnnotation", x: 0, y: 0 };
      expect(only(story([{ ...annotation, number: 0 }]))).toEqual(["size-unreadable", "0"]);
      expect(codes(story([{ ...annotation, number: 40 }]))).toEqual([]);
      expect(codes(story([{ ...annotation, number: 0, height: 30 }]))).toEqual([]);
    });
  });

  describe("position-out-of-range", () => {
    // egon-core#459, fixed in 0.7.0 (#476): the import took a place past a 32-bit float, and
    // drawing it threw in SVG's setTranslate; now its own check refuses it.
    it("reports a shape placed further out than a 32-bit float, at the value", () => {
      const largest = 3.4028234663852886e38;
      expect(codes(story([{ ...ACTOR, x: largest, y: -largest }]))).toEqual([]);
      expect(only(story([{ ...ACTOR, x: 3.5e38 }]))).toEqual([
        "position-outside-limits",
        "3.5e+38",
      ]);
      expect(only(story([{ ...ACTOR, y: -1e39 }]))).toEqual(["position-outside-limits", "-1e+39"]);
      expect(codes(story([{ id: "shape_g", type: "domainStory:group", x: 1e308, y: 0 }]))).toEqual([
        "position-outside-limits",
      ]);
    });
  });

  describe("duplicate-element-id", () => {
    it("reports the second element with an id, at its id", () => {
      const text = story([ACTOR, { ...ACTOR, x: 90 }]);
      const [problem] = documentProblems(text);
      expect(problem!.code).toBe("id-duplicate");
      expect(marked(text, problem!)).toBe('"shape_a"');
      expect(problem!.offset).toBeGreaterThan(text.indexOf('"shape_a"'));
    });

    it("checks the elements of a legacy list as those of a story", () => {
      expect(codes(JSON.stringify({ dst: [ACTOR, { ...ACTOR, x: 9 }] }))).toEqual(["id-duplicate"]);
      expect(codes(JSON.stringify([ACTOR, { ...ACTOR, x: 9 }]))).toEqual(["id-duplicate"]);
    });

    it("points a finding in a level written as JSON text at that text", () => {
      const text = JSON.stringify({ dst: JSON.stringify([ACTOR, { ...ACTOR, x: 9 }]) });
      const [code, spot] = only(text);
      expect(code).toBe("id-duplicate");
      expect(spot.startsWith('"[')).toBe(true);
    });
  });

  describe("reserved-element-id", () => {
    it("reports an id the canvas keeps, or one every JavaScript object already has", () => {
      for (const id of ["__implicitroot_1", "constructor", "toString", "__proto__"]) {
        expect(only(story([{ ...ACTOR, id }])), id).toEqual(["id-reserved", JSON.stringify(id)]);
      }
    });
  });

  describe("unsupported-element-type", () => {
    it("reports a type of no element family, at the type", () => {
      expect(only(story([{ ...ACTOR, type: "bpmn:Task" }]))).toEqual([
        "type-unknown",
        '"bpmn:Task"',
      ]);
      expect(codes(story([{ ...ACTOR, type: "domainStory:banana" }]))).toEqual(["type-unknown"]);
    });
  });

  describe("too-few-waypoints", () => {
    it("reports an activity between two shapes without its line", () => {
      const [code, spot] = only(story([ACTOR, OTHER_ACTOR, { ...ACTIVITY, waypoints: undefined }]));
      expect(code).toBe("waypoints-unreadable");
      expect(spot.startsWith("{")).toBe(true);
      expect(
        only(story([ACTOR, OTHER_ACTOR, { ...ACTIVITY, waypoints: [{ x: 0, y: 0 }] }])),
      ).toEqual(["waypoints-unreadable", '"waypoints"']);
    });

    it("takes an activity the import drops, whose end is gone", () => {
      const dangling = { ...ACTIVITY, target: "shape_gone", waypoints: undefined };
      expect(codes(story([ACTOR, dangling]))).toEqual([]);
    });
  });

  describe("version-unknown", () => {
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

    it("warns of a legacy version, wherever the file states it", () => {
      expect(only(JSON.stringify([ACTOR, { version: "9.0.0" }]))).toEqual([
        "version-unknown",
        '"9.0.0"',
      ]);
      expect(only(JSON.stringify({ dst: [ACTOR, { version: "9.0.0" }] }))).toEqual([
        "version-unknown",
        '"9.0.0"',
      ]);
      const text = JSON.stringify({ dst: JSON.stringify([ACTOR, { version: "9.0.0" }]) });
      const [code, spot] = only(text);
      expect(code).toBe("version-unknown");
      expect(spot.startsWith('"[')).toBe(true);
    });

    it("warns of nothing in a text the import refuses, which has its error alone", () => {
      expect(codes(story([42], { version: "9.0.0" }))).toEqual(["element-unreadable"]);
    });
  });

  // egon-core reads a null title or description as none, and keeps a scope it does not know.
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

  it("counts positions in UTF-16 code units, as editors do", () => {
    const text = '{"🎟": }';
    const [problem] = documentProblems(text);
    expect(problem!.start).toEqual({ line: 0, character: 7 });
  });

  it("documents every code in the README's table, in the order of the list", () => {
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    const table = readme.slice(readme.indexOf("## Finding codes"));
    const documented = [...table.matchAll(/^\| `([a-z0-9-]+)` +\|/gm)].map((match) => match[1]);
    expect(documented).toEqual([...DOCUMENT_PROBLEM_CODES]);
  });

  it("reaches every listed code, one text each", () => {
    const element = (fields: Record<string, unknown>) => story([{ ...ACTOR, ...fields }]);
    const edge = (fields: Record<string, unknown>) =>
      story([ACTOR, OTHER_ACTOR, { ...ACTIVITY, ...fields }]);
    const texts = [
      "{",
      "42",
      story([{ ...ACTOR, extra: listsDeep(1000) }]),
      "{}",
      JSON.stringify({ dst: 5 }),
      JSON.stringify({ dst: {} }),
      story([], { version: 4 }),
      story([], { version: "9.0.0" }),
      story([], { title: 5 }),
      story([], { description: 5 }),
      story([], { scope: 5 }),
      JSON.stringify({ iconSet: 5, domainStory: { businessObjects: [] } }),
      story([42]),
      element({ id: undefined }),
      element({ id: "" }),
      element({ id: 42 }),
      story([ACTOR, ACTOR]),
      element({ id: "constructor" }),
      element({ type: undefined }),
      element({ type: "" }),
      element({ type: "bpmn:Task" }),
      element({ name: 5 }),
      element({ x: "0" }),
      element({ x: 1e39 }),
      element({ width: 0 }),
      edge({ source: undefined }),
      edge({ source: "" }),
      edge({ source: 7 }),
      edge({ target: undefined }),
      edge({ target: "" }),
      edge({ target: 7 }),
      edge({ waypoints: [] }),
      story(
        Array.from({ length: 1001 }, (_, index) => ({
          id: `g${index}`,
          type: "domainStory:group",
          x: 0,
          y: 0,
          ...(index === 0 ? {} : { parent: `g${index - 1}` }),
        })),
      ),
    ];
    expect(texts.map((text) => codes(text))).toEqual(DOCUMENT_PROBLEM_CODES.map((code) => [code]));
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
});
