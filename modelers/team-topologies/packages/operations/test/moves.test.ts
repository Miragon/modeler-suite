/**
 * Moves of a lane above or below another one (src/engine/moves.ts, batch-stacks.ts,
 * stack-order.ts, stack-drawing.ts): it goes into the stack of that lane from wherever it
 * stands, and the stack makes room for it as for a new one.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { parsed, TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batch, batchTests, move, remove, THREE, use } from "./lane-batches.js";
import { drawn, L1, L2, LANES, P, SERVES, teamsAt } from "./lane-fixtures.js";

const toService = { op: "set", id: "int_w", set: { mode: "x-as-a-service" } };
/** a fourth lane, narrower than the others, works with the platform from beside it, and is helped there */
const BESIDE = drawn(
  { ...LANES, p: P, l4: [880, 559, 240, 96], e: [1180, 547, 120, 120] },
  { p: SERVES, w: ["collaboration", 850, 607], e: ["facilitating", 1150, 607] },
);
/** the fourth lane stands below the platform */
const BELOW = drawn(
  { ...LANES, p: P, l4: [220, 712, 600, 96] },
  { p: SERVES, w: ["collaboration", 520, 687] },
);
/** two stacks, each over its own platform */
const TWO = drawn(
  {
    l1: L1,
    l2: L2,
    p1: [220, 426, 600, 110],
    l3: [220, 656, 600, 96],
    l4: [220, 782, 600, 96],
    p2: [220, 932, 600, 110],
  },
  { p1: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 520, 905] },
);
/** the fourth lane works with the third from beside it */
const PAIR = drawn(
  { ...LANES, p: P, l4: [880, 402, 240, 96] },
  { p: SERVES, w: ["collaboration", 850, 450] },
);
/** a lane longer than they are beside the third */
const LONGER = drawn({ ...LANES, p: P, l4: [880, 402, 800, 96] }, { p: SERVES });
const ASIDE = drawn({ ...LANES, p: P, e: [-500, 150, 120, 120] }, { p: SERVES });
/** one lane beside its platform, nothing over that */
const ALONE = drawn({ l1: L1, p: [880, 143, 600, 110] }, { w: ["collaboration", 850, 198] });
/** a wide one is drawn around a team */
const AROUND = drawn(
  { ...LANES, p: P, l4: [880, 480, 700, 200], e: [1400, 520, 120, 120] },
  { p: SERVES },
);

batchTests({
  "a lane beside the platform goes among those it serves, as wide as they are, with the team that helps it":
    {
      from: BESIDE,
      ops: [remove("int_w"), move(["l4"], "above", "l2")],
      teams: {
        e: [880, 264, 120, 120],
        l2: [220, 402, 600, 96],
        l3: [220, 528, 600, 96],
        l4: [220, 276, 600, 96],
        p: [220, 678, 600, 110],
      },
      reads: "p > l1 l2 l3 l4, e ~ l4",
      lines: [
        "team_p serves team_l4 too now, stacked over it",
        "moved team_l4 above team_l2",
        "moved team_l2 down with the lanes",
        "moved team_l3 down with the lanes",
        "moved team_p down with the lanes",
        "moved team_e up with the lanes",
        "re-seated int_e on team_l4 and team_e",
        "moved int_p with team_l3 and team_p",
      ],
    },
  "its work with the platform becomes a service, for which the triangle there stands": {
    from: BESIDE,
    ops: [move(["l4"], "below", "l3"), toService],
    teams: { e: [880, 516, 120, 120], l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, e ~ l4",
    lines: [
      "x-as-a-service interaction int_w: mode collaboration -> x-as-a-service",
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "moved team_l4 below team_l3",
      "moved team_p down with the lanes",
      "moved team_e up with the lanes",
      "re-seated int_e on team_l4 and team_e",
    ],
  },
  "so does that of a lane below the platform": {
    from: BELOW,
    ops: [move(["l4"], "below", "l3"), toService],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "x-as-a-service interaction int_w: mode collaboration -> x-as-a-service",
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "moved team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a connect after the move names the lane": {
    from: BESIDE,
    ops: [remove("int_w"), move(["l4"], "below", "l3"), use("p", "l4")],
    teams: { e: [880, 516, 120, 120], l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, e ~ l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "moved team_l4 below team_l3",
      "moved team_p down with the lanes",
      "moved team_e up with the lanes",
      "re-seated int_e on team_l4 and team_e",
    ],
  },
  "a lane goes from one platform to another": {
    from: TWO,
    ops: [move(["l1"], "below", "l3")],
    teams: { l1: [220, 782, 600, 96], l4: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p1 > l2, p2 > l1 l3 l4",
    lines: [
      "team_p2 serves team_l1 too now, stacked over it",
      "team_p1 no longer serves team_l1, stacked over it before",
      "moved team_l1 below team_l3",
      "moved team_l4 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved int_p2 with team_l4 and team_p2",
    ],
  },
  "the lowest one goes up, and leaves the triangle to the next": {
    from: TWO,
    ops: [move(["l4"], "below", "l2")],
    teams: { l3: [220, 782, 600, 96], l4: [220, 402, 600, 96], p1: [220, 552, 600, 110] },
    reads: "p1 > l1 l2 l4, p2 > l3",
    lines: [
      "re-seated int_p1 on team_l4, the lowest lane over team_p1 now",
      "re-seated int_p2 on team_l3, the lowest lane over team_p2 now",
      "team_p1 serves team_l4 too now, stacked over it",
      "team_p2 no longer serves team_l4, stacked over it before",
      "moved team_l4 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p1 down with the lanes",
    ],
  },
  "right above a platform": {
    from: TWO,
    ops: [move(["l1"], "above", "p2")],
    teams: { l1: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p1 > l2, p2 > l1 l3 l4",
    lines: [
      "re-seated int_p2 on team_l1, the lowest lane over team_p2 now",
      "team_p2 serves team_l1 too now, stacked over it",
      "team_p1 no longer serves team_l1, stacked over it before",
      "moved team_l1 above team_p2",
      "moved team_p2 down with the lanes",
    ],
  },
  "two go in the order they stood in": {
    from: TWO,
    ops: [remove("int_p1"), move(["l2", "l1"], "below", "l3")],
    teams: {
      l1: [220, 782, 600, 96],
      l2: [220, 908, 600, 96],
      l4: [220, 1034, 600, 96],
      p2: [220, 1184, 600, 110],
    },
    reads: "p2 > l1 l2 l3 l4",
    lines: [
      "team_p2 serves team_l1 and team_l2 too now, stacked over it",
      "team_p1 no longer serves team_l1 and team_l2, stacked over it before",
      "moved team_l1 below team_l3",
      "moved team_l2 below team_l3",
      "moved team_l4 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved int_p2 with team_l4 and team_p2",
    ],
  },
  "a new lane goes below one that moves": {
    from: TWO,
    ops: [move(["l1"], "below", "l3"), add("l5", { below: "team_l1" })],
    teams: {
      l1: [220, 782, 600, 96],
      l4: [220, 1034, 600, 96],
      l5: [220, 908, 600, 96],
      p2: [220, 1184, 600, 110],
    },
    reads: "p1 > l2, p2 > l1 l3 l4 l5",
    lines: [
      "team_p2 serves team_l1 and team_l5 too now, stacked over it",
      "team_p1 no longer serves team_l1, stacked over it before",
      "moved team_l1 below team_l3",
      "placed team_l5 below team_l1",
      "moved team_l4 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved int_p2 with team_l4 and team_p2",
    ],
  },
  "a lane goes below a new one": {
    from: TWO,
    ops: [add("l5", { below: "team_l3" }), move(["l1"], "below", "l5")],
    teams: {
      l1: [220, 908, 600, 96],
      l4: [220, 1034, 600, 96],
      l5: [220, 782, 600, 96],
      p2: [220, 1184, 600, 110],
    },
    reads: "p1 > l2, p2 > l1 l3 l4 l5",
    lines: [
      "team_p2 serves team_l1 and team_l5 too now, stacked over it",
      "team_p1 no longer serves team_l1, stacked over it before",
      "placed team_l5 below team_l3",
      "moved team_l1 below team_l5",
      "moved team_l4 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved int_p2 with team_l4 and team_p2",
    ],
  },
  "two lanes that worked side by side work one above the other": {
    from: PAIR,
    ops: [move(["l4"], "below", "l3")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, l3 - l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "moved team_l4 below team_l3",
      "moved team_p down with the lanes",
      "re-seated int_w on team_l3 and team_l4",
    ],
  },
  "of two moves of a lane the later one counts": {
    from: TWO,
    ops: [move(["l1"], "rightOf", "p1"), move(["l1"], "below", "l3")],
    teams: { l1: [220, 782, 600, 96], l4: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p1 > l2, p2 > l1 l3 l4",
    lines: [
      "team_p2 serves team_l1 too now, stacked over it",
      "team_p1 no longer serves team_l1, stacked over it before",
      "moved team_l1 below team_l3",
      "moved team_l4 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved int_p2 with team_l4 and team_p2",
    ],
  },
  "also where it is the one to the side": {
    from: TWO,
    ops: [move(["l1"], "below", "l3"), move(["l1"], "rightOf", "p1")],
    teams: { l1: [880, 433, 600, 96] },
    reads: "p1 > l2, p2 > l3 l4",
    lines: [
      "team_p1 no longer serves team_l1, stacked over it before",
      "moved team_l1 right of team_p1",
    ],
  },
  "a lane alone beside its platform goes over it": {
    from: ALONE,
    ops: [move(["l1"], "above", "p"), toService],
    teams: { l1: [880, -7, 600, 96] },
    reads: "p > l1",
    lines: [
      "x-as-a-service interaction int_w: mode collaboration -> x-as-a-service",
      "team_p serves team_l1 now",
      "moved team_l1 above team_p",
      "seated int_w on team_l1 and team_p",
    ],
  },
  "a platform goes with the lanes that a move takes out of the stack": {
    from: THREE,
    ops: [remove("int_p"), move(["p", "l3"], "leftOf", "l1")],
    teams: { l3: [-440, 68, 600, 96], p: [-440, 218, 600, 110] },
    reads: "",
    lines: [
      "team_p no longer serves team_l1, team_l2 and team_l3, stacked over it before",
      "moved team_p left of team_l1",
      "moved team_l3 left of team_l1",
    ],
  },
  "a platform goes with the lane over it, and serves it still": {
    from: THREE,
    ops: [move(["l3", "p"], "rightOf", "l1")],
    teams: { l3: [880, 68, 600, 96], p: [880, 218, 600, 110] },
    reads: "p > l3",
    lines: [
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "moved team_l3 right of team_l1",
      "moved team_p right of team_l1",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a lane beside the others is served by a platform that reaches it": {
    from: THREE,
    ops: [move(["l1"], "rightOf", "l3"), use("p", "l1")],
    teams: { l1: [880, 402, 600, 96], p: [220, 552, 1260, 110] },
    reads: "p > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "moved team_l1 right of team_l3",
      "widened team_p to reach team_l1",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "a lane that goes next to a team that is none leaves the stack closed": {
    from: ASIDE,
    ops: [move(["l2"], "below", "e")],
    teams: { l2: [-740, 324, 600, 96], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3",
    lines: [
      "team_p no longer serves team_l2, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved team_l2 below team_e",
    ],
  },
  "of two moves next to the platform the later one is the lower": {
    from: THREE,
    ops: [move(["l1"], "above", "p"), move(["l2"], "above", "p")],
    teams: { l1: [220, 276, 600, 96], l2: [220, 402, 600, 96], l3: [220, 150, 600, 96] },
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 up with the lanes",
      "moved team_l1 above team_p",
      "moved team_l2 above team_p",
    ],
  },
  "a lane goes next to one that moves on": {
    from: LONGER,
    ops: [move(["l4"], "below", "l1"), move(["l1"], "below", "l3")],
    teams: { l1: [220, 528, 600, 96], l4: [220, 150, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "moved team_l4 up with the lanes",
      "moved team_l1 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a longer lane takes the width of the stack": {
    from: LONGER,
    ops: [move(["l4"], "below", "l3")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "moved team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
});

test("a move sent again changes nothing, and a move back where the lane stood", async () => {
  for (const [from, there] of [
    [BESIDE, [remove("int_w"), move(["l4"], "above", "l2")]],
    [TWO, [move(["l1"], "below", "l3")]],
  ] as const) {
    const { text } = await TOPOLOGY.apply(from, there);
    assert.equal((await TOPOLOGY.apply(text, there.slice(-1))).unchanged, true);
  }
});

test("what is drawn in a lane goes with it, and keeps it as wide", async () => {
  const { text } = await TOPOLOGY.apply(AROUND, [move(["l4"], "below", "l3")]);
  const { l4, e, p } = teamsAt(text);
  assert.deepEqual(
    { l4, e, p },
    { l4: [220, 528, 700, 200], e: [740, 568, 120, 120], p: [220, 782, 600, 110] },
  );
});

test("a lane that is drawn around a team, or in one, does not leave it behind", async () => {
  const around = drawn({ l1: L1, l2: L2, s: [520, 286, 100, 70] });
  const inside = drawn(
    { l1: L1, l2: L2, p: [220, 426, 600, 110], l9: [520, 286, 100, 70] },
    { p: ["x-as-a-service", 520, 399] },
  );
  for (const [from, inner, ops] of [
    [around, "s", [move(["l2"], "below", "s")]],
    [inside, "l9", [move(["l2"], "rightOf", "p"), move(["l9"], "leftOf", "l2")]],
  ] as const) {
    const { code, message } = await TOPOLOGY.refusal(from, ops);
    assert.equal(code, "grouping");
    assert.ok(message.startsWith(`op 0 (move): team_l2 is drawn around team_${inner}, `), message);
  }
});

test("the interaction that the triangle stands for is said to be gone, its label with the triangle", async () => {
  const ops = [
    move(["l4"], "below", "l3"),
    { ...toService, set: { mode: "x-as-a-service", label: "Runs on" } },
  ];
  const { report, text } = await TOPOLOGY.apply(BESIDE, ops);
  assert.deepEqual(report.removed, ["x-as-a-service interaction int_w, which int_p stands for"]);
  assert.equal(parsed(text).interactions.find(({ id }) => id === "int_p")?.label, "Runs on");
});

test("a platform that is to serve a lane beside or below it: the refusal offers its move into the stack", async () => {
  const cases: readonly (readonly [string, Ops, string, string?])[] = [
    [ALONE, [toService], "l1", "p > l1"],
    [BESIDE, [toService], "l4"],
    [BELOW, [toService], "l4"],
    [BESIDE, [remove("int_w"), use("p", "l4")], "l4"],
    [BELOW, [remove("int_w"), use("p", "l4")], "l4"],
    [THREE, [add("l5", { rightOf: "team_p" }), use("p", "l5")], "l5"],
  ];
  for (const [from, ops, lane, alone] of cases) {
    const { message, details } = await TOPOLOGY.refusal(from, ops);
    const hint = alone ? { above: "team_p" } : { below: "team_l3" };
    const send = { op: "move", ids: [`team_${lane}`], ...hint };
    assert.deepEqual(details?.send, send, message);
    const { reads } = await batch(from, [...ops.slice(0, -1), send, ops.at(-1)!]);
    assert.equal(reads.split(", ")[0], alone ?? `p > l1 l2 l3 ${lane}`);
  }
});

test("a platform does not serve a lane that a move takes to another stack", async () => {
  const ops = [move(["l1"], "below", "l3"), use("p1", "l1")];
  for (const batch of [ops, ops.toReversed()])
    assert.equal((await TOPOLOGY.refusal(TWO, batch)).code, "direction");
});

test("no lane of another stack is offered to a platform", async () => {
  const { message, details } = await TOPOLOGY.refusal(TWO, [use("p1", "l3")]);
  assert.equal(details?.send, undefined);
  assert.equal(
    message,
    "op 0 (connect): the platform team_p1 sits above team_l3, so the x-as-a-service would read as team_l3 " +
      "providing to a platform; a platform provides from below the team it serves; leave this connect out",
  );
});
