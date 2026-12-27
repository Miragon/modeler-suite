import { describe, expect, it } from "vitest";
import type { Box, ElementId } from "@miragon/c4-schema-model";
import { layoutView, placeUnplaced, type LayoutInput, type ViewGeometry } from "../src/index.js";
import { DagreLayout } from "../src/autoLayout.js";
import { Clusters } from "../src/clusters.js";
import { HORIZONTAL_GAP, LABEL_MARGIN, VERTICAL_GAP } from "../src/slots.js";
import {
  BOX,
  PERSON,
  autoLayout,
  contains,
  layoutInput,
  overlap,
  plain,
  seededRandom,
  type ViewSpec,
} from "./support/views.js";

const LABEL = { width: 160, height: 48 };

const BOOKSHOP: ViewSpec = {
  elements: ["customer", "bookshop", "payments", "mail"],
  relationships: [
    ["customer", "bookshop"],
    ["bookshop", "payments"],
    ["bookshop", "mail"],
  ],
  sizes: { customer: PERSON },
};

function box(geometry: ViewGeometry, id: ElementId): Box {
  const found = geometry.boxes.get(id);
  if (!found) throw new Error(`no box for ${id}`);
  return found;
}

function pinned(geometry: ViewGeometry): Record<string, { x: number; y: number }> {
  return Object.fromEntries([...geometry.boxes].map(([id, { x, y }]) => [id, { x, y }]));
}

describe("layoutView without stored boxes", () => {
  it("lays out nothing for an empty view and anchors the title at the origin", () => {
    const geometry = layoutView(layoutInput({ elements: [] }));
    expect(geometry.mode).toBe("auto");
    expect(geometry.boxes.size).toBe(0);
    expect(geometry.placed.size).toBe(0);
    expect(geometry.title).toEqual({ x: 0, y: 0 });
  });

  it("puts a single element at the origin in its size", () => {
    const geometry = layoutView(layoutInput({ elements: ["user"], sizes: { user: PERSON } }));
    expect(box(geometry, "user")).toEqual({ x: 0, y: 0, ...PERSON });
  });

  it("ranks top to bottom by default with 300 px between ranks, plus the label box", () => {
    const geometry = layoutView(layoutInput({ elements: ["a", "b"], relationships: [["a", "b"]] }));
    expect(box(geometry, "a")).toEqual({ x: 0, y: 0, ...BOX });
    expect(box(geometry, "b")).toEqual({ x: 0, y: 160 + 160 + LABEL.height, ...BOX });
    expect(geometry.mode).toBe("auto");
  });

  it("draws a written view without autoLayout like a draft: tb 300 160 50", () => {
    const written = layoutView(layoutInput(BOOKSHOP));
    const draft = layoutView(
      layoutInput({ ...BOOKSHOP, autoLayout: autoLayout("tb", 300, 160, 50) }),
    );
    expect(plain(written)).toEqual(plain(draft));
  });

  it("follows the rank direction of the autoLayout statement", () => {
    const spec: ViewSpec = { elements: ["a", "b"], relationships: [["a", "b"]] };
    const of = (direction: "tb" | "bt" | "lr" | "rl") =>
      layoutView(layoutInput({ ...spec, autoLayout: autoLayout(direction) }));
    expect(box(of("tb"), "b").y).toBeGreaterThan(box(of("tb"), "a").y);
    expect(box(of("bt"), "b").y).toBeLessThan(box(of("bt"), "a").y);
    expect(box(of("lr"), "b").x).toBeGreaterThan(box(of("lr"), "a").x);
    expect(box(of("rl"), "b").x).toBeLessThan(box(of("rl"), "a").x);
  });

  it("converts the separations to modeler units and clamps them to 80 between ranks and 60 between nodes", () => {
    const spec: ViewSpec = {
      elements: ["a", "b", "c"],
      relationships: [
        ["a", "b"],
        ["a", "c"],
      ],
    };
    const bare = layoutView(layoutInput({ ...spec, autoLayout: autoLayout("lr", 100, 50, 50) }));
    const atTheFloor = layoutView(
      layoutInput({ ...spec, autoLayout: autoLayout("lr", 150, 112, 50) }),
    );
    expect(plain(bare)).toEqual(plain(atTheFloor));
    const a = box(bare, "a");
    const [upper, lower] = [box(bare, "b"), box(bare, "c")].sort(
      (first, second) => first.y - second.y,
    );
    expect(upper && upper.x - (a.x + a.width)).toBe(80 + LABEL.width);
    expect(upper && lower && lower.y - (upper.y + upper.height)).toBe(60);
  });

  it("never overlaps two elements", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const geometry = layoutView(layoutInput(randomView(seed)));
      const boxes = [...geometry.boxes.values()];
      boxes.forEach((first, index) => {
        for (const second of boxes.slice(index + 1)) {
          expect(overlap(first, second), `seed ${seed}`).toBe(false);
        }
      });
    }
  });

  it("ranks a two-way pair with a second line one way instead of falling back to a row", () => {
    const geometry = layoutView(
      layoutInput({
        elements: ["web", "api", "worker", "db"],
        relationships: [
          { key: "api->web", sourceId: "api", destinationId: "web" },
          { key: "calls", sourceId: "web", destinationId: "api" },
          { key: "worker->db", sourceId: "worker", destinationId: "db" },
          { key: "worker->api", sourceId: "worker", destinationId: "api" },
          { key: "polls", sourceId: "web", destinationId: "api" },
          { key: "web->worker", sourceId: "web", destinationId: "worker" },
        ],
      }),
    );
    expect(box(geometry, "worker").y).toBeGreaterThan(box(geometry, "web").y);
    expect(box(geometry, "db").y).toBeGreaterThan(box(geometry, "worker").y);
    expect([...geometry.labelBoxes.keys()]).toHaveLength(6);
  });

  it("drops dagre's bend points, so every line is straight between its docked ends", () => {
    const spec: ViewSpec = {
      elements: ["a", "b", "c", "d"],
      relationships: [
        ["a", "b"],
        ["b", "c"],
        ["a", "c"],
        ["c", "d"],
        ["a", "d"],
      ],
    };
    for (const vertices of [true, false]) {
      const geometry = layoutView(
        layoutInput({ ...spec, autoLayout: autoLayout("tb", 300, 160, 50, vertices) }),
      );
      expect([...geometry.vertices.values()]).toEqual([[], [], [], [], []]);
    }
  });
});

describe("the automatic layout of graphs with parallel and two-way relationships", () => {
  it("never needs the placement fallback", { timeout: 60_000 }, () => {
    for (let seed = 1; seed <= 300; seed++) {
      const spec = randomMultigraph(seed);
      const input = layoutInput(spec);
      for (const setting of [undefined, autoLayout("lr", 100, 50, 50)]) {
        expect(
          () =>
            new DagreLayout({
              tree: new Clusters(input.members).tree(),
              elements: spec.elements,
              sizeOf: (id) => input.sizes.get(id) ?? BOX,
              edges: [...input.relationshipEnds].map(([key, ends]) => ({ key, ...ends })),
              autoLayout: setting,
            }).boxes(),
          `seed ${seed}`,
        ).not.toThrow();
      }
    }
  });
});

describe("layoutView determinism and text independence", () => {
  it("returns the same geometry for the same input twice", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const spec = randomView(seed);
      expect(plain(layoutView(layoutInput(spec)))).toEqual(plain(layoutView(layoutInput(spec))));
    }
  });

  it("does not depend on the order of the lookup maps, only on document and relationship order", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = layoutInput(randomView(seed));
      const reversed: LayoutInput = {
        ...input,
        sizes: new Map([...input.sizes].reverse()),
        relationshipEnds: new Map([...input.relationshipEnds].reverse()),
        stored: { ...input.stored, elements: new Map([...input.stored.elements].reverse()) },
      };
      expect(plain(layoutView(reversed))).toEqual(plain(layoutView(input)));
    }
  });

  it("leaves every box where it was after a rename or a new description: neither reaches the input", () => {
    const before = layoutInput(BOOKSHOP);
    const after: LayoutInput = {
      ...before,
      members: {
        ...before.members,
        diagnostics: [
          {
            severity: "info",
            code: "relationship-ambiguous",
            message: "A description changed.",
            range: { start: 0, end: 1 },
            line: 1,
            column: 1,
            endLine: 1,
            endColumn: 2,
            rejects: false,
            anchor: "bookshop",
          },
        ],
      },
      stored: { ...before.stored, unmatched: ["c4modeler.element.gone"], malformed: ["x"] },
      relationshipEnds: new Map([
        ...before.relationshipEnds,
        ["elsewhere->bookshop", { sourceId: "elsewhere", destinationId: "bookshop" }],
      ]),
    };
    expect(plain(layoutView(after))).toEqual(plain(layoutView(before)));
  });

  it("leaves every box where it was after an identifier rename, which does not pin the view", () => {
    const renamed = (id: string): string =>
      id === "e1" ? "zz.renamed" : id === "e2" ? "A" : id === "scope" ? "0scope" : id;
    for (let seed = 1; seed <= 40; seed++) {
      const spec = randomMultigraph(seed);
      const respelled: ViewSpec = {
        elements: spec.elements.map(renamed),
        relationships: (spec.relationships ?? []).map((relationship) =>
          "sourceId" in relationship
            ? {
                ...relationship,
                sourceId: renamed(relationship.sourceId),
                destinationId: renamed(relationship.destinationId),
              }
            : relationship,
        ),
        boundaries: (spec.boundaries ?? []).map((boundary) => ({
          ...boundary,
          elementId: renamed(boundary.elementId),
          members: boundary.members.map(renamed),
          ...(boundary.parentId === undefined ? {} : { parentId: renamed(boundary.parentId) }),
        })),
        groups: (spec.groups ?? []).map((group) => ({
          ...group,
          members: group.members.map(renamed),
        })),
      };
      const before = layoutView(layoutInput(spec));
      const after = layoutView(layoutInput(respelled));
      expect(
        spec.elements.map((id) => after.boxes.get(renamed(id))),
        `seed ${seed}`,
      ).toEqual(spec.elements.map((id) => before.boxes.get(id)));
      expect(plain(after.groups), `seed ${seed}`).toEqual(plain(before.groups));
    }
  });
});

describe("layoutView with stored boxes", () => {
  it("uses every stored box as it is and reports the view as stored", () => {
    const geometry = layoutView(
      layoutInput({
        ...BOOKSHOP,
        stored: {
          customer: { x: -13, y: 7 },
          bookshop: { x: 400, y: 0 },
          payments: { x: 400, y: 400 },
          mail: { x: 800, y: 400 },
        },
      }),
    );
    expect(geometry.mode).toBe("stored");
    expect([...geometry.placed]).toEqual(["customer", "bookshop", "payments", "mail"]);
    expect(box(geometry, "customer")).toEqual({ x: -13, y: 7, ...PERSON });
    expect(box(geometry, "mail")).toEqual({ x: 800, y: 400, ...BOX });
  });

  it("takes the sizes of the input, which already carry a stored width and height", () => {
    const geometry = layoutView(
      layoutInput({
        elements: ["a"],
        sizes: { a: { width: 320, height: 96 } },
        stored: { a: { x: 0, y: 0, width: 320, height: 96 } },
      }),
    );
    expect(box(geometry, "a")).toEqual({ x: 0, y: 0, width: 320, height: 96 });
  });

  it("places the unplaced elements of a pinned view and reports it as mixed", () => {
    const geometry = layoutView(
      layoutInput({
        ...BOOKSHOP,
        stored: { customer: { x: 0, y: 0 }, bookshop: { x: 0, y: 400 } },
      }),
    );
    expect(geometry.mode).toBe("mixed");
    expect([...geometry.placed]).toEqual(["customer", "bookshop"]);
    expect(box(geometry, "payments")).toEqual({ x: BOX.width + HORIZONTAL_GAP, y: 400, ...BOX });
    const boxes = [...geometry.boxes.values()];
    boxes.forEach((first, index) => {
      for (const second of boxes.slice(index + 1)) expect(overlap(first, second)).toBe(false);
    });
  });

  it("ignores stored boxes of elements the view does not show", () => {
    const geometry = layoutView(
      layoutInput({ elements: ["a"], stored: { gone: { x: 400, y: 400 } } }),
    );
    expect(geometry.mode).toBe("auto");
    expect(geometry.boxes.has("gone")).toBe(false);
  });

  it("changes no box, frame, label or title when an automatic layout is pinned", () => {
    const spec: ViewSpec = {
      ...BOOKSHOP,
      elements: [...BOOKSHOP.elements, "api"],
      relationships: [...(BOOKSHOP.relationships ?? []), ["customer", "api"]],
      boundaries: [{ elementId: "core", members: ["payments", "api"], depth: 0 }],
      groups: [{ path: "Outside", name: "Outside", members: ["mail"], depth: 0 }],
    };
    const automatic = layoutView(layoutInput(spec));
    const pinnedGeometry = layoutView(layoutInput({ ...spec, stored: pinned(automatic) }));
    expect(pinnedGeometry.mode).toBe("stored");
    expect(plain({ ...pinnedGeometry, mode: "auto", placed: [] })).toEqual(
      plain({ ...automatic, placed: [] }),
    );
  });
});

describe("layoutView relationships", () => {
  it("keeps the user's vertices in every mode and gives every drawn relationship an entry", () => {
    const vertices = { "customer->bookshop": [{ x: 500, y: 100 }] };
    const automatic = layoutView(layoutInput({ ...BOOKSHOP, vertices }));
    expect(automatic.vertices.get("customer->bookshop")).toEqual([{ x: 500, y: 100 }]);
    expect(automatic.vertices.get("bookshop->mail")).toEqual([]);
    const stored = layoutView(
      layoutInput({
        ...BOOKSHOP,
        vertices,
        stored: { customer: { x: 0, y: 0 }, bookshop: { x: 0, y: 400 } },
      }),
    );
    expect(stored.vertices.get("customer->bookshop")).toEqual([{ x: 500, y: 100 }]);
    expect([...stored.vertices.keys()]).toEqual([
      "customer->bookshop",
      "bookshop->payments",
      "bookshop->mail",
    ]);
  });

  it("puts a fixed 160 × 48 label box halfway along the line between the docked ends", () => {
    const geometry = layoutView(
      layoutInput({
        elements: ["a", "b"],
        relationships: [["a", "b"]],
        sizes: { b: { width: 240, height: 400 } },
        stored: { a: { x: 0, y: 0 }, b: { x: 640, y: -120 } },
      }),
    );
    expect(geometry.labelBoxes.get("a->b")).toEqual({ x: 360, y: 56, ...LABEL });
  });

  it("follows the vertices to the halfway point", () => {
    const geometry = layoutView(
      layoutInput({
        elements: ["a", "b"],
        relationships: [["a", "b"]],
        stored: { a: { x: 0, y: 0 }, b: { x: 0, y: 800 } },
        vertices: {
          "a->b": [
            { x: 520, y: 80 },
            { x: 520, y: 880 },
          ],
        },
      }),
    );
    expect(geometry.labelBoxes.get("a->b")).toEqual({ x: 440, y: 456, ...LABEL });
  });

  it("puts the label of a relationship to itself beside the element", () => {
    const geometry = layoutView(
      layoutInput({ elements: ["a"], relationships: [["a", "a"]], stored: { a: { x: 0, y: 0 } } }),
    );
    expect(geometry.labelBoxes.get("a->a")).toEqual({ x: 240, y: 56, ...LABEL });
  });

  it("keys vertices and labels by canvas key and skips a relationship whose end is not drawn", () => {
    const geometry = layoutView(
      layoutInput({
        elements: ["a", "b"],
        relationships: [
          { key: "implied:a->b", sourceId: "a", destinationId: "b" },
          { key: "a->b#2", sourceId: "a", destinationId: "b" },
          { key: "a->gone", sourceId: "a", destinationId: "gone" },
        ],
      }),
    );
    expect([...geometry.labelBoxes.keys()]).toEqual(["implied:a->b", "a->b#2"]);
    expect([...geometry.vertices.keys()]).toEqual(["implied:a->b", "a->b#2"]);
  });
});

describe("layoutView title", () => {
  it("sits 32 below the lowest box at the leftmost box's x", () => {
    const geometry = layoutView(
      layoutInput({
        elements: ["a", "b"],
        stored: { a: { x: 120, y: 0 }, b: { x: -40, y: 400 } },
      }),
    );
    expect(geometry.title).toEqual({ x: -40, y: 400 + 160 + 32 });
  });

  it("sits below a boundary's caption band", () => {
    const geometry = layoutView(
      layoutInput({
        elements: ["a"],
        boundaries: [{ elementId: "shop", members: ["a"], depth: 0 }],
        stored: { a: { x: 0, y: 0 } },
      }),
    );
    expect(geometry.title).toEqual({ x: -32, y: 160 + 32 + 40 + 32 });
  });
});

/** A container or component view whose relationships often repeat a pair, in one or both directions. */
function randomMultigraph(seed: number): ViewSpec {
  const random = seededRandom(seed * 31);
  const size = 2 + Math.floor(random() * 14);
  const elements = Array.from({ length: size }, (_, index) => `e${index}`);
  const inner = elements.filter(() => random() < 0.4);
  const deeper = inner.filter(() => random() < 0.5);
  const relationships = Array.from({ length: size * 2 }, (_, index) => ({
    key: `r${index}`,
    sourceId: elements[Math.floor(random() * size)] as ElementId,
    destinationId: elements[Math.floor(random() * size)] as ElementId,
  }));
  return {
    elements,
    relationships,
    boundaries: [
      { elementId: "scope", members: inner.filter((id) => !deeper.includes(id)), depth: 0 },
      { elementId: "scope.api", members: deeper, parentId: "scope", depth: 1 },
    ],
    groups: [
      { path: "Core", name: "Core", members: elements.filter(() => random() < 0.2), depth: 0 },
    ],
  };
}

/** A landscape: people and systems with random relationships, sometimes two between one pair. */
function randomView(seed: number): ViewSpec {
  const random = seededRandom(seed);
  const size = 2 + Math.floor(random() * 10);
  const elements = Array.from({ length: size }, (_, index) =>
    index % 4 === 0 ? `person${index}` : `system${index}`,
  );
  const relationships: { key: string; sourceId: ElementId; destinationId: ElementId }[] = [];
  for (let index = 0; index < size * 2; index++) {
    const sourceId = elements[Math.floor(random() * size)] as ElementId;
    const destinationId = elements[Math.floor(random() * size)] as ElementId;
    if (sourceId === destinationId) continue;
    relationships.push({ key: `r${index}`, sourceId, destinationId });
  }
  const stored = Object.fromEntries(
    elements
      .map(
        (id, index) =>
          [id, { x: (index % 4) * 400 - 600, y: Math.floor(index / 4) * 400 }] as const,
      )
      .filter(() => random() < 0.3),
  );
  return {
    elements,
    relationships,
    sizes: Object.fromEntries(
      elements.filter((id) => id.startsWith("person")).map((id) => [id, PERSON]),
    ),
    ...(seed % 2 === 0 ? { stored } : {}),
  };
}

function placed(
  spec: ViewSpec,
  boxes: Readonly<Record<ElementId, Box>>,
  unplaced: readonly ElementId[],
): Map<ElementId, Box> {
  return placeUnplaced(new Map(Object.entries(boxes)), unplaced, layoutInput(spec));
}

const at = (x: number, y: number, size = BOX): Box => ({ x, y, ...size });
/** The next slot to the right of a box at 0, and below one: a relationship's label fits between. */
const BESIDE = BOX.width + HORIZONTAL_GAP;
const BELOW = BOX.height + VERTICAL_GAP;

describe("placeUnplaced", () => {
  it("keeps the placed boxes and adds one for every unplaced element", () => {
    const result = placed({ elements: ["a", "b"], relationships: [["a", "b"]] }, { a: at(0, 0) }, [
      "b",
    ]);
    expect([...result.keys()]).toEqual(["a", "b"]);
    expect(result.get("a")).toEqual(at(0, 0));
  });

  it("leaves room for a relationship's label between neighbours: 160 wide, 48 high", () => {
    expect(HORIZONTAL_GAP).toBeGreaterThanOrEqual(160 + 2 * 8);
    expect(VERTICAL_GAP).toBeGreaterThanOrEqual(48 + 2 * 8);
  });

  it("puts an element right of its first placed neighbour at the horizontal gap, centred on it", () => {
    const result = placed(
      { elements: ["a", "user"], relationships: [["user", "a"]], sizes: { user: PERSON } },
      { a: at(0, 0) },
      ["user"],
    );
    expect(result.get("user")).toEqual(at(BESIDE, -32, PERSON));
  });

  it("tries below, left of and above the neighbour when the slot before is taken", () => {
    const spec: ViewSpec = {
      elements: ["n", "new", "r", "b", "l"],
      relationships: [["n", "new"]],
    };
    const r = at(BESIDE, 0);
    const b = at(0, BELOW);
    const l = at(-BESIDE, 0);
    expect(placed(spec, { n: at(0, 0), r }, ["new"]).get("new")).toEqual(at(0, BELOW));
    expect(placed(spec, { n: at(0, 0), r, b }, ["new"]).get("new")).toEqual(at(-BESIDE, 0));
    expect(placed(spec, { n: at(0, 0), r, b, l }, ["new"]).get("new")).toEqual(at(0, -BELOW));
  });

  it("takes the first placed neighbour in relationship order", () => {
    const result = placed(
      {
        elements: ["first", "second", "new"],
        relationships: [
          ["second", "new"],
          ["new", "first"],
        ],
      },
      { first: at(0, 0), second: at(0, 800) },
      ["new"],
    );
    expect(result.get("new")).toEqual(at(BESIDE, 800));
  });

  it("writes no negative zero, which would make equal boxes compare unequal", () => {
    const result = placed({ elements: ["a", "b"], relationships: [["a", "b"]] }, { a: at(0, -2) }, [
      "b",
    ]);
    expect(Object.is(result.get("b")?.y, 0)).toBe(true);
  });

  it("snaps to the 8-unit grid and keeps at least the gap from a neighbour off the grid", () => {
    const result = placed({ elements: ["a", "b"], relationships: [["a", "b"]] }, { a: at(3, 5) }, [
      "b",
    ]);
    const b = result.get("b") as Box;
    expect(b.x % 8).toBe(0);
    expect(b.y % 8).toBe(0);
    expect(b.x - (3 + 240)).toBeGreaterThanOrEqual(HORIZONTAL_GAP);
  });

  it("puts an element without a placed neighbour into a row below the placed content", () => {
    const result = placed(
      { elements: ["a", "b", "lonely", "alone"] },
      { a: at(0, 0), b: at(400, 200) },
      ["lonely", "alone"],
    );
    expect(result.get("lonely")).toEqual(at(0, 440));
    expect(result.get("alone")).toEqual(at(BESIDE, 440));
  });

  it("starts a new row when a row grows wider than the content", () => {
    const unplaced = ["e1", "e2", "e3", "e4", "e5"];
    const result = placed({ elements: ["a", ...unplaced] }, { a: at(0, 0) }, unplaced);
    expect(unplaced.map((id) => result.get(id))).toEqual([
      at(0, BELOW),
      at(BESIDE, BELOW),
      at(2 * BESIDE, BELOW),
      at(3 * BESIDE, BELOW),
      at(0, 2 * BELOW),
    ]);
  });

  it("puts the first element of an empty view at the origin and the next beside it", () => {
    const result = placed({ elements: ["a", "b"], relationships: [["a", "b"]] }, {}, ["a", "b"]);
    expect(result.get("a")).toEqual(at(0, 0));
    expect(result.get("b")).toEqual(at(BESIDE, 0));
  });

  it("never puts an element at the origin of a view that is not empty", () => {
    const result = placed(
      { elements: ["n", "new", "r", "b"], relationships: [["n", "new"]] },
      { n: at(BESIDE, 0), r: at(2 * BESIDE, 0), b: at(BESIDE, BELOW) },
      ["new"],
    );
    expect(result.get("new")).not.toMatchObject({ x: 0, y: 0 });
    expect(result.get("new")).toEqual(at(BESIDE, -BELOW));
  });

  it("places an element after its unplaced neighbour has found a place, whatever their order", () => {
    const result = placed(
      {
        elements: ["anchor", "far", "near"],
        relationships: [
          ["far", "near"],
          ["near", "anchor"],
        ],
      },
      { anchor: at(0, 0) },
      ["far", "near"],
    );
    expect(result.get("near")).toEqual(at(BESIDE, 0));
    expect(result.get("far")).toEqual(at(2 * BESIDE, 0));
  });

  it("keeps an element that does not belong to a frame out of it, its label off the frame's edge", () => {
    const spec: ViewSpec = {
      elements: ["c1", "c3", "person"],
      relationships: [["person", "c1"]],
      boundaries: [{ elementId: "shop", members: ["c1", "c3"], depth: 0 }],
      sizes: { person: PERSON },
    };
    const result = placed(spec, { c1: at(0, 0), c3: at(640, 0) }, ["person"]);
    const view = layoutView(layoutInput({ ...spec, stored: Object.fromEntries(result) }));
    const frame = view.boundaries.get("shop") as Box;
    const person = result.get("person") as Box;
    expect(overlap(frame, person)).toBe(false);
    expect(roomForALabel(person, frame)).toBe(true);
    expect(onTheEdge(view.labelBoxes.get("person->c1") as Box, frame)).toBe(false);
    expect(person).toEqual(at(16, -368, PERSON));
  });

  it("does not grow a frame over an element outside it", () => {
    const spec: ViewSpec = {
      elements: ["c1", "c2", "person", "other"],
      relationships: [["c1", "c2"]],
      boundaries: [{ elementId: "shop", members: ["c1", "c2"], depth: 0 }],
      sizes: { person: PERSON },
    };
    const result = placed(
      spec,
      { c1: at(0, 0), person: at(0, 440, PERSON), other: at(BESIDE, 0) },
      ["c2"],
    );
    expect(result.get("c2")).toEqual(at(-BESIDE, 0));
    const frame = layoutView(
      layoutInput({ ...spec, stored: Object.fromEntries(result) }),
    ).boundaries.get("shop") as Box;
    expect(overlap(frame, at(0, 440, PERSON))).toBe(false);
  });

  it("puts a new member of a frame beside its siblings when it has no placed neighbour", () => {
    const result = placed(
      {
        elements: ["user", "c1", "c2"],
        boundaries: [{ elementId: "shop", members: ["c1", "c2"], depth: 0 }],
        sizes: { user: PERSON },
      },
      { user: at(0, 0, PERSON), c1: at(0, 600) },
      ["c2"],
    );
    expect(result.get("c2")).toEqual(at(BESIDE, 600));
  });

  it("keeps a new element off an empty boundary's place and returns no box for the boundary", () => {
    const spec: ViewSpec = {
      elements: ["user", "mail", "new"],
      relationships: [
        ["user", "mail"],
        ["new", "user"],
      ],
      boundaries: [{ elementId: "shop", members: [], depth: 0 }],
      sizes: { user: PERSON },
    };
    const automatic = layoutView(layoutInput({ ...spec, elements: ["user", "mail"] }));
    const stored = Object.fromEntries(automatic.boxes);
    const result = placed(spec, stored, ["new"]);
    expect([...result.keys()]).toEqual(["user", "mail", "new"]);
    const drawn = layoutView(layoutInput({ ...spec, stored: Object.fromEntries(result) }));
    expect(drawn.boxes.get("new")).toEqual(result.get("new"));
    const shop = drawn.boundaries.get("shop") as Box;
    expect(overlap(shop, result.get("new") as Box)).toBe(false);
  });

  it("never overlaps two boxes and stays on the grid", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { spec, boxes, unplaced } = randomPinnedView(seed);
      const result = placed(spec, boxes, unplaced);
      const all = [...result.entries()];
      all.forEach(([first, firstBox], index) => {
        for (const [second, secondBox] of all.slice(index + 1)) {
          expect(overlap(firstBox, secondBox), `seed ${seed}: ${first} and ${second}`).toBe(false);
        }
      });
      for (const id of unplaced) {
        const box = result.get(id) as Box;
        expect(box, `seed ${seed}: ${id}`).toBeDefined();
        expect([box.x % 8, box.y % 8].map(Math.abs), `seed ${seed}: ${id}`).toEqual([0, 0]);
        expect(box.x === 0 && box.y === 0, `seed ${seed}: ${id} at the origin`).toBe(false);
      }
    }
  });

  describe("in a crowded view", () => {
    // The bookshop's container view: a column of three containers in their system's boundary,
    // the customer above it, two external systems either side, so the boundary grows downwards only.
    const crowded = (unplaced: ElementId): ViewSpec => ({
      elements: ["customer", "webApp", "api", "database", "payments", "mail", unplaced],
      relationships: [
        ["customer", "webApp"],
        ["webApp", "api"],
        ["api", "database"],
        ["mail", "customer"],
        ["api", "payments"],
        ["api", "mail"],
      ],
      boundaries: [
        { elementId: "shop", members: ["webApp", "api", "database", unplaced], depth: 0 },
      ],
      sizes: { customer: PERSON },
    });
    const pinned: Record<ElementId, Box> = {
      customer: at(572, 0, PERSON),
      webApp: at(560, 360),
      api: at(560, 640),
      database: at(560, 920),
      payments: at(0, 640),
      mail: at(1120, 640),
    };
    const connected = (spec: ViewSpec, source: ElementId, unplaced: ElementId): ViewSpec => ({
      ...spec,
      relationships: [...(spec.relationships ?? []), [source, unplaced]],
    });
    const drawn = (spec: ViewSpec, boxes: Map<ElementId, Box>) =>
      layoutView(layoutInput({ ...spec, stored: Object.fromEntries(boxes) }));

    it("takes the clear place nearest the neighbour where the first free slot's line crosses a box", () => {
      const spec = connected(crowded("search"), "api", "search");
      const result = placed(spec, pinned, ["search"]);
      const search = result.get("search") as Box;
      const view = drawn(spec, result);
      const api = result.get("api") as Box;
      for (const [id, box] of result) {
        if (id === "api" || id === "search") continue;
        expect(lineCrosses(api, search, box), `the line runs through ${id}`).toBe(false);
      }
      for (const [key, label] of view.labelBoxes) {
        if (key === "api->search") continue;
        expect(lineCrosses(api, search, label), `the line runs through ${key}'s label`).toBe(false);
      }
      const shop = view.boundaries.get("shop") as Box;
      for (const stranger of ["customer", "payments", "mail"]) {
        expect(overlap(shop, result.get(stranger) as Box), `the frame reaches ${stranger}`).toBe(
          false,
        );
      }
      expect(search).toEqual(at(848, 880));
    });

    it("keeps a new box off a line drawn between two others", () => {
      const spec = connected({ ...crowded("reader"), boundaries: [] }, "webApp", "reader");
      const result = placed(spec, pinned, ["reader"]);
      const reader = result.get("reader") as Box;
      const customer = pinned.customer as Box;
      const mail = pinned.mail as Box;
      expect(lineCrosses(mail, customer, reader)).toBe(false);
      expect(reader.y).toBe(360);
    });

    it("falls back to the first free slot where no place is in the clear", () => {
      const spec = connected(crowded("search"), "webApp", "search");
      expect(placed(spec, pinned, ["search"]).get("search")).toEqual(at(560, 1160));
    });

    // The bookshop's API component view: the API boundary inside the bookshop's, the web app
    // above it and the database below it inside the bookshop only, two external systems below.
    const components: ViewSpec = {
      elements: [
        "webApp",
        "catalogue",
        "orders",
        "notifications",
        "database",
        "payments",
        "mail",
        "added",
      ],
      relationships: [
        ["webApp", "catalogue"],
        ["webApp", "orders"],
        ["catalogue", "database"],
        ["orders", "database"],
        ["orders", "notifications"],
        ["orders", "payments"],
        ["notifications", "mail"],
      ],
      boundaries: [
        { elementId: "bookshop", members: ["webApp", "database"], depth: 0 },
        {
          elementId: "api",
          members: ["catalogue", "orders", "notifications", "added"],
          parentId: "bookshop",
          depth: 1,
        },
      ],
    };
    const componentBoxes: Record<ElementId, Box> = {
      webApp: at(320, 0),
      catalogue: at(80, 320),
      orders: at(560, 320),
      notifications: at(1000, 320),
      database: at(320, 704),
      payments: at(560, 1032),
      mail: at(1000, 1032),
    };

    it("keeps a frame it grows clear of what the frame does not hold where a clear place allows it", () => {
      for (const source of ["webApp", "database", "payments", "mail"]) {
        const spec = connected(components, source, "added");
        const result = placed(spec, componentBoxes, ["added"]);
        const view = drawn(spec, result);
        const added = result.get("added") as Box;
        const from = result.get(source) as Box;
        for (const [id, box] of result) {
          if (id === source || id === "added") continue;
          expect(lineCrosses(from, added, box), `${source}: the line runs through ${id}`).toBe(
            false,
          );
        }
        const frames: [string, readonly ElementId[]][] = [
          ["api", ["webApp", "database", "payments", "mail"]],
          ["bookshop", ["payments", "mail"]],
        ];
        for (const [frameId, strangers] of frames) {
          const frame = view.boundaries.get(frameId) as Box;
          for (const stranger of strangers) {
            expect(
              gapBetween(frame, result.get(stranger) as Box),
              `${source}: the ${frameId} frame's room from ${stranger}`,
            ).toBeGreaterThanOrEqual(VERTICAL_GAP / 2);
          }
        }
      }
    });

    it("keeps an element outside the frame a label's room from it, with its label off the edge", () => {
      const outside: ViewSpec = {
        ...crowded("crm"),
        boundaries: [{ elementId: "shop", members: ["webApp", "api", "database"], depth: 0 }],
      };
      const places: Record<string, Box> = {};
      for (const source of ["webApp", "api", "database"]) {
        const spec = connected(outside, source, "crm");
        const result = placed(spec, pinned, ["crm"]);
        const view = drawn(spec, result);
        const crm = result.get("crm") as Box;
        const shop = view.boundaries.get("shop") as Box;
        expect(roomForALabel(crm, shop), `${source}: the room from the frame`).toBe(true);
        const label = view.labelBoxes.get(`${source}->crm`) as Box;
        expect(onTheEdge(label, shop), `${source}: the label on the frame's edge`).toBe(false);
        for (const [id, box] of result) {
          if (id === source || id === "crm") continue;
          expect(lineCrosses(result.get(source) as Box, crm, box), `${source}: through ${id}`).toBe(
            false,
          );
        }
        places[source] = crm;
      }
      expect(places).toEqual({
        webApp: at(288, 88),
        api: at(1056, 848),
        database: at(560, 1304),
      });
    });

    it("keeps the same room from a group frame it does not belong to", () => {
      const spec: ViewSpec = {
        elements: ["a", "b", "c", "new"],
        relationships: [
          ["a", "b"],
          ["b", "new"],
        ],
        groups: [{ name: "Core", path: "Core", depth: 0, members: ["a", "b"] }],
      };
      const result = placed(spec, { a: at(0, 0), b: at(0, 280), c: at(BESIDE, 0) }, ["new"]);
      const view = drawn(spec, result);
      const group = [...view.groups.values()][0] as Box;
      const added = result.get("new") as Box;
      expect(overlap(group, added)).toBe(false);
      expect(roomForALabel(added, group)).toBe(true);
      expect(onTheEdge(view.labelBoxes.get("b->new") as Box, group)).toBe(false);
    });

    it("lets a frame grow up to a stranger where only that keeps the line in the clear", () => {
      const spec = connected(crowded("search"), "api", "search");
      const result = placed(spec, pinned, ["search"]);
      const shop = drawn(spec, result).boundaries.get("shop") as Box;
      expect(gapBetween(shop, pinned.mail as Box)).toBe(0);
      expect(
        lineCrosses(pinned.api as Box, result.get("search") as Box, pinned.database as Box),
      ).toBe(false);
    });
  });

  it("is deterministic", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { spec, boxes, unplaced } = randomPinnedView(seed);
      expect(plain(placed(spec, boxes, unplaced))).toEqual(plain(placed(spec, boxes, unplaced)));
    }
  });
});

/** A relationship's label fits between the box and the frame, across or above and below it. */
function roomForALabel(box: Box, frame: Box): boolean {
  const across = Math.max(frame.x - (box.x + box.width), box.x - (frame.x + frame.width));
  const along = Math.max(frame.y - (box.y + box.height), box.y - (frame.y + frame.height));
  return across >= HORIZONTAL_GAP || along >= VERTICAL_GAP;
}

/** The label comes within a label's margin of the frame's edge, from outside or from inside. */
function onTheEdge(label: Box, frame: Box): boolean {
  const grown = {
    x: frame.x - LABEL_MARGIN,
    y: frame.y - LABEL_MARGIN,
    width: frame.width + 2 * LABEL_MARGIN,
    height: frame.height + 2 * LABEL_MARGIN,
  };
  const shrunk = {
    x: frame.x + LABEL_MARGIN,
    y: frame.y + LABEL_MARGIN,
    width: frame.width - 2 * LABEL_MARGIN,
    height: frame.height - 2 * LABEL_MARGIN,
  };
  return overlap(label, grown) && !contains(shrunk, label);
}

/** The distance between two boxes, 0 where they touch or overlap. */
function gapBetween(first: Box, second: Box): number {
  const across = Math.max(
    second.x - (first.x + first.width),
    first.x - (second.x + second.width),
    0,
  );
  const along = Math.max(
    second.y - (first.y + first.height),
    first.y - (second.y + second.height),
    0,
  );
  return Math.hypot(across, along);
}

/** Whether the straight line between the centres of `from` and `to` runs through `box`. */
function lineCrosses(from: Box, to: Box, box: Box): boolean {
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const end = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  for (let step = 1; step < 400; step++) {
    const x = start.x + ((end.x - start.x) * step) / 400;
    const y = start.y + ((end.y - start.y) * step) / 400;
    if (x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height) return true;
  }
  return false;
}

/** A pinned view on a loose grid with gaps, and a few elements the text added since. */
function randomPinnedView(seed: number): {
  spec: ViewSpec;
  boxes: Record<ElementId, Box>;
  unplaced: ElementId[];
} {
  const random = seededRandom(seed);
  const size = 3 + Math.floor(random() * 12);
  const elements = Array.from({ length: size }, (_, index) => `e${index}`);
  const boxes: Record<ElementId, Box> = {};
  const unplaced: ElementId[] = [];
  elements.forEach((id, index) => {
    if (index > 0 && random() < 0.4) {
      unplaced.push(id);
      return;
    }
    const column = Math.floor(random() * 5) - 2;
    const row = Math.floor(random() * 4) - 1;
    const candidate = at(
      column * 304 + Math.floor(random() * 40),
      row * 216,
      random() < 0.3 ? PERSON : BOX,
    );
    if (Object.values(boxes).some((other) => overlap(other, candidate))) {
      unplaced.push(id);
      return;
    }
    boxes[id] = candidate;
  });
  const relationships: [ElementId, ElementId][] = [];
  for (let index = 0; index < size; index++) {
    const source = elements[Math.floor(random() * size)] as ElementId;
    const destination = elements[Math.floor(random() * size)] as ElementId;
    if (source !== destination) relationships.push([source, destination]);
  }
  const members = elements.filter(() => random() < 0.4);
  return {
    spec: {
      elements,
      relationships,
      ...(members.length > 0 ? { boundaries: [{ elementId: "scope", members, depth: 0 }] } : {}),
    },
    boxes,
    unplaced,
  };
}
