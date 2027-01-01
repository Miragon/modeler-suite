/**
 * What a redraw in lanes keeps over, in and below the row of platforms
 * (src/engine/redrawn-rows.ts): drawings off the grid, and where their teams stand on it.
 */
import { redrawTests } from "./lane-batches.js";
import { drawn, L1, L2, LANES, P, SERVES } from "./lane-fixtures.js";

redrawTests({
  "one that goes on below the next of the row is in that, with a lower triangle": {
    from: drawn(
      { l1: [220, 150, 860, 96], p: [220, 454, 860, 110], p2: [880, 300, 200, 110] },
      { a: ["x-as-a-service", 980, 273], b: ["x-as-a-service", 765, 350, [88, 232]] },
    ),
    teams: { l1: [220, 150, 1120, 96], p2: [1140, 300, 200, 110], p: [220, 300, 860, 110] },
    lines: [
      "widened team_l1 to the lanes' width",
      "redrew team_p below the stream-aligned teams",
      "redrew team_p2 below the stream-aligned teams",
      "re-seated int_a on team_l1 and team_p2",
      "resized int_b to the gap between team_l1 and team_p",
    ],
  },
  "a platform that works with no lane stays below the first": {
    from: drawn({ ...LANES, p: P, p2: [300, 700, 380, 130] }, { p: SERVES }),
    teams: {
      p2: [220, 716, 380, 130],
    },
    lines: ["redrew team_p2 below team_p"],
  },
  "so does one that works with that alone, with the teams beside it": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], p2: [260, 470, 380, 130], e: [80, 480, 120, 120] },
      { p: ["collaboration", 450, 440], e: ["facilitating", 230, 540] },
    ),
    teams: {
      e: [40, 469, 120, 120],
      p2: [220, 464, 380, 130],
    },
    lines: [
      "redrew team_p2 below team_p",
      "redrew team_e left of the stream-aligned teams",
      "re-seated int_e on team_e and team_p2",
      "re-seated int_p on team_p and team_p2",
    ],
  },
  "two of them stand one below the other": {
    from: drawn({
      l1: L1,
      p: [220, 300, 600, 110],
      p2: [240, 480, 380, 110],
      p3: [240, 640, 380, 110],
    }),
    teams: {
      p2: [220, 464, 380, 110],
      p3: [220, 628, 380, 110],
    },
    lines: ["redrew team_p2 below team_p", "redrew team_p3 below team_p2"],
  },
  "two that stood level stay side by side": {
    from: drawn({
      l1: L1,
      p: [220, 300, 600, 110],
      p2: [220, 480, 280, 110],
      p3: [540, 480, 280, 110],
    }),
    teams: {
      p2: [220, 464, 280, 110],
      p3: [560, 464, 280, 110],
    },
    lines: ["redrew team_p2 below team_p", "redrew team_p3 below team_p"],
  },
  "one below a further platform stays below that": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 860, 96],
        p: [220, 426, 600, 110],
        p2: [880, 426, 200, 110],
        p3: [900, 600, 180, 110],
      },
      { p2: ["x-as-a-service", 980, 399] },
    ),
    teams: {
      p3: [880, 590, 180, 110],
    },
    lines: ["redrew team_p3 below team_p2"],
  },
  "a lane that works with the platform over it stays below that, with those under it": {
    from: drawn(
      {
        l1: L1,
        p: [220, 300, 600, 110],
        l2: [240, 480, 560, 96],
        l3: [240, 620, 560, 96],
        p2: [240, 760, 300, 110],
      },
      {
        p: ["x-as-a-service", 520, 273],
        w: ["collaboration", 520, 445],
        l: ["collaboration", 520, 598],
      },
    ),
    teams: {
      l2: [220, 464, 600, 96],
      l3: [220, 590, 600, 96],
      p2: [220, 740, 300, 110],
    },
    lines: [
      "redrew team_l2 below team_p",
      "widened team_l2 to the lanes' width",
      "redrew team_l3 below team_l2",
      "widened team_l3 to the lanes' width",
      "redrew team_p2 below team_l3",
      "re-seated int_l on team_l2 and team_l3",
      "re-seated int_w on team_p and team_l2",
    ],
  },
  "the only lane at a platform goes over it, but for one that another serves from below": {
    from: drawn(
      {
        l1: [220, 500, 600, 96],
        l2: [220, 640, 600, 96],
        p: [240, 320, 560, 110],
        e: [80, 490, 120, 120],
      },
      {
        w: ["collaboration", 520, 465],
        l: ["x-as-a-service", 520, 618],
        e: ["facilitating", 210, 548],
      },
    ),
    teams: {
      e: [40, 472, 120, 120],
      l1: [220, 484, 600, 96],
      l2: [220, 610, 600, 96],
      p: [220, 320, 600, 110],
    },
    lines: [
      "redrew team_p above the stream-aligned teams",
      "widened team_p to the lanes' width",
      "redrew team_l1 below team_p",
      "redrew team_l2 below team_l1",
      "redrew team_e left of the stream-aligned teams",
      "re-seated int_e on team_e and team_l1",
      "re-seated int_l on team_l1 and team_l2",
      "re-seated int_w on team_p and team_l1",
    ],
  },
  "a platform that stands past the end of a lane is under all lanes where it is the only one": {
    from: drawn(
      { l1: L1, l2: [220, 276, 860, 96], p: [880, 426, 200, 110] },
      { p: ["collaboration", 980, 399] },
    ),
    teams: {
      l1: [220, 150, 860, 96],
      p: [220, 426, 860, 110],
    },
    lines: [
      "widened team_l1 to the lanes' width",
      "redrew team_p below the stream-aligned teams",
      "widened team_p to the lanes' width",
      "re-seated int_p on team_l2 and team_p",
    ],
  },
  "a lane that works with the platform over it stays below that, alone too": {
    from: drawn(
      { l1: [220, 200, 600, 96], p: [220, 36, 600, 110] },
      { p: ["collaboration", 520, 173] },
    ),
    teams: {},
    lines: [],
  },
  "so it does with another lane over the platform": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], l2: [230, 470, 600, 96] },
      { p: ["collaboration", 520, 273], l: ["collaboration", 520, 440] },
    ),
    teams: {
      l2: [220, 464, 600, 96],
    },
    lines: ["redrew team_l2 below team_p", "re-seated int_l on team_p and team_l2"],
  },
  "a lane below its platform takes the one that serves it along": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], l2: [220, 470, 600, 96], l3: [230, 600, 600, 96] },
      {
        a: ["x-as-a-service", 520, 273],
        b: ["collaboration", 520, 440],
        c: ["x-as-a-service", 520, 583],
      },
    ),
    teams: {
      l2: [220, 464, 600, 96],
      l3: [220, 590, 600, 96],
    },
    lines: [
      "redrew team_l2 below team_p",
      "redrew team_l3 below team_l2",
      "re-seated int_b on team_p and team_l2",
      "re-seated int_c on team_l2 and team_l3",
    ],
  },
  "three platforms that work with nobody, one below the other": {
    from: drawn({
      l1: L1,
      p: [220, 300, 600, 110],
      p2: [211, 500, 380, 110],
      p3: [210, 690, 830, 110],
    }),
    teams: {
      p2: [220, 464, 380, 110],
      p3: [220, 628, 830, 110],
    },
    lines: ["redrew team_p2 below team_p", "redrew team_p3 below team_p2"],
  },
  "a platform that works with nobody leaves its place to a lane below the row": {
    from: drawn(
      {
        l1: [220, 150, 1040, 96],
        p: [220, 300, 830, 110],
        p2: [1320, 137, 380, 110],
        p3: [1100, 470, 380, 110],
        l2: [220, 480, 600, 96],
      },
      { a: ["x-as-a-service", 520, 273], b: ["collaboration", 520, 445] },
    ),
    teams: {
      l2: [220, 464, 1040, 96],
      p2: [1110, 300, 380, 110],
      p3: [1320, 464, 380, 110],
    },
    lines: [
      "redrew team_p2 below the stream-aligned teams",
      "redrew team_l2 below team_p",
      "widened team_l2 to the lanes' width",
      "redrew team_p3 below team_p2",
      "re-seated int_a on team_l1 and team_p",
      "re-seated int_b on team_p and team_l2",
    ],
  },
  "one below a further platform, which a team beside a lane runs on": {
    from: drawn(
      {
        l1: [222, 150, 830, 96],
        l2: L2,
        p: [880, 306, 380, 110],
        p2: [230, 830, 830, 110],
        s: [1112, 135, 170, 100],
      },
      { a: ["collaboration", 970, 276], s: ["x-as-a-service", 1190, 270] },
    ),
    teams: {
      l1: [220, 150, 1040, 96],
      p: [880, 300, 610, 110],
      p2: [880, 464, 830, 110],
      s: [1320, 148, 170, 100],
    },
    lines: [
      "redrew team_l1 as lane 1",
      "widened team_l1 over team_p",
      "redrew team_p below team_l1",
      "widened team_p under team_s",
      "redrew team_p2 below team_p",
      "redrew team_s right of the stream-aligned teams",
      "re-seated int_a on team_l1 and team_p",
      "re-seated int_s on team_s and team_p",
    ],
  },
  "the only platform goes under all lanes, wherever it stands": {
    from: drawn(
      { l1: [220, 150, 1040, 96], p: [880, 300, 380, 130], l2: [220, 464, 600, 96] },
      { p: ["x-as-a-service", 1070, 273] },
    ),
    teams: {
      l1: [220, 336, 1040, 96],
      l2: [220, 150, 1040, 96],
      p: [220, 486, 1040, 130],
    },
    lines: [
      "redrew team_l2 as lane 1",
      "widened team_l2 to the lanes' width",
      "redrew team_l1 as lane 2, a gap below the lanes no platform serves",
      "redrew team_p below the stream-aligned teams",
      "widened team_p to the lanes' width",
      "re-seated int_p on team_l1 and team_p",
    ],
  },
  "a lane below two platforms, with a team between them": {
    from: drawn(
      {
        l1: [224, 150, 1040, 96],
        l2: [226, 658, 600, 96],
        p: [212, 330, 830, 110],
        p2: [210, 494, 380, 110],
        s: [650, 468, 170, 150],
      },
      {
        i1: ["x-as-a-service", 735, 638],
        i3: ["collaboration", 408, 631],
        i4: ["collaboration", 620, 549],
      },
    ),
    teams: {
      l2: [224, 628, 1040, 96],
      p: [224, 300, 1040, 110],
      p2: [224, 464, 380, 110],
      s: [664, 444, 170, 150],
    },
    lines: [
      "redrew team_p below the stream-aligned teams",
      "widened team_p to the lanes' width",
      "redrew team_p2 below team_p",
      "redrew team_l2 below team_p2",
      "widened team_l2 to the lanes' width",
      "redrew team_s below the stream-aligned teams",
      "re-seated int_i1 on team_s and team_l2",
      "re-seated int_i3 on team_p2 and team_l2",
      "re-seated int_i4 on team_p2 and team_s",
    ],
  },
  "the lane over one that works with the platform stays over the row": {
    from: drawn(
      { l1: [225, 150, 600, 96], l2: [220, 276, 1040, 96], p: [888, 112, 380, 110] },
      { i3: ["collaboration", 1074, 249] },
    ),
    teams: {
      l1: [220, 150, 1040, 96],
      l2: [220, 464, 1040, 96],
      p: [220, 300, 1040, 110],
    },
    lines: [
      "redrew team_l1 as lane 1",
      "widened team_l1 to the lanes' width",
      "redrew team_p below the stream-aligned teams",
      "widened team_p to the lanes' width",
      "redrew team_l2 below team_p",
      "re-seated int_i3 on team_p and team_l2",
    ],
  },
  "a lane between a platform that it works with and one that serves it": {
    from: drawn(
      { l1: [228, 150, 600, 96], p2: [229, 300, 600, 110], p: [444, -14, 380, 110] },
      { i1: ["x-as-a-service", 529, 273], i2: ["collaboration", 634, 123] },
    ),
    teams: {
      p: [228, -14, 600, 110],
      p2: [228, 300, 600, 110],
    },
    lines: [
      "redrew team_p above the stream-aligned teams",
      "widened team_p to the lanes' width",
      "redrew team_p2 below team_l1",
      "re-seated int_i1 on team_l1 and team_p2",
      "re-seated int_i2 on team_p and team_l1",
    ],
  },
  "and with others between the two, of which the last is served": {
    from: drawn(
      {
        p: [864, -14, 380, 110],
        l1: [214, 150, 1040, 96],
        l2: [213, 276, 1040, 96],
        l3: [220, 642, 600, 96],
        p2: [213, 792, 380, 110],
      },
      {
        a: ["collaboration", 1054, 123],
        b: ["x-as-a-service", 734, 261],
        c: ["x-as-a-service", 407, 765],
      },
    ),
    teams: {
      l1: [213, 150, 1040, 96],
      l3: [213, 462, 1040, 96],
      p: [213, -14, 1040, 110],
      p2: [213, 612, 380, 110],
    },
    lines: [
      "redrew team_p above the stream-aligned teams",
      "widened team_p to the lanes' width",
      "redrew team_l1 below team_p",
      "redrew team_l3 below team_l2",
      "widened team_l3 to the lanes' width",
      "redrew team_p2 below team_l3",
      "re-seated int_a on team_p and team_l1",
      "re-seated int_b on team_l1 and team_l2",
      "re-seated int_c on team_l3 and team_p2",
    ],
  },
});
