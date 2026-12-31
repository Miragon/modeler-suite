// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { DOCUMENT_VERSION } from "@miragon/team-topologies-schema-model";
import {
  type InteractionEnds,
  interactionEnds,
  lanesStackedAbove,
} from "@miragon/team-topologies-schema-model/interactions";
import { GridDocuments, box, interaction, team } from "./support/grid-documents";
import { LaneDocuments } from "./support/lane-documents";
import { HUNDREDTHS, drawingMoved } from "./support/moved-drawings";

/**
 * Drift guard: the plugin's checker travels alone, so it carries a copy of the rules that name the
 * teams an interaction connects (src/interactions.ts) and the lanes a platform serves through a stack
 * (src/lane-stacks.ts). This test fails as soon as the two diverge.
 */

type CheckerEnds = Omit<InteractionEnds, "index" | "around">;

interface CheckerModule {
  interactionEnds(document: unknown): CheckerEnds[];
  checkDocument(input: unknown): {
    errors: { path: string; message: string }[];
    warnings: { path: string; message: string }[];
    readings: string[];
  };
}

const SKILL = join(
  import.meta.dirname,
  "../../../plugins/team-topologies-modeler/skills/tt-format",
);
const FIXTURES = join(import.meta.dirname, "fixtures");
const checker = (await import(
  pathToFileURL(join(SKILL, "scripts/check.mjs")).href
)) as CheckerModule;

type Team = ReturnType<typeof team>;
type Interaction = ReturnType<typeof interaction>;

interface Diagram {
  readonly nodes: readonly Team[];
  readonly interactions: readonly Interaction[];
}

/** What the schema model reads; the checker names neither the index nor the teams left out. */
const modelEnds = (document: unknown): CheckerEnds[] =>
  interactionEnds(document).map(({ index: _index, around: _around, ...ends }) => ends);

/** The one reading both give. */
function sameEnds(document: unknown): CheckerEnds[] {
  const ends = checker.interactionEnds(document);
  expect(ends).toStrictEqual(modelEnds(document));
  return ends;
}

/** The files of the tests and the drawing guide's examples. */
const FILES = [FIXTURES, join(SKILL, "assets/examples")].flatMap((folder) =>
  readdirSync(folder).map((name) => join(folder, name)),
);

const PLATFORM = "platform";
const SERVICE = "x-as-a-service";

/** A platform drawn around two teams, below a lane. */
const GROUPING = [
  team("lane", box(0, 0, 600, 100)),
  team("grp", box(0, 150, 600, 260), PLATFORM),
  team("runtime", box(40, 300, 240, 90), PLATFORM),
  team("maps", box(320, 300, 240, 90), PLATFORM),
];
const LANE_AND_PLATFORM = GROUPING.slice(0, 2);

const nestedTeams = (count: number) =>
  Array.from({ length: count }, (_, n) =>
    team(`t${n}`, box(n * 10, n * 10, 1000 - n * 20, 1000 - n * 20)),
  );

const CASES: Record<string, Diagram & { reads: Partial<CheckerEnds> }> = {
  "two teams of a grouping": {
    nodes: GROUPING,
    interactions: [interaction("i", box(260, 320, 80, 40))],
    reads: { seating: "seated", between: ["runtime", "maps"], arrangement: "side-by-side" },
  },
  "a grouping and a team outside it": {
    nodes: GROUPING,
    interactions: [interaction("i", box(260, 90, 80, 80), SERVICE)],
    reads: { seating: "seated", between: ["lane", "grp"], provider: "grp" },
  },
  "one team of a grouping": {
    nodes: GROUPING,
    interactions: [interaction("i", box(20, 330, 40, 40))],
    reads: { seating: "unresolved", overlaps: ["runtime"] },
  },
  "a gap": {
    nodes: LANE_AND_PLATFORM,
    interactions: [interaction("i", box(260, 110, 80, 30), SERVICE)],
    reads: { seating: "corridor", between: ["lane", "grp"], provider: "grp", overlaps: [] },
  },
  "a gap each way, the one across narrower": {
    nodes: [
      team("left", box(0, 0, 100, 100)),
      team("right", box(160, 0, 100, 100)),
      team("above", box(0, -200, 260, 100)),
      team("below", box(0, 200, 260, 100)),
    ],
    interactions: [interaction("i", box(120, 40))],
    reads: { seating: "corridor", between: ["left", "right"], arrangement: "side-by-side" },
  },
  "two gaps of the same width": {
    nodes: [
      team("left", box(0, 0, 100, 100)),
      team("right", box(200, 0, 100, 100)),
      team("above", box(0, -100, 300, 100)),
      team("below", box(0, 100, 300, 100)),
    ],
    interactions: [interaction("i", box(140, 40))],
    reads: { seating: "unresolved", overlaps: [] },
  },
  "a gap below two teams that end at the same height": {
    nodes: [
      team("left", box(0, 0, 100, 100)),
      team("right", box(110, 0, 100, 100)),
      team("below", box(0, 200, 210, 100)),
    ],
    interactions: [interaction("i", box(80, 140, 60, 20))],
    reads: { seating: "unresolved", overlaps: [] },
  },
  "a diagonal pair, further apart down than across": {
    nodes: [team("low", box(110, 160, 100, 100), PLATFORM), team("high", box(0, 0, 100, 100))],
    interactions: [interaction("i", box(80, 80, 60, 100), SERVICE)],
    reads: { seating: "seated", between: ["high", "low"], provider: "low" },
  },
  "a diagonal pair, further apart across than down": {
    nodes: [team("low", box(160, 110, 100, 100), PLATFORM), team("high", box(0, 0, 100, 100))],
    interactions: [interaction("i", box(80, 80, 100, 60), SERVICE)],
    reads: { seating: "seated", between: ["high", "low"], arrangement: "side-by-side" },
  },
  "two teams at one place": {
    nodes: [team("a", box(0, 0, 100, 100)), team("b", box(0, 0, 100, 100))],
    interactions: [interaction("i", box(40, 40))],
    reads: { seating: "seated", between: ["a", "b"], overlaps: ["a", "b"] },
  },
  // 462.5 + 367.4 is 829.9, 664.1 + 165.8 is 829.9000000000001
  "a grouping whose edge meets its teams' at two decimals": {
    nodes: [
      team("grp", box(0, 462.5, 600, 367.4), PLATFORM),
      team("runtime", box(40, 664.1, 240, 165.8), PLATFORM),
      team("maps", box(320, 664.1, 240, 165.8), PLATFORM),
    ],
    interactions: [interaction("i", box(260, 700, 80, 40))],
    reads: { seating: "seated", between: ["runtime", "maps"] },
  },
  "16 teams, each around the next": {
    nodes: nestedTeams(16),
    interactions: [interaction("i", box(490, 490))],
    reads: { seating: "unresolved", overlaps: ["t15"] },
  },
  "17 teams, each around the next": {
    nodes: nestedTeams(17),
    interactions: [interaction("i", box(490, 490))],
    reads: { seating: "unresolved", overlaps: nestedTeams(17).map(({ id }) => id) },
  },
};

describe("plugin checker ↔ schema-model: the teams an interaction connects", () => {
  it.each(Object.entries(CASES))("are the same for %s", (_name, { reads, ...document }) => {
    expect(sameEnds(document)).toMatchObject([reads]);
  });

  it.each(FILES)("are the same in %s", (path) => {
    const ends = sameEnds(JSON.parse(readFileSync(path, "utf8")));
    expect(ends.length).toBeGreaterThan(0);
  });

  it("are the same in 400 random diagrams", () => {
    const documents = new GridDocuments();
    const seatings = new Set<string>();
    for (let round = 0; round < 400; round++) {
      for (const { seating } of sameEnds(documents.next())) seatings.add(seating);
    }
    expect(seatings).toEqual(new Set(["seated", "corridor", "unresolved"]));
  });
});

/** The checker's line on a lane served through a stack, in a diagram whose labels are its ids. */
const STACKED = /^x-as-a-service {2}"(.+)" → "(.+)" {2}\((?:.+; )?stacked above "(.+)"\)$/;

/** Who serves whom through a stack, and over which lane: [platform, lane served, lowest lane]. */
type StackedPair = readonly string[];

/** The one reading both give, in the order of the interactions' ids. */
function sameStacks({ nodes, interactions }: Diagram): StackedPair[] {
  const document = {
    version: DOCUMENT_VERSION,
    title: "Test topology",
    nodes: nodes.map((node) => ({ ...node, label: node.id })),
    interactions,
    flows: [],
    annotations: [],
  };
  const { errors, readings } = checker.checkDocument(document);
  expect(errors).toEqual([]);
  const told = readings.flatMap((reading) => {
    const words = STACKED.exec(reading);
    return words ? [words.slice(1)] : [];
  });
  const read = lanesStackedAbove(document)
    .sort((first, second) => (first.id! < second.id! ? -1 : 1))
    .flatMap(({ provider, consumer, lanes }) => lanes.map((lane) => [provider, lane, consumer]));
  expect(told).toEqual(read);
  return read;
}

describe("plugin checker ↔ schema-model: the lanes a platform serves through a stack", () => {
  it.each(["ride-hailing.tt", "ride-hailing-platform-grouping.tt"])(
    "are the same in %s",
    (name) => {
      const path = join(SKILL, "assets/examples", name);
      const pairs = sameStacks(JSON.parse(readFileSync(path, "utf8")) as Diagram);
      expect(pairs.map(([, lane, lowest]) => [lane, lowest])).toEqual([
        ["team_booking", "team_payments"],
        ["team_onboarding", "team_payments"],
      ]);
    },
  );

  it("are the same where two triangles of a platform reach one lane: the first by id names it", () => {
    const nodes = [
      team("top", box(0, 0, 600, 96)),
      team("middle", box(0, 126, 600, 96)),
      team("lowest", box(0, 252, 300, 96)),
      team("grp", box(0, 402, 600, 110), PLATFORM),
    ];
    const intoLowest = (id: string) => interaction(id, box(80, 336, 88, 78), SERVICE);
    const intoMiddle = interaction("m", box(400, 210, 88, 204), SERVICE);
    const pairsWith = (id: string) =>
      sameStacks({ nodes, interactions: [intoMiddle, intoLowest(id)] });
    expect(pairsWith("a")).toEqual([["grp", "top", "lowest"]]);
    expect(pairsWith("z")).toEqual([["grp", "top", "middle"]]);
  });

  it("are the same in 3,000 random stacks", () => {
    const documents = new LaneDocuments();
    let stacked = 0;
    for (let round = 0; round < 3000; round++) stacked += sameStacks(documents.next()).length;
    expect(stacked).toBeGreaterThan(500);
  });
});

describe("plugin checker ↔ schema-model: a drawing at another place", () => {
  /** All that the two read of a drawing: the ends, the stacks, and what the checker says. */
  const readings = (drawing: Diagram) => ({
    ends: sameEnds(drawing),
    stacks: lanesStackedAbove(drawing),
    told: checker.checkDocument(drawing),
  });
  const sameEverywhere = (drawing: Diagram) => {
    const here = readings(drawingMoved(drawing, 0, 0));
    for (const by of HUNDREDTHS)
      expect(readings(drawingMoved(drawing, ...by)), by.join()).toEqual(here);
  };

  it.each(FILES)("is read the same at every hundredth: %s", (path) => {
    sameEverywhere(JSON.parse(readFileSync(path, "utf8")) as Diagram);
  });

  it("is read the same at every hundredth in 10 random diagrams and 20 random stacks", () => {
    const [grids, lanes] = [new GridDocuments(), new LaneDocuments()];
    for (let round = 0; round < 10; round++) sameEverywhere(grids.next());
    for (let round = 0; round < 20; round++) sameEverywhere(lanes.next());
  });
});

/** What the checker says about where an interaction lies; the shapes here may be small. */
function report({ nodes, interactions }: Diagram) {
  const { errors, warnings, readings } = checker.checkDocument({
    version: DOCUMENT_VERSION,
    title: "Test topology",
    nodes,
    interactions,
    flows: [],
    annotations: [],
  });
  expect(errors).toEqual([]);
  return {
    readings: readings.filter((reading) => !reading.startsWith("grouping")),
    warnings: warnings
      .filter(({ path, message }) => path === "i" && !message.includes("below the minimum"))
      .map(({ message }) => message),
  };
}

describe("plugin checker: what it says about an interaction", () => {
  it("reads one in a gap, and asks to stretch it over both teams", () => {
    expect(report(CASES["a gap"]!)).toEqual({
      readings: ['x-as-a-service  "grp" → "lane"'],
      warnings: [
        'x-as-a-service i lies in the gap between "lane" and "grp" and overlaps neither; stretch it so that it overlaps both',
      ],
    });
  });

  it("asks to place one that lies on and between no teams", () => {
    expect(report(CASES["two gaps of the same width"]!)).toEqual({
      readings: [],
      warnings: [
        "collaboration i overlaps no team; place it over the boundary between the two teams it relates",
      ],
    });
  });

  it("asks to stretch one that overlaps a single team of a grouping", () => {
    expect(report(CASES["one team of a grouping"]!)).toEqual({
      readings: [],
      warnings: [
        'collaboration i overlaps only "runtime"; stretch it across the gap so it also overlaps the second team',
      ],
    });
  });

  it("reads one between two teams at one place", () => {
    expect(report(CASES["two teams at one place"]!)).toEqual({
      readings: ['collaboration   "a" ↔ "b"'],
      warnings: [],
    });
  });

  it("names the lower team of a diagonal pair as the provider where the gap down is the wider", () => {
    expect(report(CASES["a diagonal pair, further apart down than across"]!)).toEqual({
      readings: ['x-as-a-service  "low" → "high"'],
      warnings: [],
    });
    expect(report(CASES["a diagonal pair, further apart across than down"]!)).toEqual({
      readings: [],
      warnings: [
        'x-as-a-service i joins "low" and "high" side by side; the triangle always points up at the consumer, so put the provider below the consumer',
      ],
    });
  });

  it("reads no stack over a platform that stands beside its consumer", () => {
    const triangle = (x: number) => [interaction("i", box(x, 340, 88, 78), SERVICE)];
    const platform = (x: number) => team("grp", box(x, 402, 600, 110), PLATFORM);
    // the upper lane reaches over both places of the platform, the lower one over the first alone
    const lanes = [team("wide", box(0, 126, 900, 96)), team("consumer", box(0, 252, 600, 96))];
    expect(
      report({ nodes: [...lanes, platform(0)], interactions: triangle(256) }).readings,
    ).toEqual([
      'x-as-a-service  "grp" → "consumer"',
      'x-as-a-service  "grp" → "wide"  (stacked above "consumer")',
    ]);
    expect(
      report({ nodes: [...lanes, platform(620)], interactions: triangle(560) }).readings,
    ).toEqual(['x-as-a-service  "grp" → "consumer"']);
  });
});
