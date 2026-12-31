/** The lines of what a batch did to the lanes (src/engine/lane-log.ts): none for a team that is where it was. */
import { add, batchTests, move, remove } from "./lane-batches.js";
import { drawn, L1, L2, L3, P, SERVES } from "./lane-fixtures.js";

batchTests({
  "a team works with two lanes that change places": {
    from: drawn(
      { l1: L1, l2: L2, s: [880, 150, 170, 222] },
      { s1: ["collaboration", 850, 198], s2: ["collaboration", 850, 324] },
    ),
    ops: [move(["l2"], "above", "l1")],
    teams: { l1: L2, l2: L1 },
    reads: "l1 - s, l2 - s",
    lines: [
      "moved team_l2 above team_l1",
      "moved team_l1 down with the lanes",
      "re-seated int_s1 on team_l1 and team_s",
      "re-seated int_s2 on team_l2 and team_s",
    ],
  },
  "a team whose lane went gives way to the side for the one that comes up": {
    from: drawn(
      { l1: L1, l2: L2, l3: L3, p: P, s1: [880, 249, 170, 150], s2: [880, 409, 170, 82] },
      { p: SERVES, s1: ["collaboration", 850, 324], s2: ["collaboration", 850, 450] },
    ),
    ops: [remove("team_l2")],
    teams: {
      l3: L2,
      p: [220, 426, 600, 110],
      s1: [1110, 249, 170, 150],
      s2: [880, 283, 170, 82],
    },
    reads: "p > l1 l3, l3 - s2",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_s2 up with the lanes",
      "moved team_s1 right with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved int_s2 with team_l3 and team_s2",
    ],
  },
  "on the left it goes further left": {
    from: drawn(
      { l1: L1, l2: L2, l3: L3, p: P, e1: [40, 264, 120, 120], e2: [40, 402, 120, 120] },
      { p: SERVES, e1: ["facilitating", 190, 324], e2: ["facilitating", 190, 450] },
    ),
    ops: [remove("team_l2")],
    teams: {
      e1: [-140, 264, 120, 120],
      e2: [40, 276, 120, 120],
      l3: L2,
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l3, e2 ~ l3",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_e2 up with the lanes",
      "moved team_e1 left with the lanes",
      "moved int_e2 with team_e2 and team_l3",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a team whose lane went makes way at the same height for a longer one that comes up": {
    from: drawn(
      {
        l1: [220, 150, 610, 96],
        l2: [220, 276, 610, 96],
        l3: L3,
        l4: [220, 528, 610, 96],
        s: [880, 375, 170, 150],
      },
      { s: ["collaboration", 850, 450] },
    ),
    ops: [remove("team_l3")],
    teams: { l4: [220, 402, 610, 96], s: [890, 375, 170, 150] },
    reads: "",
    lines: ["moved team_l4 up with the lanes", "moved team_s right with the lanes"],
  },
  "teams under the platform, and those that work with them": {
    from: drawn(
      {
        ...{ l1: L1, l2: L2, l3: L3, p: P },
        s1: [220, 716, 170, 150],
        s2: [650, 716, 170, 150],
        e1: [40, 731, 120, 120],
        e2: [880, 731, 120, 120],
      },
      { p: SERVES, e1: ["facilitating", 190, 791], e2: ["facilitating", 850, 791] },
    ),
    ops: [add("l4")],
    teams: {
      e1: [40, 857, 120, 120],
      e2: [880, 857, 120, 120],
      l4: [220, 528, 600, 96],
      p: [220, 678, 600, 110],
      s1: [220, 842, 170, 150],
      s2: [650, 842, 170, 150],
    },
    reads: "p > l1 l2 l3 l4, e1 ~ s1, e2 ~ s2",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
      "moved team_s1 down with the lanes",
      "moved team_s2 down with the lanes",
      "moved team_e2 down with the lanes",
      "moved team_e1 down with the lanes",
      "moved int_e1 with team_e1 and team_s1",
      "moved int_e2 with team_s2 and team_e2",
    ],
  },
});
