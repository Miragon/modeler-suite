// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type Box,
  INTERACTION_MODES,
  type InteractionEnds,
  facing,
  interactionEnds,
  interactionMode,
  partiesAmong,
  surrounds,
} from "@miragon/team-topologies-schema-model/interactions";
import {
  INTERACTION_MODES as SCHEMA_MODES,
  type Position,
  type Size,
  Topology,
  type TtDocument,
} from "@miragon/team-topologies-schema-model";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
import { type GridDocument, GridDocuments, box, interaction, team } from "./support/grid-documents";
import { HUNDREDTHS, drawingMoved } from "./support/moved-drawings";

/** Files the modeler wrote, versions 2 and 3. */
const MODELER_MADE = [
  "sample.tt",
  "online-shop.tt",
  "online-shop.v2.tt",
  "online-shop.loose.tt",
  "online-shop.foreign.tt",
  "ride-hailing.tt",
];
/** Its three interactions overlap no team; acme-commerce.tt has them seated on the same pairs. */
const CORRIDOR = "acme-commerce.corridor.tt";
const SEATED = "acme-commerce.tt";

interface Placed {
  readonly position: Position;
  readonly size: Size;
}

const read = (name: string) =>
  JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", name), "utf8")) as TtDocument;

const boxOf = ({ position, size }: Placed): Box => ({ ...position, ...size });
const boxesOf = (document: TtDocument): ReadonlyMap<string, Box> =>
  new Map(document.nodes.map((node) => [node.id, boxOf(node)]));

/** [id, seating, between, arrangement, provider] of each interaction. */
const brief = (ends: readonly InteractionEnds[]) =>
  ends.map(({ id, seating, between, arrangement, provider }) => [
    id,
    seating,
    between ?? null,
    arrangement ?? null,
    provider ?? null,
  ]);

/** A platform drawn around two of its teams, below a lane, as the tt-format skill draws one. */
const GROUPING = [
  team("lane", box(0, 0, 600, 100)),
  team("grp", box(0, 150, 600, 260), "platform"),
  team("runtime", box(40, 300, 240, 90), "platform"),
  team("maps", box(320, 300, 240, 90), "platform"),
];

/** What the ends of each interaction say on these teams: [id, seating, between, overlaps]. */
const endsOn = (nodes: readonly unknown[], ...interactions: readonly unknown[]) =>
  interactionEnds({ nodes, interactions }).map(({ id, seating, between, overlaps }) => [
    id,
    seating,
    between ?? null,
    overlaps,
  ]);

describe("interactionEnds on files", () => {
  it.each(MODELER_MADE)("seats every interaction of %s on two teams", (name) => {
    const document = read(name);
    const ends = interactionEnds(document);
    expect(ends).toHaveLength(document.interactions.length);
    expect(ends.length).toBeGreaterThan(0);
    for (const { id, seating, overlaps } of ends) {
      expect(seating, id).toBe("seated");
      expect(overlaps, id).toHaveLength(2);
    }
  });

  it("names the pair in reading order and the lower team of an x-as-a-service as its provider", () => {
    expect(brief(interactionEnds(read("sample.tt")))).toEqual([
      ["int_checkout_fraud", "seated", ["team_checkout", "team_fraud"], "side-by-side", null],
      [
        "int_platform_checkout",
        "seated",
        ["team_checkout", "team_platform"],
        "stacked",
        "team_platform",
      ],
      [
        "int_platform_discovery",
        "seated",
        ["team_discovery", "team_platform"],
        "stacked",
        "team_platform",
      ],
      [
        "int_testing_discovery",
        "seated",
        ["team_test_automation", "team_discovery"],
        "side-by-side",
        null,
      ],
    ]);
  });

  it("seats every interaction of the notation's example", () => {
    const ends = interactionEnds(Topology.parse(teamTopologiesNotation.exampleText).document);
    expect(ends.length).toBeGreaterThan(0);
    expect(new Set(ends.map(({ seating }) => seating))).toEqual(new Set(["seated"]));
  });

  it("reads an interaction that overlaps no team as lying in the gap between two", () => {
    const document = read(CORRIDOR);
    const ends = interactionEnds(document);
    expect(brief(ends)).toEqual([
      [
        "int-payments-om",
        "corridor",
        ["team-order-management", "team-payments-platform"],
        "stacked",
        "team-payments-platform",
      ],
      [
        "int-payments-cx",
        "corridor",
        ["team-customer-experience", "team-payments-platform"],
        "stacked",
        "team-payments-platform",
      ],
      [
        "int-pe-om",
        "corridor",
        ["team-process-excellence", "team-order-management"],
        "side-by-side",
        null,
      ],
    ]);
    expect(ends.map(({ overlaps }) => overlaps)).toEqual([[], [], []]);
    // The extents of int-payments-cx's teams only touch (x 700), so they face each other only across
    // the interaction's own extent (x 640 to 728).
    const boxes = boxesOf(document);
    expect(
      facing(boxes.get("team-customer-experience")!, boxes.get("team-payments-platform")!),
    ).toBeUndefined();
  });

  it("reads the same once the interactions lie over the teams' edges, now seated", () => {
    const withoutSeating = (name: string) =>
      interactionEnds(read(name)).map(({ id, between, arrangement, provider }) => ({
        id,
        between,
        arrangement,
        provider,
      }));
    expect(interactionEnds(read(SEATED)).map(({ seating }) => seating)).toEqual([
      "seated",
      "seated",
      "seated",
    ]);
    expect(withoutSeating(SEATED)).toEqual(withoutSeating(CORRIDOR));
  });

  it.each(["sample.tt", "ride-hailing.tt", "online-shop.tt"])(
    "finds each interaction of %s centred on its teams' gap and on the extent they share",
    (name) => {
      const document = read(name);
      const boxes = boxesOf(document);
      for (const { id, index, between, arrangement } of interactionEnds(document)) {
        const face = facing(boxes.get(between![0])!, boxes.get(between![1])!)!;
        expect(face, id).toMatchObject({ arrangement, aFirst: true });
        const { x, y, width, height } = boxOf(document.interactions[index]!);
        const along = (face.gap[0] + face.gap[1]) / 2;
        const across = (face.overlap[0] + face.overlap[1]) / 2;
        expect(face.arrangement === "stacked" ? [across, along] : [along, across], id).toEqual([
          x + width / 2,
          y + height / 2,
        ]);
      }
    },
  );
});

describe("interactionEnds where no two teams can be told", () => {
  it("names no ends for one team, three, or no gap, and the nearest pair for a gap on each axis", () => {
    const nodes = [
      team("left", box(0, 0, 100, 100)),
      team("right", box(200, 0, 100, 100)),
      team("below", box(0, 300, 300, 100), "platform"),
      team("far", box(1000, 1000, 100, 100)),
      team("top", box(0, -300, 300, 100)),
    ];
    expect(
      endsOn(
        nodes,
        interaction("one", box(90, 40)),
        interaction("three", box(50, 50, 200, 300)),
        interaction("alone", box(600, 600)),
        // left and right are 100 apart, top and below 500: the narrower gap holds it
        interaction("crossing", box(140, 40)),
        interaction("down", box(40, 150)),
      ),
    ).toEqual([
      ["one", "unresolved", null, ["left"]],
      ["three", "unresolved", null, ["left", "right", "below"]],
      ["alone", "unresolved", null, []],
      ["crossing", "corridor", ["left", "right"], []],
      ["down", "corridor", ["left", "below"], []],
    ]);
  });

  it("takes the narrower of two gaps in the standard layout, and neither of two equal ones", () => {
    // Both x-as-a-service interactions off their teams, in the gap between the lanes (bottom 298) and
    // the platform (top 352): the enabling and the complicated-subsystem team face each other across
    // them too, 690 apart.
    const sample = read("sample.tt");
    const loose: ReadonlyMap<string, number> = new Map([
      ["int_platform_checkout", 636],
      ["int_platform_discovery", 316],
    ]);
    const interactions = sample.interactions.map((shape) =>
      loose.has(shape.id)
        ? {
            ...shape,
            position: { x: loose.get(shape.id)!, y: 300 },
            size: { width: 88, height: 50 },
          }
        : shape,
    );
    expect(brief(interactionEnds({ ...sample, interactions })).slice(1, 3)).toEqual([
      [
        "int_platform_checkout",
        "corridor",
        ["team_checkout", "team_platform"],
        "stacked",
        "team_platform",
      ],
      [
        "int_platform_discovery",
        "corridor",
        ["team_discovery", "team_platform"],
        "stacked",
        "team_platform",
      ],
    ]);
    const evenGaps = [
      team("north", box(0, -100, 300, 100)),
      team("south", box(0, 100, 300, 100)),
      team("west", box(0, 0, 100, 100)),
      team("east", box(200, 0, 100, 100)),
    ];
    expect(endsOn(evenGaps, interaction("even", box(140, 40)))).toEqual([
      ["even", "unresolved", null, []],
    ]);
  });

  it("names a provider for a stacked x-as-a-service alone", () => {
    const nodes = [
      team("platform", box(0, 200, 300, 100), "platform"),
      team("app", box(0, 0, 300, 100)),
      team("peer", box(400, 0, 100, 100)),
    ];
    const interactions = [
      interaction("service", box(100, 90, 40, 120), "x-as-a-service"),
      interaction("side", box(290, 40, 120, 20), "x-as-a-service"),
      interaction("talk", box(200, 90, 40, 120)),
    ];
    expect(brief(interactionEnds({ nodes, interactions }))).toEqual([
      ["service", "seated", ["app", "platform"], "stacked", "platform"],
      ["side", "seated", ["app", "peer"], "side-by-side", null],
      ["talk", "seated", ["app", "platform"], "stacked", null],
    ]);
  });
});

describe("interactionEnds at every hundredth of the canvas", () => {
  /** a triangle over the gap from 246 to 306, and past both ends of it by `over` */
  const readings = (over: number) => {
    const nodes = [
      team("lane", box(220, 150, 600, 96)),
      team("platform", box(220, 306, 600, 110), "platform"),
    ];
    const service = interaction("i", box(476, 246 - over, 88, 60 + 2 * over), "x-as-a-service");
    const seatings = HUNDREDTHS.map(
      (by) => interactionEnds(drawingMoved({ nodes, interactions: [service] }, ...by))[0]!.seating,
    );
    return [...new Set(seatings)];
  };

  it("reads an interaction that fills a gap as lying in it", () => {
    expect(readings(0)).toEqual(["corridor"]);
  });

  it("reads one that reaches a hundredth over both teams as seated", () => {
    expect(readings(0.01)).toEqual(["seated"]);
  });
});

describe("interactionEnds with a team drawn around others", () => {
  it("connects the two teams inside it, or it and a team outside", () => {
    expect(endsOn(GROUPING, interaction("inside", box(260, 320, 80, 40)))).toEqual([
      ["inside", "seated", ["runtime", "maps"], ["runtime", "maps"]],
    ]);
    expect(endsOn(GROUPING, interaction("service", box(260, 90, 80, 80)))).toEqual([
      ["service", "seated", ["lane", "grp"], ["lane", "grp"]],
    ]);
    // from the lane across the platform's edge onto a team inside: that team provides
    const reaching = interaction("in", box(100, 90, 80, 220), "x-as-a-service");
    expect(brief(interactionEnds({ nodes: GROUPING, interactions: [reaching] }))).toEqual([
      ["in", "seated", ["lane", "runtime"], "stacked", "runtime"],
    ]);
  });

  it("leaves out every team around the pair where boxes nest", () => {
    const nested = [
      team("org", box(-50, -50, 700, 500)),
      ...GROUPING,
      team("sub", box(20, 280, 560, 120), "platform"),
    ];
    expect(endsOn(nested, interaction("deep", box(260, 320, 80, 40)))).toEqual([
      ["deep", "seated", ["runtime", "maps"], ["runtime", "maps"]],
    ]);
    expect(endsOn(nested, interaction("out", box(260, 90, 80, 80)))).toEqual([
      ["out", "seated", ["lane", "grp"], ["lane", "grp"]],
    ]);
  });

  it("leaves the inner team alone, or the outer one where nothing else is under the interaction", () => {
    expect(endsOn(GROUPING, interaction("edge", box(20, 330, 40, 40)))).toEqual([
      ["edge", "unresolved", null, ["runtime"]],
    ]);
    expect(endsOn(GROUPING, interaction("between", box(290, 330)))).toEqual([
      ["between", "unresolved", null, ["grp"]],
    ]);
    expect(endsOn(GROUPING, interaction("wide", box(100, 90, 300, 220)))).toEqual([
      ["wide", "unresolved", null, ["lane", "runtime", "maps"]],
    ]);
  });

  it("names the teams left out in `around`, a key only where there are any", () => {
    const [inside, edge, plain] = interactionEnds({
      nodes: [team("org", box(-50, -50, 700, 500)), ...GROUPING],
      interactions: [
        interaction("inside", box(260, 320, 80, 40)),
        interaction("edge", box(20, 330, 40, 40)),
        interaction("out", box(900, 900)),
      ],
    });
    expect(inside?.around).toEqual(["org", "grp"]);
    expect([edge?.overlaps, edge?.around]).toEqual([["runtime"], ["org", "grp"]]);
    expect(plain).not.toHaveProperty("around");
  });
});

describe("facing", () => {
  const a = box(0, 0, 100, 50);

  it("gives the gap between the facing edges and the shared extent, whichever box comes first", () => {
    expect(facing(a, box(40, 80, 100, 50))).toEqual({
      arrangement: "stacked",
      aFirst: true,
      gap: [50, 80],
      overlap: [40, 100],
    });
    expect(facing(box(150, 20, 30, 100), a)).toEqual({
      arrangement: "side-by-side",
      aFirst: false,
      gap: [100, 150],
      overlap: [20, 50],
    });
  });

  it("takes edges that touch as an empty gap", () => {
    expect(facing(a, box(0, 50, 10, 10))?.gap).toEqual([50, 50]);
    expect(facing(a, box(100, 0, 10, 10))).toEqual({
      arrangement: "side-by-side",
      aFirst: true,
      gap: [100, 100],
      overlap: [0, 10],
    });
  });

  it("says every number in the hundredths a file has", () => {
    // 150.04 + 95.3 is 245.33999999999997, and 0.1 + 0.2 is 0.30000000000000004
    expect(facing(box(0.1, 150.04, 0.2, 95.3), box(0, 306.04, 600, 96))).toEqual({
      arrangement: "stacked",
      aFirst: true,
      gap: [245.34, 306.04],
      overlap: [0.1, 0.3],
    });
  });

  it("is undefined for boxes that overlap, sit diagonally or share an extent of no width", () => {
    expect(facing(a, box(50, 25, 100, 50))).toBeUndefined();
    expect(facing(a, box(120, 60, 10, 10))).toBeUndefined();
    expect(facing(a, box(100, 80, 10, 10))).toBeUndefined();
    // the platform (x 240 to 800) and the fraud team (x 870 to 1040)
    const boxes = boxesOf(read("sample.tt"));
    expect(facing(boxes.get("team_platform")!, boxes.get("team_fraud")!)).toBeUndefined();
  });
});

describe("surrounds", () => {
  const outer = box(0, 0, 100, 100);

  it("holds for a larger box that holds the other whole, edges may meet", () => {
    expect(surrounds(outer, box(10, 10))).toBe(true);
    expect(surrounds(outer, box(0, 0, 100, 99))).toBe(true);
    expect(surrounds(box(10, 10), outer)).toBe(false);
    for (const [x, y] of [
      [-1, 10],
      [10, -1],
      [81, 10],
      [10, 81],
    ] as const) {
      expect(surrounds(outer, box(x, y)), `out over an edge: ${x}, ${y}`).toBe(false);
    }
  });

  it("does not hold for two equal boxes, so two teams at one place are both parties", () => {
    expect(surrounds(outer, { ...outer })).toBe(false);
    expect(
      endsOn([team("a", outer), team("b", outer)], interaction("i", box(40, 40))),
    ).toStrictEqual([["i", "seated", ["a", "b"], ["a", "b"]]]);
  });

  it("takes edges as meeting at two decimals, though their sums differ in the last bit", () => {
    // 462.5 + 367.4 is 829.9, 664.1 + 165.8 is 829.9000000000001
    const grp = box(0, 462.5, 600, 367.4);
    const runtime = box(40, 664.1, 240, 165.8);
    expect(grp.y + grp.height).not.toBe(runtime.y + runtime.height);
    expect(surrounds(grp, runtime)).toBe(true);
    expect(surrounds(grp, { ...runtime, height: 165.81 })).toBe(false);
    const nodes = [
      team("grp", grp, "platform"),
      team("runtime", runtime, "platform"),
      team("maps", { ...runtime, x: 320 }, "platform"),
    ];
    expect(endsOn(nodes, interaction("i", box(260, 700, 80, 40)))).toEqual([
      ["i", "seated", ["runtime", "maps"], ["runtime", "maps"]],
    ]);
  });
});

describe("partiesAmong", () => {
  const nested = (count: number) =>
    Array.from({ length: count }, (_, n) => ({ n, box: box(n, n, 100 - 2 * n, 100 - 2 * n) }));

  it("leaves out the teams around others under up to 16, and none of more", () => {
    expect(partiesAmong(nested(16)).map(({ n }) => n)).toEqual([15]);
    expect(partiesAmong(nested(17))).toHaveLength(17);
    expect(partiesAmong([])).toEqual([]);
  });
});

describe("lenient input", () => {
  it("reads any JSON value, and skips what is no interaction", () => {
    expect(interactionEnds(null)).toEqual([]);
    expect(interactionEnds({})).toEqual([]);
    expect(interactionEnds({ nodes: {}, interactions: "x" })).toEqual([]);
  });

  it("takes a shape without an id or a size for no team, and seats an interaction without one nowhere", () => {
    const ends = interactionEnds({
      nodes: [
        team("a", box(0, 0, 100, 100)),
        { id: "ghost", type: "platform", label: "Ghost" },
        { ...team("b", box(0, 200, 100, 100)), position: { x: "0", y: 200 } },
        { ...team("c", box(0, 200, 100, 100)), id: 7 },
        team("d", box(0, 200, 100, -100)),
        null,
      ],
      interactions: [
        null,
        interaction("i", box(40, 90)),
        { id: "bare", mode: "facilitating" },
        7,
        { ...interaction("x", box(0, 0)), id: 3 },
      ],
    });
    expect(ends.map(({ index, id, seating, overlaps }) => [index, id, seating, overlaps])).toEqual([
      [1, "i", "unresolved", ["a"]],
      [2, "bare", "unresolved", []],
      [4, undefined, "unresolved", ["a"]],
    ]);
  });

  it("names the notation's three modes, and none for any other value", () => {
    expect(INTERACTION_MODES).toBe(SCHEMA_MODES);
    for (const mode of SCHEMA_MODES) expect(interactionMode(mode)).toBe(mode);
    for (const value of ["", "X-as-a-service", "collaboration ", "squad", 7, null, {}, ["x"]]) {
      expect(interactionMode(value), JSON.stringify(value)).toBeUndefined();
    }
  });
});

const END = { x: (b: Box) => b.x + b.width, y: (b: Box) => b.y + b.height };

const crosses = (axis: "x" | "y", t: Box, b: Box): boolean =>
  t[axis] < END[axis](b) && END[axis](t) > b[axis];

/** The rule read off every team for every interaction: the searches must find what this finds. */
function endsByComparingAll({ nodes, interactions }: GridDocument) {
  const teams = nodes.map((node) => ({ id: node.id, box: boxOf(node) }));
  type GridTeam = (typeof teams)[number];

  const nearest = (axis: "x" | "y", b: Box) => {
    const crossing = teams.filter((t) => crosses(axis === "x" ? "y" : "x", t.box, b));
    const before = crossing.filter((t) => END[axis](t.box) <= b[axis]);
    const after = crossing.filter((t) => t.box[axis] >= END[axis](b));
    const edge = Math.max(...before.map((t) => END[axis](t.box)));
    const next = Math.min(...after.map((t) => t.box[axis]));
    const closest = before.filter((t) => END[axis](t.box) === edge);
    const following = after.filter((t) => t.box[axis] === next);
    return closest.length === 1 && following.length === 1
      ? { pair: [closest[0]!.id, following[0]!.id], width: next - edge }
      : undefined;
  };
  const isAround = (outer: Box, inner: Box): boolean =>
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    END.x(outer) >= END.x(inner) &&
    END.y(outer) >= END.y(inner) &&
    outer.width * outer.height > inner.width * inner.height;
  const seated = (a: GridTeam, b: GridTeam) => {
    const dx = Math.max(a.box.x, b.box.x) - Math.min(END.x(a.box), END.x(b.box));
    const dy = Math.max(a.box.y, b.box.y) - Math.min(END.y(a.box), END.y(b.box));
    const arrangement =
      facing(a.box, b.box)?.arrangement ?? (dy >= dx ? "stacked" : "side-by-side");
    const [p, q] = [a, b].map((t) => ({
      x: t.box.x + t.box.width / 2,
      y: t.box.y + t.box.height / 2,
    })) as [Position, Position];
    const aFirst =
      arrangement === "stacked"
        ? p.y < q.y || (p.y === q.y && p.x <= q.x)
        : p.x < q.x || (p.x === q.x && p.y <= q.y);
    return { pair: aFirst ? [a.id, b.id] : [b.id, a.id], arrangement };
  };
  const corridor = (b: Box) => {
    const vertical = nearest("y", b);
    const horizontal = nearest("x", b);
    if (vertical && (!horizontal || vertical.width < horizontal.width))
      return { pair: vertical.pair, arrangement: "stacked" };
    if (horizontal && (!vertical || horizontal.width < vertical.width))
      return { pair: horizontal.pair, arrangement: "side-by-side" };
    return undefined;
  };

  return interactions.map((shape) => {
    const b = boxOf(shape);
    const under = teams.filter((t) => crosses("x", t.box, b) && crosses("y", t.box, b));
    const overlaps =
      under.length > 16
        ? under
        : under.filter((outer) => !under.some((inner) => isAround(outer.box, inner.box)));
    const ids = overlaps.map(({ id }) => id);
    const found =
      overlaps.length === 2
        ? seated(overlaps[0]!, overlaps[1]!)
        : overlaps.length === 0
          ? corridor(b)
          : undefined;
    if (!found) return [shape.id, "unresolved", null, null, null, ids];
    const provides = shape.mode === "x-as-a-service" && found.arrangement === "stacked";
    return [
      shape.id,
      overlaps.length === 2 ? "seated" : "corridor",
      found.pair,
      found.arrangement,
      provides ? found.pair[1] : null,
      ids,
    ];
  });
}

describe("the indexed searches", () => {
  it("find what comparing every interaction with every team finds", () => {
    const documents = new GridDocuments();
    for (let round = 0; round < 400; round++) {
      const document = documents.next();
      const ends = interactionEnds(document);
      const found = brief(ends).map((words, n) => [...words, ends[n]!.overlaps]);
      expect(found, `round ${round}`).toEqual(endsByComparingAll(document));
    }
  });
});
