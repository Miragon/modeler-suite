import { describe, expect, it } from "vitest";
import {
  ExploreGraphWalk,
  type ExploreGraph,
  type ExploreGraphElement,
  type ExploreGraphLink,
} from "../src/explore/explore-graph.js";

const node = (id: string, extra: Partial<ExploreGraphElement> = {}): ExploreGraphElement => ({
  id,
  kind: "node",
  ...extra,
});

let linkNumber = 0;
const link = (kind: ExploreGraphLink["kind"], from: string, to: string): ExploreGraphLink => ({
  id: `${kind}_${++linkNumber}`,
  kind,
  from,
  to,
});
const needs = (from: string, to: string): ExploreGraphLink => link("dependency", from, to);

const sorted = (ids: Iterable<string>): string[] => [...ids].sort();

const teaShop: ExploreGraph = {
  elements: [
    node("business"),
    node("cup_of_tea"),
    node("cup"),
    node("tea"),
    node("hot_water"),
    node("water"),
    node("kettle"),
    node("power"),
    { id: "note_1", kind: "commentary" },
    { id: "anno_1", kind: "commentary" },
  ],
  links: [
    needs("business", "cup_of_tea"),
    needs("cup_of_tea", "cup"),
    needs("cup_of_tea", "tea"),
    needs("cup_of_tea", "hot_water"),
    needs("hot_water", "water"),
    needs("hot_water", "kettle"),
    needs("kettle", "power"),
    link("flow", "tea", "water"),
  ],
};

const flowFromTeaToWater = teaShop.links.find((candidate) => candidate.kind === "flow")!;

describe("neighboursOf", () => {
  it("finds one level of dependencies and dependents", () => {
    expect(new ExploreGraphWalk(teaShop).neighboursOf("cup_of_tea", "dependencies")).toEqual([
      "cup",
      "tea",
      "hot_water",
    ]);
    expect(new ExploreGraphWalk(teaShop).neighboursOf("hot_water", "dependents")).toEqual([
      "cup_of_tea",
    ]);
    expect(new ExploreGraphWalk(teaShop).neighboursOf("business", "dependents")).toEqual([]);
    expect(new ExploreGraphWalk(teaShop).neighboursOf("power", "dependencies")).toEqual([]);
  });

  it("names a node once when two links join the same pair, in the order of the links", () => {
    const graph: ExploreGraph = {
      elements: [node("a"), node("b"), node("c")],
      links: [needs("a", "c"), needs("a", "b"), needs("a", "c"), needs("b", "a")],
    };
    expect(new ExploreGraphWalk(graph).neighboursOf("a", "dependencies")).toEqual(["c", "b"]);
    expect(new ExploreGraphWalk(graph).neighboursOf("a", "dependents")).toEqual(["b"]);
    expect(new ExploreGraphWalk(graph).neighboursOf("c", "dependents")).toEqual(["a"]);
  });

  it("skips a link to the node itself and ends that are no node", () => {
    const graph: ExploreGraph = {
      elements: [node("a"), node("b"), { id: "note_1", kind: "commentary" }],
      links: [needs("a", "a"), needs("a", "note_1"), needs("a", "missing"), needs("a", "b")],
    };
    expect(new ExploreGraphWalk(graph).neighboursOf("a", "dependencies")).toEqual(["b"]);
    expect(new ExploreGraphWalk(graph).neighboursOf("a", "dependents")).toEqual([]);
    expect(new ExploreGraphWalk(graph).neighboursOf("missing", "dependents")).toEqual([]);
  });

  it("does not follow flows", () => {
    expect(new ExploreGraphWalk(teaShop).neighboursOf("tea", "dependencies")).toEqual([]);
    expect(new ExploreGraphWalk(teaShop).neighboursOf("water", "dependents")).toEqual([
      "hot_water",
    ]);
  });
});

describe("chainOf", () => {
  it("follows dependencies and dependents transitively, nearest first, without the start", () => {
    expect(new ExploreGraphWalk(teaShop).chainOf("cup_of_tea", "dependencies")).toEqual([
      "cup",
      "tea",
      "hot_water",
      "water",
      "kettle",
      "power",
    ]);
    expect(new ExploreGraphWalk(teaShop).chainOf("power", "dependents")).toEqual([
      "kettle",
      "hot_water",
      "cup_of_tea",
      "business",
    ]);
    expect(new ExploreGraphWalk(teaShop).chainOf("business", "dependents")).toEqual([]);
  });

  it("stops at a cycle and leaves the start out", () => {
    const graph: ExploreGraph = {
      elements: [node("a"), node("b"), node("c"), node("d")],
      links: [needs("a", "b"), needs("b", "c"), needs("c", "a"), needs("c", "d"), needs("b", "c")],
    };
    expect(new ExploreGraphWalk(graph).chainOf("a", "dependencies")).toEqual(["b", "c", "d"]);
    expect(new ExploreGraphWalk(graph).chainOf("a", "dependents")).toEqual(["c", "b"]);
    expect(new ExploreGraphWalk(graph).chainOf("d", "dependents")).toEqual(["c", "b", "a"]);
  });

  it("does not follow flows", () => {
    expect(new ExploreGraphWalk(teaShop).chainOf("tea", "dependencies")).toEqual([]);
    expect(new ExploreGraphWalk(teaShop).chainOf("water", "dependents")).toEqual([
      "hot_water",
      "cup_of_tea",
      "business",
    ]);
  });
});

describe("hidden counts", () => {
  it("counts the hidden nodes one level away and along the whole chain", () => {
    const visible = new Set(["cup_of_tea", "tea"]);
    expect(
      new ExploreGraphWalk(teaShop).hiddenNeighbourCount(visible, "cup_of_tea", "dependencies"),
    ).toBe(2);
    expect(
      new ExploreGraphWalk(teaShop).hiddenNeighbourCount(visible, "cup_of_tea", "dependents"),
    ).toBe(1);
    expect(
      new ExploreGraphWalk(teaShop).hiddenChainCount(visible, "cup_of_tea", "dependencies"),
    ).toBe(5);
    expect(
      new ExploreGraphWalk(teaShop).hiddenChainCount(visible, "cup_of_tea", "dependents"),
    ).toBe(1);
    expect(new ExploreGraphWalk(teaShop).hiddenNeighbourCount(visible, "tea", "dependencies")).toBe(
      0,
    );
  });

  it("counts a node joined by two links once", () => {
    const graph: ExploreGraph = {
      elements: [node("a"), node("b")],
      links: [needs("a", "b"), needs("a", "b")],
    };
    expect(
      new ExploreGraphWalk(graph).hiddenNeighbourCount(new Set(["a"]), "a", "dependencies"),
    ).toBe(1);
    expect(new ExploreGraphWalk(graph).hiddenChainCount(new Set(["a"]), "a", "dependencies")).toBe(
      1,
    );
  });
});

describe("visibleElementIds", () => {
  it("shows the visible nodes and the links between them", () => {
    const visible = new Set(["cup_of_tea", "hot_water"]);
    const shown = new ExploreGraphWalk(teaShop).visibleElementIds(visible);
    const linkBetween = teaShop.links.find(
      (candidate) => candidate.from === "cup_of_tea" && candidate.to === "hot_water",
    )!;
    expect(sorted(shown)).toEqual(sorted(["cup_of_tea", "hot_water", linkBetween.id]));
  });

  it("shows a flow once both of its ends show", () => {
    expect(
      new ExploreGraphWalk(teaShop).visibleElementIds(new Set(["tea"])).has(flowFromTeaToWater.id),
    ).toBe(false);
    expect(
      new ExploreGraphWalk(teaShop)
        .visibleElementIds(new Set(["tea", "water"]))
        .has(flowFromTeaToWater.id),
    ).toBe(true);
  });

  it("shows commentary only once every node shows", () => {
    const allButPower = new Set(
      new ExploreGraphWalk(teaShop).nodeIds().filter((id) => id !== "power"),
    );
    const almost = new ExploreGraphWalk(teaShop).visibleElementIds(allButPower);
    expect(almost.has("note_1")).toBe(false);
    expect(almost.has("anno_1")).toBe(false);

    const all = new ExploreGraphWalk(teaShop).visibleElementIds(
      new Set(new ExploreGraphWalk(teaShop).nodeIds()),
    );
    expect(sorted(all)).toEqual(
      sorted([
        ...teaShop.elements.map((element) => element.id),
        ...teaShop.links.map((candidate) => candidate.id),
      ]),
    );
  });

  it("never shows other elements", () => {
    const graph: ExploreGraph = {
      elements: [node("a"), { id: "something_else", kind: "other" }],
      links: [],
    };
    expect(sorted(new ExploreGraphWalk(graph).visibleElementIds(new Set(["a"])))).toEqual(["a"]);
  });

  it("ignores ids in the visible set that are no node of the graph", () => {
    const shown = new ExploreGraphWalk(teaShop).visibleElementIds(
      new Set(["note_1", "gone", flowFromTeaToWater.id]),
    );
    expect(sorted(shown)).toEqual([]);
  });
});

describe("pipelines", () => {
  const graph: ExploreGraph = {
    elements: [
      node("cmp_kettle", { anchorOfPipeline: "pipeline_kettle" }),
      { id: "pipeline_kettle", kind: "pipelineFrame" },
      node("cmp_electric_kettle", { pipelineId: "pipeline_kettle" }),
      node("cmp_campfire_kettle", { pipelineId: "pipeline_kettle" }),
      node("cmp_hot_water"),
      node("cmp_power"),
      { id: "note_1", kind: "commentary" },
    ],
    links: [
      needs("cmp_hot_water", "cmp_kettle"),
      needs("cmp_electric_kettle", "cmp_power"),
      needs("cmp_hot_water", "cmp_campfire_kettle"),
    ],
  };
  const [toAnchor, fromMember, toMember] = graph.links as [
    ExploreGraphLink,
    ExploreGraphLink,
    ExploreGraphLink,
  ];

  it("shows the frame and every member with a visible anchor", () => {
    const shown = new ExploreGraphWalk(graph).visibleElementIds(new Set(["cmp_kettle"]));
    expect(sorted(shown)).toEqual(
      sorted(["cmp_kettle", "pipeline_kettle", "cmp_electric_kettle", "cmp_campfire_kettle"]),
    );
    expect(sorted(new ExploreGraphWalk(graph).visibleNodeIds(new Set(["cmp_kettle"])))).toEqual(
      sorted(["cmp_kettle", "cmp_electric_kettle", "cmp_campfire_kettle"]),
    );
  });

  it("shows the frame but not the anchor or the other members with a member alone", () => {
    const shown = new ExploreGraphWalk(graph).visibleElementIds(new Set(["cmp_electric_kettle"]));
    expect(sorted(shown)).toEqual(sorted(["cmp_electric_kettle", "pipeline_kettle"]));
  });

  it("hides the frame while neither its anchor nor a member shows", () => {
    expect(
      sorted(new ExploreGraphWalk(graph).visibleElementIds(new Set(["cmp_hot_water"]))),
    ).toEqual(["cmp_hot_water"]);
  });

  it("shows the links of members that the anchor brought along", () => {
    const shown = new ExploreGraphWalk(graph).visibleElementIds(
      new Set(["cmp_hot_water", "cmp_kettle", "cmp_power"]),
    );
    expect(shown.has(toAnchor.id)).toBe(true);
    expect(shown.has(fromMember.id)).toBe(true);
    expect(shown.has(toMember.id)).toBe(true);
    expect(shown.has("note_1")).toBe(true);
  });

  it("does not count members that the anchor brought along as hidden", () => {
    const hotWaterAlone = new Set(["cmp_hot_water"]);
    expect(
      new ExploreGraphWalk(graph).hiddenNeighbourCount(
        hotWaterAlone,
        "cmp_hot_water",
        "dependencies",
      ),
    ).toBe(2);
    expect(
      new ExploreGraphWalk(graph).hiddenChainCount(hotWaterAlone, "cmp_hot_water", "dependencies"),
    ).toBe(4);

    const withAnchor = new Set(["cmp_hot_water", "cmp_kettle"]);
    expect(
      new ExploreGraphWalk(graph).hiddenNeighbourCount(withAnchor, "cmp_hot_water", "dependencies"),
    ).toBe(0);
    expect(
      new ExploreGraphWalk(graph).hiddenNeighbourCount(withAnchor, "cmp_kettle", "dependencies"),
    ).toBe(0);
    expect(
      new ExploreGraphWalk(graph).hiddenChainCount(withAnchor, "cmp_hot_water", "dependencies"),
    ).toBe(1);
    expect(
      new ExploreGraphWalk(graph).hiddenChainCount(withAnchor, "cmp_kettle", "dependencies"),
    ).toBe(1);
    expect(
      new ExploreGraphWalk(graph).hiddenNeighbourCount(
        withAnchor,
        "cmp_electric_kettle",
        "dependencies",
      ),
    ).toBe(1);
    expect(
      new ExploreGraphWalk(graph).hiddenNeighbourCount(
        withAnchor,
        "cmp_electric_kettle",
        "dependents",
      ),
    ).toBe(0);
  });

  it("goes down from an anchor to its members and on to what they need", () => {
    expect(new ExploreGraphWalk(graph).neighboursOf("cmp_hot_water", "dependencies")).toEqual([
      "cmp_kettle",
      "cmp_campfire_kettle",
    ]);
    expect(new ExploreGraphWalk(graph).neighboursOf("cmp_kettle", "dependencies")).toEqual([
      "cmp_electric_kettle",
      "cmp_campfire_kettle",
    ]);
    expect(new ExploreGraphWalk(graph).chainOf("cmp_kettle", "dependencies")).toEqual([
      "cmp_electric_kettle",
      "cmp_campfire_kettle",
      "cmp_power",
    ]);
    expect(new ExploreGraphWalk(graph).chainOf("cmp_hot_water", "dependencies")).toEqual([
      "cmp_kettle",
      "cmp_campfire_kettle",
      "cmp_electric_kettle",
      "cmp_power",
    ]);
  });

  it("goes up from a member to its anchor and on to what needs the anchor", () => {
    expect(new ExploreGraphWalk(graph).neighboursOf("cmp_electric_kettle", "dependents")).toEqual([
      "cmp_kettle",
    ]);
    expect(new ExploreGraphWalk(graph).neighboursOf("cmp_campfire_kettle", "dependents")).toEqual([
      "cmp_hot_water",
      "cmp_kettle",
    ]);
    expect(new ExploreGraphWalk(graph).chainOf("cmp_power", "dependents")).toEqual([
      "cmp_electric_kettle",
      "cmp_kettle",
      "cmp_hot_water",
    ]);
    expect(
      new ExploreGraphWalk(graph).hiddenChainCount(
        new Set(["cmp_power"]),
        "cmp_power",
        "dependents",
      ),
    ).toBe(3);
    expect(new ExploreGraphWalk(graph).neighboursOf("cmp_kettle", "dependents")).toEqual([
      "cmp_hot_water",
    ]);
  });

  it("counts a member as hidden only while nothing brings it along", () => {
    const memberAlone = new Set(["cmp_power", "cmp_electric_kettle"]);
    expect(
      new ExploreGraphWalk(graph).hiddenNeighbourCount(
        memberAlone,
        "cmp_electric_kettle",
        "dependents",
      ),
    ).toBe(1);
    expect(
      new ExploreGraphWalk(graph).hiddenChainCount(memberAlone, "cmp_power", "dependents"),
    ).toBe(2);

    const withAnchor = new Set(["cmp_power", "cmp_kettle"]);
    expect(
      new ExploreGraphWalk(graph).hiddenChainCount(withAnchor, "cmp_power", "dependents"),
    ).toBe(1);
    expect(
      new ExploreGraphWalk(graph).hiddenNeighbourCount(withAnchor, "cmp_kettle", "dependencies"),
    ).toBe(0);
  });
});

describe("a standalone pipeline", () => {
  const graph: ExploreGraph = {
    elements: [
      node("pipeline_kettle"),
      node("cmp_electric_kettle", { pipelineId: "pipeline_kettle" }),
      node("cmp_hot_water"),
      node("cmp_power"),
    ],
    links: [needs("cmp_hot_water", "pipeline_kettle"), needs("pipeline_kettle", "cmp_power")],
  };

  it("is a node of the chain", () => {
    expect(new ExploreGraphWalk(graph).nodeIds()).toContain("pipeline_kettle");
    expect(new ExploreGraphWalk(graph).neighboursOf("cmp_hot_water", "dependencies")).toEqual([
      "pipeline_kettle",
    ]);
    expect(new ExploreGraphWalk(graph).chainOf("cmp_power", "dependents")).toEqual([
      "pipeline_kettle",
      "cmp_hot_water",
    ]);
  });

  it("goes down to its members and up from them, as an anchor does", () => {
    expect(new ExploreGraphWalk(graph).neighboursOf("pipeline_kettle", "dependencies")).toEqual([
      "cmp_power",
      "cmp_electric_kettle",
    ]);
    expect(new ExploreGraphWalk(graph).chainOf("cmp_hot_water", "dependencies")).toEqual([
      "pipeline_kettle",
      "cmp_power",
      "cmp_electric_kettle",
    ]);
    expect(new ExploreGraphWalk(graph).neighboursOf("cmp_electric_kettle", "dependents")).toEqual([
      "pipeline_kettle",
    ]);
    expect(new ExploreGraphWalk(graph).chainOf("cmp_electric_kettle", "dependents")).toEqual([
      "pipeline_kettle",
      "cmp_hot_water",
    ]);
    const pipelineShown = new Set(["cmp_hot_water", "pipeline_kettle"]);
    expect(
      new ExploreGraphWalk(graph).hiddenNeighbourCount(
        pipelineShown,
        "pipeline_kettle",
        "dependencies",
      ),
    ).toBe(1);
    expect(
      new ExploreGraphWalk(graph).hiddenChainCount(pipelineShown, "cmp_hot_water", "dependencies"),
    ).toBe(1);
  });

  it("brings its members along as an anchor does", () => {
    const shown = new ExploreGraphWalk(graph).visibleElementIds(
      new Set(["cmp_hot_water", "pipeline_kettle"]),
    );
    expect(sorted(shown)).toEqual(
      sorted(["cmp_hot_water", "pipeline_kettle", "cmp_electric_kettle", graph.links[0]!.id]),
    );
  });

  it("stays hidden with a member alone", () => {
    expect(
      sorted(new ExploreGraphWalk(graph).visibleElementIds(new Set(["cmp_electric_kettle"]))),
    ).toEqual(["cmp_electric_kettle"]);
  });
});

describe("nodeIds", () => {
  it("lists the nodes in the order of the elements", () => {
    expect(new ExploreGraphWalk(teaShop).nodeIds()).toEqual([
      "business",
      "cup_of_tea",
      "cup",
      "tea",
      "hot_water",
      "water",
      "kettle",
      "power",
    ]);
  });
});

describe("inputs", () => {
  it("are never changed, and every result is a fresh copy", () => {
    const graph: ExploreGraph = {
      elements: [
        node("a", { anchorOfPipeline: "pipeline_a" }),
        { id: "pipeline_a", kind: "pipelineFrame" },
        node("m", { pipelineId: "pipeline_a" }),
        node("b"),
        { id: "note_1", kind: "commentary" },
      ],
      links: [needs("b", "a"), needs("a", "b"), link("flow", "m", "b")],
    };
    const visible = new Set(["a"]);
    const graphBefore = structuredClone(graph);
    const visibleBefore = new Set(visible);

    new ExploreGraphWalk(graph).neighboursOf("a", "dependencies").push("changed");
    new ExploreGraphWalk(graph).chainOf("a", "dependents").push("changed");
    new ExploreGraphWalk(graph).hiddenNeighbourCount(visible, "a", "dependencies");
    new ExploreGraphWalk(graph).hiddenChainCount(visible, "a", "dependents");
    new ExploreGraphWalk(graph).visibleNodeIds(visible).add("changed");
    new ExploreGraphWalk(graph).visibleElementIds(visible).add("changed");
    new ExploreGraphWalk(graph).nodeIds().push("changed");

    expect(graph).toEqual(graphBefore);
    expect(visible).toEqual(visibleBefore);
    expect(new ExploreGraphWalk(graph).neighboursOf("a", "dependencies")).toEqual(["b", "m"]);
    expect(new ExploreGraphWalk(graph).chainOf("a", "dependents")).toEqual(["b"]);
    expect(new ExploreGraphWalk(graph).nodeIds()).toEqual(["a", "m", "b"]);
    expect(sorted(new ExploreGraphWalk(graph).visibleNodeIds(visible))).toEqual(["a", "m"]);
  });
});
