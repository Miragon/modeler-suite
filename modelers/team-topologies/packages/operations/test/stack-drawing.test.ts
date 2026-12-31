/** What a batch draws of the stacks of lanes: the grid that a new lane takes from those that stand. */
import assert from "node:assert/strict";
import { test } from "vitest";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batchTests, remove, use } from "./lane-batches.js";
import { drawn, L1, LANES, withFlow } from "./lane-fixtures.js";

batchTests({
  "a new lane ends further out where as many lanes end there": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 700, 96],
        l3: [220, 402, 700.4, 96],
        l4: [220, 528, 600, 96],
        p: [220, 678, 600, 110],
      },
      { p: ["x-as-a-service", 520, 651] },
    ),
    ops: [add("l5")],
    teams: { l5: [220, 654, 700, 96], p: [220, 804, 600, 110] },
    reads: "p > l1 l2 l3 l4 l5",
    lines: [
      "re-seated int_p on team_l5, the lowest lane over team_p now",
      "team_p serves team_l5 too now, stacked over it",
      "placed team_l5 below team_l4",
      "moved team_p down with the lanes",
    ],
  },
  "the first lane of a stack is as wide as the one lane of another": {
    from: drawn(
      { l1: [220, 150, 500, 96], p1: [220, 300, 500, 110], p2: [1000, 300, 500, 110] },
      { p1: ["x-as-a-service", 470, 273] },
    ),
    ops: [add("l2"), use("p2", "l2")],
    teams: { l2: [1000, 150, 500, 96] },
    reads: "p1 > l1, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "placed team_l2 in a stack of its own",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "a new lane reaches over all of a stack where no lane does": {
    from: drawn({ l1: L1, l2: [235, 276, 700, 96] }),
    ops: [add("l3")],
    teams: { l3: [220, 402, 700, 96] },
    reads: "",
    lines: ["placed team_l3 below team_l2"],
  },
  "the first lane over a platform stands right above it where the flow over it goes": {
    from: withFlow(drawn({ p: [220, 276, 600, 110], l1: [220, 476, 600, 96] }), [220, 40, 600, 56]),
    ops: [remove("flow_f"), add("l5"), use("p", "l5")],
    teams: { l5: [220, 126, 600, 96] },
    reads: "p > l5",
    lines: [
      "x-as-a-service interaction int_p_l5: team_p provides to team_l5",
      "placed team_l5 in a stack of its own",
      "seated int_p_l5 on team_l5 and team_p",
    ],
  },
  "a platform that comes up to its lane stands on a whole number": {
    from: drawn({ l1: [220, 150, 600, 96.6], p: [220, 400, 600, 110] }),
    ops: [use("p", "l1")],
    teams: { p: [220, 301, 600, 110] },
    reads: "p > l1",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "moved team_p up with the lanes",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "what stands under two platforms that come up goes along once": {
    from: drawn(
      { ...LANES, p: [260, 702, 240, 90], p2: [540, 702, 240, 90], s: [450, 866, 170, 150] },
      {},
    ),
    ops: [use("p", "l3"), use("p2", "l3")],
    teams: {
      l3: [220, 462, 600, 96],
      p: [260, 612, 240, 90],
      p2: [540, 612, 240, 90],
      s: [450, 776, 170, 150],
    },
    reads: "p > l3, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "moved team_l3 down with the lanes",
      "moved team_p up with the lanes",
      "moved team_p2 up with the lanes",
      "moved team_s up with the lanes",
      "team_p serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "team_p2 serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l3 on team_l3 and team_p",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
});

test("a new platform does not come between a lane and the one that serves it from far below", async () => {
  const from = drawn(
    { l1: L1, p: [220, 500, 600, 110] },
    { p: ["x-as-a-service", 520, 279] },
  ).replace('"height": 78', '"height": 266');
  const { message } = await TOPOLOGY.refusal(from, [add("p3"), use("p3", "l1")]);
  assert.equal(
    message,
    "op 1 (connect): team_p stands under the lanes, which leaves team_p3 no room beside it there; a person makes team_p narrower in the Team Topology modeler, or team_p3 serves lanes of its own",
  );
});
