// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  interactionEnds,
  lanesStackedAbove,
} from "@miragon/team-topologies-schema-model/interactions";
import { box, interaction, team } from "./support/grid-documents";
import { HUNDREDTHS, drawingMoved } from "./support/moved-drawings";

/** Lanes of the drawing guide's grid, named from the top: 600 x 96, 30 apart, the platform 54 below. */
const lane = (id: string, row: number, { x = 220, y = 0, width = 600 } = {}) =>
  team(id, box(x, 150 + row * 126 + y, width, 96));
const TOP = lane("top", 0);
const MIDDLE = lane("middle", 1);
const LOWEST = lane("lowest", 2);
const PLATFORM = team("platform", box(220, 552, 600, 110), "platform");
const triangle = (id = "service", x = 476) =>
  interaction(id, box(x, 486, 88, 78), "x-as-a-service");
const GRID = [TOP, MIDDLE, LOWEST, PLATFORM];

const served = (nodes: readonly unknown[], ...interactions: readonly unknown[]) =>
  lanesStackedAbove({ nodes, interactions: interactions.length > 0 ? interactions : [triangle()] });
/** The lanes the first triangle serves through the stack. */
const lanes = (...nodes: readonly unknown[]) => served(nodes)[0]?.lanes ?? [];

describe("lanesStackedAbove", () => {
  it("names the lanes over the one the platform's triangle is seated on, the nearest first", () => {
    expect(served(GRID)).toEqual([
      {
        index: 0,
        id: "service",
        provider: "platform",
        consumer: "lowest",
        lanes: ["middle", "top"],
      },
    ]);
    expect(served([LOWEST, PLATFORM])).toEqual([]);
  });

  it("reads the drawing guide's example, whichever way the ends come in", () => {
    const example = JSON.parse(
      readFileSync(join(import.meta.dirname, "fixtures/ride-hailing.tt"), "utf8"),
    ) as { nodes: unknown[]; interactions: { id: string }[] };
    const read = lanesStackedAbove(example);
    expect(read).toEqual([
      {
        index: example.interactions.findIndex(({ id }) => id === "int_platform_payments"),
        id: "int_platform_payments",
        provider: "team_platform",
        consumer: "team_payments",
        lanes: ["team_booking", "team_onboarding"],
      },
    ]);
    expect(lanesStackedAbove(example, interactionEnds(example))).toEqual(read);
  });

  it("ends the stack at a gap over 60, and at a lane that shares no extent with the one below or the platform", () => {
    expect(lanes(lane("top", 0, { y: -30 }), MIDDLE, LOWEST, PLATFORM)).toEqual(["middle", "top"]);
    expect(lanes(lane("top", 0, { y: -30.01 }), MIDDLE, LOWEST, PLATFORM)).toEqual(["middle"]);
    expect(lanes(lane("top", 0, { y: 30 }), MIDDLE, LOWEST, PLATFORM)).toEqual(["middle", "top"]);
    expect(lanes(lane("top", 0, { y: 30.01 }), MIDDLE, LOWEST, PLATFORM)).toEqual(["middle"]);
    // side by side with the lane below but for a corner, then edge to edge
    expect(lanes(lane("top", 0, { x: 819 }), MIDDLE, LOWEST, PLATFORM)).toEqual(["middle", "top"]);
    expect(lanes(lane("top", 0, { x: 820 }), MIDDLE, LOWEST, PLATFORM)).toEqual(["middle"]);
    // over the lane below, and past the platform's end
    const [wide, apart] = [lane("middle", 1, { width: 900 }), lane("top", 0, { x: 820 })];
    expect(lanes(apart, wide, LOWEST, PLATFORM)).toEqual(["middle"]);
  });

  it("reads a gap of 60 as one, and 60.01 as none, at every hundredth of the canvas", () => {
    // 306.04 - 246.04 is a hair over 60
    const apart = (gap: number) => ({
      nodes: [lane("top", 0, { y: 30 - gap }), MIDDLE, LOWEST, PLATFORM],
      interactions: [triangle()],
    });
    const stacks = (gap: number) =>
      HUNDREDTHS.map((by) => lanesStackedAbove(drawingMoved(apart(gap), ...by))[0]?.lanes);
    expect(stacks(60)).toEqual(HUNDREDTHS.map(() => ["middle", "top"]));
    expect(stacks(60.01)).toEqual(HUNDREDTHS.map(() => ["middle"]));
  });

  it("ends the stack at another team between two lanes, but not at one drawn around both", () => {
    const between = (type: "enabling" | "platform") => team("between", box(500, 250, 80, 20), type);
    for (const type of ["enabling", "platform"] as const)
      expect(lanes(...GRID, between(type)), type).toEqual(["middle"]);
    // it only touches the gap, and lies beside the extent the two lanes share
    expect(lanes(...GRID, team("aside", box(820, 250, 80, 20)))).toEqual(["middle", "top"]);
    const around = (height: number) => team("around", box(200, 130, 640, height), "platform");
    expect(lanes(...GRID, around(400))).toEqual(["middle", "top"]);
    // around the two upper lanes alone, or around the lowest alone, it stands between those two
    expect(lanes(...GRID, around(260))).toEqual([]);
    expect(lanes(...GRID, team("around", box(200, 380, 640, 140), "platform"))).toEqual([]);
  });

  it("takes every lane that stands on one of the stack, two side by side as well", () => {
    const [left, right] = [
      lane("left", 1, { width: 290 }),
      lane("right", 1, { x: 530, width: 290 }),
    ];
    expect(lanes(TOP, right, left, LOWEST, PLATFORM)).toEqual(["left", "right", "top"]);
  });

  it("names a lane once for each platform: not beside a triangle of its own, and at the first one by id", () => {
    // the lowest lane is narrow, so a triangle beside it reaches the middle one
    const narrow = [TOP, MIDDLE, lane("lowest", 2, { width: 300 }), PLATFORM];
    const [low, own] = [
      triangle("b", 300),
      interaction("a", box(600, 360, 88, 204), "x-as-a-service"),
    ];
    expect(served(narrow, low)).toMatchObject([{ id: "b", lanes: ["middle", "top"] }]);
    expect(served(narrow, low, own)).toMatchObject([
      { index: 1, id: "a", consumer: "middle", lanes: ["top"] },
    ]);
    expect(served(narrow, low, { ...own, id: "c" })).toMatchObject([
      { index: 0, id: "b", lanes: ["top"] },
    ]);
    // a second platform beside the first serves the stack as well
    const second = team("second", box(860, 552, 200, 110), "platform");
    const wide = [TOP, MIDDLE, lane("lowest", 2, { width: 840 }), PLATFORM, second];
    const both = served(wide, triangle(), triangle("other", 900));
    expect(both.map(({ provider, lanes: above }) => [provider, above])).toEqual([
      ["platform", ["middle", "top"]],
    ]);
    const reaching = [
      lane("top", 0, { width: 840 }),
      lane("middle", 1, { width: 840 }),
      ...wide.slice(2),
    ];
    expect(
      served(reaching, triangle(), triangle("other", 900)).map(({ lanes: above }) => above),
    ).toEqual([
      ["middle", "top"],
      ["middle", "top"],
    ]);
    const inFileOrder = served(reaching, triangle("z"), triangle("a", 900));
    expect(inFileOrder.map(({ index, id }) => [index, id])).toEqual([
      [0, "z"],
      [1, "a"],
    ]);
  });

  it("holds for a platform that provides to a stream-aligned team over it, and for nothing else", () => {
    const subsystem = { ...PLATFORM, type: "complicated-subsystem" };
    expect(served([TOP, MIDDLE, LOWEST, subsystem])).toEqual([]);
    expect(served([TOP, MIDDLE, { ...LOWEST, type: "enabling" }, PLATFORM])).toEqual([]);
    expect(served(GRID, { ...triangle(), mode: "collaboration" })).toEqual([]);
    // beside the lane it serves: seated on two teams that sit diagonally
    const beside = team("platform", box(840, 552, 600, 110), "platform");
    const corner = interaction("service", box(800, 480, 60, 90), "x-as-a-service");
    expect(interactionEnds({ nodes: [LOWEST, beside], interactions: [corner] })).toMatchObject([
      { provider: "platform" },
    ]);
    expect(served([lane("wide", 1, { width: 1200 }), LOWEST, beside], corner)).toEqual([]);
  });

  it("reads any JSON value", () => {
    for (const value of [null, 7, "x", [], {}, { nodes: {}, interactions: [null] }])
      expect(lanesStackedAbove(value)).toEqual([]);
    // two teams of one id, one without a type, one without a size
    const odd = [
      ...GRID,
      { ...TOP },
      { ...MIDDLE, type: 7, id: "x" },
      { id: "y", type: "platform" },
    ];
    expect(lanes(...odd)).toEqual(["middle", "top"]);
  });
});

describe("a file that lays far more under a platform than a diagram does", () => {
  const timed = (nodes: readonly unknown[], interactions: readonly unknown[]) => {
    const start = performance.now();
    const read = lanesStackedAbove({ nodes, interactions });
    return { read, took: performance.now() - start };
  };

  it("is read whole where it is one stack of thousands of lanes", () => {
    const COUNT = 6000;
    const stack = Array.from({ length: COUNT }, (_, row) => lane(`lane_${row}`, row - COUNT + 1));
    const { read, took } = timed(
      [...stack, team("platform", box(220, 300, 600, 110), "platform")],
      [interaction("service", box(476, 234, 88, 78), "x-as-a-service")],
    );
    expect(read[0]?.lanes).toHaveLength(COUNT - 1);
    expect(took).toBeLessThan(2000);
  });

  it("is searched once for each lane, whatever stands far off and however many triangles there are", () => {
    const COUNT = 2000;
    const far = Array.from({ length: COUNT }, (_, n) => [
      team(`below_${n}`, box(220, 100_000 + n * 130, 600, 96), "enabling"),
      team(`right_${n}`, box(10_000 + n * 130, -20_000, 96, 40_000), "enabling"),
    ]).flat();
    const stack = Array.from({ length: 100 }, (_, row) => lane(`lane_${row}`, row - 97));
    const triangles = Array.from({ length: COUNT }, (_, n) => triangle(`service_${n}`));
    const { read, took } = timed([...stack, PLATFORM, ...far], triangles);
    expect(read.map(({ lanes: above }) => above.length)).toEqual([99]);
    expect(took).toBeLessThan(2000);
  });

  it("is not searched on past the limit where thousands of lanes stand on two places", () => {
    const COUNT = 10_000;
    const crowd = Array.from({ length: COUNT }, (_, n) => lane(`lane_${n}`, n % 2));
    const { read, took } = timed([...crowd, LOWEST, PLATFORM], [triangle()]);
    expect(read[0]?.lanes.length).toBeLessThan(COUNT);
    expect(took).toBeLessThan(2000);
  });

  describe("past the limit: thousands of platforms that each serve thousands of lanes", () => {
    const COUNT = 2000;
    const [LEVEL, WIDTH] = [COUNT / 2, COUNT * 260];
    // over the lowest lane two to a row, which end level
    const upper = Array.from({ length: COUNT }, (_, n) => {
      const [row, isTall] = [(n >> 1) - LEVEL, n % 2 === 0];
      return team(
        `lane_${n}`,
        box(0, 150 + row * 126 - (isTall ? 20 : 0), WIDTH, isTall ? 116 : 96),
      );
    });
    const rows = [...upper, lane("lowest", 0, { x: 0, width: WIDTH })];
    const platforms = Array.from({ length: COUNT }, (_, n) =>
      team(`platform_${n}`, box(n * 260, 300, 220, 110), "platform"),
    );
    const triangles = platforms.map(({ position }, n) =>
      interaction(`service_${n}`, box(position.x + 60, 234, 88, 78), "x-as-a-service"),
    );

    it("names the lanes found up to there", () => {
      const { read, took } = timed([...rows, ...platforms], triangles);
      expect(read[0]?.lanes.length).toBeGreaterThan(COUNT / 2);
      expect(read.length).toBeLessThan(COUNT / 4);
      expect(took).toBeLessThan(2000);
    });

    it("names the same ones whatever the order of the file", () => {
      const { read } = timed([...rows, ...platforms], triangles);
      expect(timed([...platforms, ...[...rows].reverse()], triangles).read).toEqual(read);
    });

    it("names none past a team that stands between two lanes", () => {
      const between = team("between", box(0, 150 - 500 * 126 - 28, WIDTH, 5), "enabling");
      const { read } = timed([...rows, between, ...platforms], triangles);
      const reached = Math.min(
        ...read.flatMap(({ lanes: above }) => above.map((id) => Number(id.slice(5)))),
      );
      expect(reached).toBe(2 * (LEVEL - 500));
    });
  });
});
