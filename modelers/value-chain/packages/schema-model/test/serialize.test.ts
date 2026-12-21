import { describe, expect, it } from "vitest";
import {
  connectionExtensions,
  COORDINATE_LIMIT,
  createEmptyDocument,
  CURRENT_SCHEMA_VERSION,
  documentExtensions,
  documentIssues,
  elementExtensions,
  loadDocument,
  MAX_NESTING_DEPTH,
  metaExtensions,
  parseDocumentJSON,
  serializeDocument,
  validateDocument,
  type ValueChainDocument,
  DOCUMENT_ISSUE_CODES,
  type DocumentIssueCode,
} from "../src/index.js";
import { valueChainNotation } from "../src/notation/index.js";

const doc: ValueChainDocument = {
  schemaVersion: 1,
  meta: { name: "Order to Cash" },
  elements: [
    {
      id: "s2",
      elementType: "step",
      name: "Operations",
      bounds: { x: 208, y: 80, width: 160, height: 60 },
    },
    {
      id: "s1",
      elementType: "step",
      name: "Inbound Logistics",
      bounds: { x: 40, y: 80, width: 160, height: 60 },
      color: "#8f4f9f",
    },
  ],
  connections: [
    {
      id: "c1",
      connectionType: "sequence",
      source: "s1",
      target: "s2",
      waypoints: [
        { x: 200, y: 110 },
        { x: 208, y: 110 },
      ],
    },
  ],
};

describe("validateDocument", () => {
  it("accepts a valid document", () => {
    expect(validateDocument(doc)).toEqual(doc);
  });

  it("rejects duplicate ids", () => {
    const broken = { ...doc, elements: [doc.elements[0]!, { ...doc.elements[1]!, id: "s2" }] };
    expect(() => validateDocument(broken)).toThrow(/Duplicate id/);
  });

  it("rejects unresolvable connection endpoints", () => {
    const broken = {
      ...doc,
      connections: [{ ...doc.connections[0]!, target: "missing" }],
    };
    expect(() => validateDocument(broken)).toThrow(/unknown element/);
  });

  it("rejects self connections", () => {
    const broken = {
      ...doc,
      connections: [{ ...doc.connections[0]!, target: "s1" }],
    };
    expect(() => validateDocument(broken)).toThrow(/itself/);
  });
});

describe("serializeDocument", () => {
  it("round-trips through JSON", () => {
    const json = serializeDocument(doc);
    const reloaded = parseDocumentJSON(json);
    expect(serializeDocument(reloaded)).toBe(json);
  });

  it("is deterministic regardless of input order", () => {
    const shuffled: ValueChainDocument = {
      ...doc,
      elements: [...doc.elements].reverse(),
    };
    expect(serializeDocument(shuffled)).toBe(serializeDocument(doc));
  });

  it("rounds coordinates to 3 decimals", () => {
    const noisy: ValueChainDocument = {
      ...doc,
      elements: [
        {
          ...doc.elements[0]!,
          bounds: { x: 1.00004, y: 2.9999999, width: 100, height: 50 },
        },
      ],
      connections: [],
    };
    const parsed = parseDocumentJSON(serializeDocument(noisy));
    expect(parsed.elements[0]!.bounds.x).toBe(1);
    expect(parsed.elements[0]!.bounds.y).toBe(3);
  });

  describe("a value a JavaScript caller puts in several places", () => {
    /** The same document with every shared object and array copied, as a parsed file holds it. */
    const unshared = (document: unknown): unknown => JSON.parse(JSON.stringify(document));

    const expectWrittenAtEachPlace = (document: Record<string, unknown>): void => {
      const text = serializeDocument(validateDocument(document));
      expect(text).toBe(serializeDocument(validateDocument(unshared(document))));
      expect(serializeDocument(parseDocumentJSON(text))).toBe(text);
    };

    it("writes an object shared by two elements at both places", () => {
      const shared = { owner: "ops" };
      const sharing = {
        ...doc,
        elements: doc.elements.map((element) => ({ ...element, "x-tag": shared })),
      };
      expectWrittenAtEachPlace(sharing);
      const written = parseDocumentJSON(serializeDocument(validateDocument(sharing)));
      expect(written.elements.map((element) => elementExtensions(element))).toEqual([
        { "x-tag": { owner: "ops" } },
        { "x-tag": { owner: "ops" } },
      ]);
    });

    it("writes an array shared by the document, its meta, an element and a connection", () => {
      const shared = ["b", { a: 1 }];
      expectWrittenAtEachPlace({
        ...doc,
        "x-tags": shared,
        meta: { ...doc.meta, "x-tags": shared },
        elements: [{ ...doc.elements[0]!, "x-tags": shared }, doc.elements[1]!],
        connections: [{ ...doc.connections[0]!, "x-tags": shared }],
      });
    });

    it("writes an object shared at different depths, and a chain that holds each level twice", () => {
      const leaf = { value: 1 };
      expectWrittenAtEachPlace({
        ...doc,
        "x-shallow": leaf,
        "x-deep": { first: [leaf, { second: [[leaf]] }], again: leaf },
      });

      let chain: unknown = { leaf };
      for (let level = 0; level < 10; level++) {
        chain = { left: chain, right: [chain] };
      }
      const text = serializeDocument(validateDocument({ ...doc, "x-chain": chain }));
      expect(text.match(/"leaf"/g)).toHaveLength(2 ** 10);
      expectWrittenAtEachPlace({ ...doc, "x-chain": chain });
    });

    const repeatLimit =
      "Cannot serialize a document whose shared objects and arrays would repeat more than 1000000 entries.";
    const numbers = (count: number): number[] => Array.from({ length: count }, (_, index) => index);

    it("refuses a chain that holds each level twice before it exhausts the memory", () => {
      let chain: unknown = { leaf: 1 };
      for (let level = 0; level < 40; level++) {
        chain = { left: chain, right: chain };
      }
      const sharing = validateDocument({ ...doc, "x-chain": chain });
      expect(() => serializeDocument(sharing)).toThrow(repeatLimit);
    });

    it("refuses a wide array at the end of such a chain before it exhausts the memory", () => {
      let chain: unknown = numbers(1_000);
      for (let level = 0; level < 14; level++) {
        chain = { left: chain, right: chain };
      }
      const sharing = validateDocument({ ...doc, "x-chain": chain });
      expect(() => serializeDocument(sharing)).toThrow(repeatLimit);
    });

    it("refuses one wide object held a thousand times before it exhausts the memory", () => {
      const wide = Object.fromEntries(numbers(2_000).map((index) => [`key-${index}`, index]));
      const sharing = validateDocument({ ...doc, "x-many": Array<unknown>(1_000).fill(wide) });
      expect(() => serializeDocument(sharing)).toThrow(repeatLimit);
    });

    it("counts the entries of a shared value at every place after its first", () => {
      const wide = numbers(1_000);
      const atTheLimit = validateDocument({ ...doc, "x-many": Array<unknown>(1_001).fill(wide) });
      expect(serializeDocument(atTheLimit)).toBe(
        serializeDocument(validateDocument(unshared(atTheLimit))),
      );

      const pastTheLimit = validateDocument({ ...doc, "x-many": Array<unknown>(1_002).fill(wide) });
      expect(() => serializeDocument(pastTheLimit)).toThrow(repeatLimit);
    });

    it("writes a document that shares nothing, even with more than a million objects", () => {
      const log = numbers(1_000_000).map((index) => ({ entry: index }));
      const text = serializeDocument(validateDocument({ ...doc, "x-log": log }));
      expect(serializeDocument(parseDocumentJSON(text))).toBe(text);
    }, 30_000);

    it("still refuses an object or an array that contains itself", () => {
      const message = "Cannot serialize a cyclic document.";
      const cyclicObject: Record<string, unknown> = { name: "loop" };
      cyclicObject["self"] = { back: [cyclicObject] };
      expect(() =>
        serializeDocument({ ...doc, "x-cycle": cyclicObject } as ValueChainDocument),
      ).toThrow(message);

      const cyclicArray: unknown[] = [];
      cyclicArray.push([cyclicArray]);
      expect(() =>
        serializeDocument({ ...doc, "x-cycle": cyclicArray } as ValueChainDocument),
      ).toThrow(message);

      const element: Record<string, unknown> = { ...doc.elements[0]! };
      element["x-owner"] = { element };
      expect(() =>
        serializeDocument({ ...doc, elements: [element] } as unknown as ValueChainDocument),
      ).toThrow(message);
    });
  });
});

describe("loadDocument", () => {
  it("rejects documents from a newer tool version", () => {
    expect(() => loadDocument({ ...doc, schemaVersion: CURRENT_SCHEMA_VERSION + 1 })).toThrow(
      /update the tool/,
    );
  });

  it("creates a valid empty document", () => {
    expect(() => validateDocument(createEmptyDocument())).not.toThrow();
  });
});

describe("org units and assignments", () => {
  const withOrgUnit: ValueChainDocument = {
    ...doc,
    elements: [
      ...doc.elements,
      {
        id: "o1",
        elementType: "orgUnit",
        name: "Entwicklung",
        bounds: { x: 100, y: 200, width: 130, height: 60 },
      },
    ],
    connections: [
      ...doc.connections,
      {
        id: "a1",
        connectionType: "assignment",
        source: "s1",
        target: "o1",
        waypoints: [
          { x: 120, y: 140 },
          { x: 160, y: 200 },
        ],
      },
    ],
  };

  it("round-trips org units and assignments", () => {
    const json = serializeDocument(withOrgUnit);
    expect(serializeDocument(parseDocumentJSON(json))).toBe(json);
  });

  it("rejects assignments between two steps", () => {
    const broken = {
      ...doc,
      connections: [{ ...withOrgUnit.connections[1]!, target: "s2" }],
    };
    expect(() => validateDocument(broken)).toThrow(/must not connect step to step/);
  });

  it("rejects sequence flows to org units", () => {
    const broken = {
      ...withOrgUnit,
      connections: [{ ...withOrgUnit.connections[1]!, connectionType: "sequence" }],
    };
    expect(() => validateDocument(broken)).toThrow(/must not connect/);
  });
});

describe("unknown keys", () => {
  const foreign = {
    ...doc,
    "x-vendor": { revision: 7, tags: ["b", "a"] },
    meta: { name: "Order to Cash", "x-owner": "team-a" },
    elements: [
      { ...doc.elements[0]!, "x-vendor": "keep-element" },
      { ...doc.elements[1]!, notes: { reviewed: true } },
    ],
    connections: [{ ...doc.connections[0]!, "x-vendor": "keep-connection" }],
  };

  it("keeps them on the document, its meta, its elements and its connections", () => {
    const json = serializeDocument(validateDocument(foreign));
    expect(json).toContain('"x-owner": "team-a"');
    expect(json).toContain('"x-vendor": "keep-element"');
    expect(json).toContain('"x-vendor": "keep-connection"');
    expect(json).toContain('"reviewed": true');
    expect(JSON.parse(json)["x-vendor"]).toEqual({ revision: 7, tags: ["b", "a"] });
    expect(serializeDocument(parseDocumentJSON(json))).toBe(json);
  });

  it("writes the values of unknown keys without rounding", () => {
    const json = serializeDocument(
      validateDocument({ ...doc, "x-scale": 1.23456789, "x-big": 1e300 }),
    );
    expect(JSON.parse(json)).toMatchObject({ "x-scale": 1.23456789, "x-big": 1e300 });
  });

  it("keeps an org unit link as an unknown key, since only steps define one", () => {
    const orgUnit = {
      id: "o1",
      elementType: "orgUnit",
      name: "Sales",
      bounds: { x: 0, y: 200, width: 130, height: 60 },
      link: "sales-detail",
    };
    const loaded = validateDocument({ ...doc, elements: [...doc.elements, orgUnit] });
    const element = loaded.elements.find((candidate) => candidate.id === "o1")!;
    expect(elementExtensions(element)).toEqual({ link: "sales-detail" });
  });

  it("separates the unknown fields of every level", () => {
    const loaded = validateDocument(foreign);
    expect(documentExtensions(loaded)).toEqual({ "x-vendor": { revision: 7, tags: ["b", "a"] } });
    expect(metaExtensions(loaded.meta)).toEqual({ "x-owner": "team-a" });
    expect(elementExtensions(loaded.elements[0]!)).toEqual({ "x-vendor": "keep-element" });
    expect(connectionExtensions(loaded.connections[0]!)).toEqual({ "x-vendor": "keep-connection" });
  });

  it("rejects unknown keys inside bounds and waypoints instead of dropping them", () => {
    const inBounds = {
      ...doc,
      elements: [{ ...doc.elements[0]!, bounds: { ...doc.elements[0]!.bounds, depth: 3 } }],
      connections: [],
    };
    expect(() => validateDocument(inBounds)).toThrow(/Unrecognized key/);
    const inPoint = {
      ...doc,
      connections: [
        {
          ...doc.connections[0]!,
          waypoints: [
            { x: 1, y: 2, z: 3 },
            { x: 4, y: 5 },
          ],
        },
      ],
    };
    expect(() => validateDocument(inPoint)).toThrow(/Unrecognized key/);
  });

  it("rejects an unknown element or connection type", () => {
    const element = { ...doc, elements: [{ ...doc.elements[0]!, elementType: "lane" }] };
    expect(() => validateDocument(element)).toThrow();
    const connection = {
      ...doc,
      connections: [{ ...doc.connections[0]!, connectionType: "flow" }],
    };
    expect(() => validateDocument(connection)).toThrow();
  });

  it("rejects a __proto__ key, which validation could not keep", () => {
    const text = serializeDocument(doc).replace(
      '"meta": {',
      '"meta": {\n    "__proto__": {"x": 1},',
    );
    expect(() => parseDocumentJSON(text)).toThrow(/__proto__/);
  });
});

describe("reserved ids and coordinate limits", () => {
  it("rejects the reserved id vc-root on an element and on a connection", () => {
    const element = { ...doc, elements: [{ ...doc.elements[0]!, id: "vc-root" }], connections: [] };
    expect(() => validateDocument(element)).toThrow(/reserved/);
    const connection = { ...doc, connections: [{ ...doc.connections[0]!, id: "vc-root" }] };
    expect(() => validateDocument(connection)).toThrow(/reserved/);
  });

  it.each(["constructor", "toString", "hasOwnProperty", "__proto__", "__implicitroot_0"])(
    "rejects the id %s, which the editor cannot hold",
    (id) => {
      const element = { ...doc, elements: [{ ...doc.elements[0]!, id }], connections: [] };
      expect(() => validateDocument(element)).toThrow(/reserved/);
      const connection = { ...doc, connections: [{ ...doc.connections[0]!, id }] };
      expect(() => validateDocument(connection)).toThrow(/reserved/);
      expect(documentIssues(element)).toEqual([
        expect.objectContaining({ path: ["elements", 0, "id"] }),
      ]);
    },
  );

  it("accepts ids that only resemble a reserved one", () => {
    const ids = ["Constructor", "vc-root-2", "implicitroot", "proto"];
    const elements = ids.map((id) => ({ ...doc.elements[0]!, id }));
    expect(() => validateDocument({ ...doc, elements, connections: [] })).not.toThrow();
  });

  it(`accepts coordinates and sizes up to ${COORDINATE_LIMIT} and rejects larger ones`, () => {
    const at = (bounds: Record<string, number>) => ({
      ...doc,
      elements: [{ ...doc.elements[0]!, bounds: { ...doc.elements[0]!.bounds, ...bounds } }],
      connections: [],
    });
    expect(() =>
      validateDocument(at({ x: -COORDINATE_LIMIT, width: COORDINATE_LIMIT })),
    ).not.toThrow();
    expect(() => validateDocument(at({ x: COORDINATE_LIMIT * 10 }))).toThrow();
    expect(() => validateDocument(at({ height: 1e308 }))).toThrow();
    const waypoint = {
      ...doc,
      connections: [
        {
          ...doc.connections[0]!,
          waypoints: [
            { x: 0, y: 0 },
            { x: 2e9, y: 0 },
          ],
        },
      ],
    };
    expect(() => validateDocument(waypoint)).toThrow();
  });
});

describe("documentIssues", () => {
  it("is empty for a valid document", () => {
    expect(documentIssues(doc)).toEqual([]);
  });

  it("locates schema findings by their path", () => {
    const broken = {
      ...doc,
      elements: [{ ...doc.elements[0]!, bounds: { ...doc.elements[0]!.bounds, width: 0 } }],
    };
    expect(documentIssues(broken)).toEqual([
      expect.objectContaining({ path: ["elements", 0, "bounds", "width"] }),
    ]);
  });

  it("locates the invariants: duplicate and reserved ids, endpoints, the relation matrix", () => {
    const issues = documentIssues({
      ...doc,
      elements: [
        ...doc.elements,
        { ...doc.elements[0]!, name: "Copy" },
        {
          id: "vc-root",
          elementType: "orgUnit",
          name: "Root",
          bounds: { x: 0, y: 0, width: 130, height: 60 },
        },
      ],
      connections: [
        { ...doc.connections[0]!, target: "missing" },
        { ...doc.connections[0]!, id: "c2", source: "s2", target: "s2" },
      ],
    });
    expect(issues.map((issue) => issue.path)).toEqual([
      ["elements", 2, "id"],
      ["elements", 3, "id"],
      ["connections", 0, "target"],
      ["connections", 1, "target"],
    ]);
    expect(issues[0]!.message).toMatch(/Duplicate id/);
    expect(issues[1]!.message).toMatch(/reserved/);
  });

  it("reports a newer schema version at schemaVersion", () => {
    expect(documentIssues({ ...doc, schemaVersion: CURRENT_SCHEMA_VERSION + 1 })).toEqual([
      {
        code: "schema-version-unknown",
        message: expect.stringMatching(/update the tool/) as unknown,
        path: ["schemaVersion"],
      },
    ]);
  });

  it("reports a value that is no document at the root", () => {
    expect(documentIssues(null)).toEqual([expect.objectContaining({ path: [] })]);
  });

  it("reports the hole of a sparse array at its index instead of throwing", () => {
    const elements: unknown[] = [];
    elements[1] = doc.elements[1];
    const sparse = { ...doc, elements, connections: [] };
    expect(documentIssues(sparse)).toEqual([
      {
        code: "field-missing",
        message: expect.stringMatching(/expected object/) as unknown,
        path: ["elements", 0],
      },
    ]);
    expect(() => validateDocument(sparse)).toThrow(/expected object/);
  });

  it("reports __proto__ keys in document order", () => {
    const text = serializeDocument(doc)
      .replace('"meta": {', '"meta": {\n    "__proto__": 1,')
      .replace('"source": "s1",', '"source": "s1",\n      "x-vendor": [{ "__proto__": {} }],');
    expect(documentIssues(JSON.parse(text)).map((issue) => issue.path)).toEqual([
      ["connections", 0, "x-vendor", 0, "__proto__"],
      ["meta", "__proto__"],
    ]);
  });
});

describe("nesting depth", () => {
  /** `doc` with an extension of `levels` objects and arrays, nested without recursion. */
  const withNesting = (levels: number): Record<string, unknown> => {
    let value: unknown = 0;
    for (let level = levels - 1; level >= 0; level--) {
      value = level % 2 ? [value] : { a: value };
    }
    return { ...doc, "x-deep": value };
  };

  it(`loads and serializes ${MAX_NESTING_DEPTH} levels`, () => {
    // The document itself is the first level.
    const deepest = withNesting(MAX_NESTING_DEPTH - 1);
    expect(documentIssues(deepest)).toEqual([]);
    const text = serializeDocument(validateDocument(deepest));
    expect(serializeDocument(parseDocumentJSON(text))).toBe(text);
  });

  it("reports the first level beyond the limit instead of overflowing the stack", () => {
    const tooDeep = withNesting(50_000);
    const keysToLimit = Array.from({ length: MAX_NESTING_DEPTH - 1 }, (_, level) =>
      level % 2 ? 0 : "a",
    );
    expect(documentIssues(tooDeep)).toEqual([
      {
        code: "nesting-outside-limits",
        message: `Objects and arrays may nest at most ${MAX_NESTING_DEPTH} levels deep.`,
        path: ["x-deep", ...keysToLimit],
      },
    ]);
    expect(() => validateDocument(tooDeep)).toThrow(/nest at most/);
  });

  const tooDeepMessage = `Objects and arrays may nest at most ${MAX_NESTING_DEPTH} levels deep.`;

  const arraysAround = (levels: number, innermost: unknown[]): unknown[] => {
    let value = innermost;
    for (let level = 0; level < levels; level++) {
      value = [value];
    }
    return value;
  };

  it("reports at most 100 containers too deep, the first ones in document order", () => {
    // The extension's value is the second level, the 98 arrays around the wide one end at the
    // 99th, so the wide array is the 100th level and each empty array in it one level too many.
    const wide = Array.from({ length: 100_000 }, (): unknown[] => []);
    const tooWide = { ...doc, "x-wide": arraysAround(98, wide) };
    expect(documentIssues(tooWide)).toEqual(
      Array.from({ length: 100 }, (_, index) => ({
        code: "nesting-outside-limits",
        message: tooDeepMessage,
        path: ["x-wide", ...Array<number>(98).fill(0), index],
      })),
    );
    expect(() => validateDocument(tooWide)).toThrow(/nest at most/);
  });

  it("reads a wide container one entry at a time instead of holding all its entries", () => {
    let entriesRead = 0;
    const wide = new Proxy(
      Array.from({ length: 100_000 }, (): unknown[] => []),
      {
        get(target, key, receiver) {
          if (typeof key === "string" && /^\d+$/.test(key)) {
            entriesRead++;
          }
          return Reflect.get(target, key, receiver) as unknown;
        },
      },
    );
    expect(documentIssues({ ...doc, "x-wide": arraysAround(98, wide) })).toHaveLength(100);
    expect(entriesRead).toBe(100);
  });

  it("counts __proto__ keys and containers too deep against the same limit", () => {
    const protos = Array.from({ length: 60 }, () => JSON.parse('{ "__proto__": 0 }') as unknown);
    const wide = Array.from({ length: 60 }, (): unknown[] => []);
    const issues = documentIssues({ ...doc, "x-protos": protos, "x-wide": arraysAround(98, wide) });
    expect(issues.map(({ path }) => path)).toEqual([
      ...Array.from({ length: 60 }, (_, index) => ["x-protos", index, "__proto__"]),
      ...Array.from({ length: 40 }, (_, index) => ["x-wide", ...Array<number>(98).fill(0), index]),
    ]);
  });

  it("loads a wide container at the last level, whose numbers and strings nest no deeper", () => {
    const wide: unknown[] = [...Array(1_000_000).keys()];
    const text = JSON.stringify({ ...doc, "x-wide": arraysAround(98, [...wide, "last"]) });
    expect(() => parseDocumentJSON(text)).not.toThrow();

    wide.push([]);
    expect(documentIssues({ ...doc, "x-wide": arraysAround(98, wide) })).toEqual([
      {
        code: "nesting-outside-limits",
        message: tooDeepMessage,
        path: ["x-wide", ...Array<number>(98).fill(0), 1_000_000],
      },
    ]);
  }, 30_000);

  it("walks a container a caller shares or nests in itself without growing exponentially", () => {
    let shared: unknown = 0;
    for (let level = 0; level < 60; level++) {
      shared = [shared, shared];
    }
    const sharing = { ...doc, "x-shared": shared };
    expect(documentIssues(sharing)).toEqual([]);
    expect(() => validateDocument(sharing)).not.toThrow();

    const cycle: Record<string, unknown> = {};
    cycle.left = cycle;
    cycle.right = cycle;
    const cyclic = { ...doc, "x-cycle": cycle };
    const keysToLimit = Array<string>(MAX_NESTING_DEPTH - 2).fill("left");
    expect(documentIssues(cyclic)).toEqual([
      {
        code: "nesting-outside-limits",
        message: tooDeepMessage,
        path: ["x-cycle", ...keysToLimit, "left"],
      },
      {
        code: "nesting-outside-limits",
        message: tooDeepMessage,
        path: ["x-cycle", ...keysToLimit, "right"],
      },
    ]);
    expect(() => validateDocument(cyclic)).toThrow(/nest at most/);
  });

  it("checks a shared container again only where it lies deeper, with the same verdict", () => {
    const proto = JSON.parse('{ "__proto__": 0 }') as unknown;
    const protoMessage = 'The key "__proto__" is not allowed.';
    const deeperFirst = { ...doc, "x-deeper": [[proto]], "x-shallower": proto };
    expect(documentIssues(deeperFirst)).toEqual([
      { code: "key-reserved", message: protoMessage, path: ["x-deeper", 0, 0, "__proto__"] },
    ]);
    expect(() => validateDocument(deeperFirst)).toThrow(protoMessage);

    const shallowerFirst = { ...doc, "x-shallower": proto, "x-deeper": [[proto]] };
    expect(documentIssues(shallowerFirst)).toEqual([
      { code: "key-reserved", message: protoMessage, path: ["x-shallower", "__proto__"] },
      { code: "key-reserved", message: protoMessage, path: ["x-deeper", 0, 0, "__proto__"] },
    ]);
    expect(() => validateDocument(shallowerFirst)).toThrow(protoMessage);
  });
});

/** The problems of the suite's finding codes (CONTRIBUTING.md#finding-codes). */
const PROBLEMS = [
  "unknown",
  "unreadable",
  "missing",
  "not-found",
  "duplicate",
  "repeated",
  "not-allowed",
  "misplaced",
  "ignored",
  "unclosed",
  "clamped",
  "replaced",
  "escaped",
  "reserved",
  "empty",
  "outside-limits",
  "not-whole-pixels",
];

const example = JSON.parse(valueChainNotation.exampleText) as {
  elements: Record<string, unknown>[];
  connections: Record<string, unknown>[];
};
const withElement = (change: Record<string, unknown>) => ({
  ...example,
  elements: [{ ...example.elements[0], ...change }, ...example.elements.slice(1)],
});
const withConnection = (change: Record<string, unknown>) => ({
  ...example,
  connections: [{ ...example.connections[0], ...change }, ...example.connections.slice(1)],
});
const nested = (depth: number): unknown => (depth === 0 ? 0 : [nested(depth - 1)]);

/** Every code with the smallest change of the example that reaches it. */
const CASES: Readonly<Record<DocumentIssueCode, unknown>> = {
  "key-reserved": JSON.parse('{ "__proto__": 1 }'),
  "nesting-outside-limits": { ...example, "x-deep": nested(120) },
  "schema-version-unknown": { ...example, schemaVersion: 99 },
  "field-missing": withElement({ name: undefined }),
  "field-unknown": withElement({ bounds: { x: 0, y: 0, width: 80, height: 40, depth: 1 } }),
  "value-empty": withElement({ id: "" }),
  "value-outside-limits": withElement({ bounds: { x: 0, y: 0, width: 0, height: 40 } }),
  "value-unknown": withElement({ elementType: "lane" }),
  "value-unreadable": withElement({ name: 7 }),
  "id-reserved": withElement({ id: "vc-root" }),
  "id-duplicate": withElement({ id: example.elements[1]!["id"] }),
  "connection-end-not-found": withConnection({ target: "nowhere" }),
  "connection-loop-not-allowed": withConnection({
    target: (example.connections[0] as { source: string }).source,
  }),
  "connection-type-not-allowed": withConnection({ connectionType: "sequence" }),
};

describe("the finding codes of a value chain document", () => {
  it.each(DOCUMENT_ISSUE_CODES)("%s is <subject>-<problem> in the suite's vocabulary", (code) => {
    expect(PROBLEMS.some((problem) => code.endsWith(`-${problem}`))).toBe(true);
    expect(code).toMatch(/^[a-z0-9]+(-[a-z0-9]+)+$/);
  });

  it.each(DOCUMENT_ISSUE_CODES)("%s is what documentIssues reports for it", (code) => {
    expect(documentIssues(CASES[code]).map((issue) => issue.code)).toContain(code);
  });
});
