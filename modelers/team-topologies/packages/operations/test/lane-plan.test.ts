/**
 * Where a redraw in lanes puts the teams at them (src/engine/lane-plan.ts): drawings off the grid
 * with a further platform, a team over the end of one, a team with two relations and those that
 * work with a team at the lanes. A batch puts each there too (further-platforms.test.ts,
 * over-platforms.test.ts, hub-teams.test.ts, side-mates.test.ts).
 */
import { redrawRefusalTests, redrawTests } from "./lane-batches.js";
import { drawn, L1, L2 } from "./lane-fixtures.js";

redrawTests({
  "a team beside the lanes over a further platform stays before the one over its end": {
    from: drawn(
      {
        l1: [220, 150, 860, 96],
        l2: L2,
        p: [220, 426, 600, 110],
        p2: [880, 300, 660, 110],
        s: [1140, 123, 170, 150],
        s2: [1370, 123, 170, 150],
      },
      {
        a: ["x-as-a-service", 980, 273],
        b: ["x-as-a-service", 520, 399],
        c: ["collaboration", 1110, 198],
        d: ["x-as-a-service", 1455, 287],
      },
    ),
    teams: {},
    lines: [],
  },
  "a lane below the platform ends before a further one that reaches down to it": {
    from: drawn(
      {
        l1: [220, 150, 1040, 96],
        p: [220, 300, 600, 110],
        p2: [894, 305, 380, 195],
        l2: [220, 464, 600, 96],
      },
      {
        a: ["x-as-a-service", 520, 273],
        b: ["x-as-a-service", 1080, 275],
        c: ["collaboration", 520, 437],
      },
    ),
    teams: { p2: [880, 300, 380, 195] },
    lines: [
      "redrew team_p2 below the stream-aligned teams",
      "re-seated int_b on team_l1 and team_p2",
    ],
  },
  "a further platform stands under the lowest of its lanes, which end over it": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 290, 860, 96],
        l3: [220, 430, 860, 96],
        p: [220, 590, 600, 110],
        p2: [900, 590, 200, 110],
      },
      { p: ["x-as-a-service", 520, 558], p2: ["x-as-a-service", 1000, 558] },
    ),
    teams: {
      l2: [220, 276, 860, 96],
      l3: [220, 402, 860, 96],
      p: [220, 552, 600, 110],
      p2: [880, 552, 200, 110],
    },
    lines: [
      "redrew team_l2 as lane 2",
      "redrew team_l3 as lane 3",
      "redrew team_p below the stream-aligned teams",
      "redrew team_p2 below team_l3",
      "re-seated int_p on team_l3 and team_p",
      "re-seated int_p2 on team_l3 and team_p2",
    ],
  },
  "a lane that has a team of its own over such a platform ends over both": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 290, 1200, 96],
        l3: [220, 430, 860, 96],
        p: [220, 580, 600, 110],
        p2: [900, 580, 200, 110],
        s: [1300, 440, 170, 150],
      },
      {
        p: ["x-as-a-service", 520, 553],
        p2: ["x-as-a-service", 1000, 553],
        s: ["x-as-a-service", 1360, 413],
      },
    ),
    teams: {
      l2: [220, 276, 1200, 96],
      l3: [220, 402, 860, 96],
      p: [220, 552, 600, 110],
      p2: [880, 552, 200, 110],
      s: [1140, 426, 170, 150],
    },
    lines: [
      "redrew team_l2 as lane 2",
      "redrew team_l3 as lane 3",
      "redrew team_p below the stream-aligned teams",
      "redrew team_s below team_l2",
      "redrew team_p2 below team_l3",
      "re-seated int_p on team_l3 and team_p",
      "re-seated int_p2 on team_l3 and team_p2",
      "re-seated int_s on team_l2 and team_s",
    ],
  },
  "a team over the end of a platform stands right of the lowest lane, the platform ends under it": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 440, 800, 110], s: [840, 230, 170, 150] },
      { p: ["x-as-a-service", 520, 406], s: ["x-as-a-service", 925, 410] },
    ),
    teams: {
      p: [220, 426, 830, 110],
      s: [880, 249, 170, 150],
    },
    lines: [
      "redrew team_p below the stream-aligned teams",
      "widened team_p under team_s",
      "redrew team_s right of the stream-aligned teams",
      "re-seated int_p on team_l2 and team_p",
      "re-seated int_s on team_s and team_p",
    ],
  },
  "it goes past one that works with that lane, and the teams beside the platform go with its end": {
    from: drawn(
      {
        l1: L1,
        p: [220, 310, 1000, 110],
        s: [1040, 100, 170, 150],
        s2: [860, 110, 170, 150],
        s3: [1260, 300, 170, 150],
      },
      {
        p: ["x-as-a-service", 520, 278],
        s: ["x-as-a-service", 1125, 280],
        s2: ["collaboration", 840, 198],
        s3: ["collaboration", 1240, 370],
      },
    ),
    teams: {
      p: [220, 300, 1060, 110],
      s: [1110, 123, 170, 150],
      s2: [880, 123, 170, 150],
      s3: [1340, 280, 170, 150],
    },
    lines: [
      "redrew team_p below the stream-aligned teams",
      "widened team_p under team_s",
      "redrew team_s right of the stream-aligned teams",
      "redrew team_s2 right of the stream-aligned teams",
      "redrew team_s3 right of the stream-aligned teams",
      "re-seated int_p on team_l1 and team_p",
      "re-seated int_s on team_s and team_p",
      "re-seated int_s2 on team_l1 and team_s2",
      "re-seated int_s3 on team_p and team_s3",
    ],
  },
  "a team over the end of a further platform goes with that, the lanes end before it": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 290, 850, 96],
        p: [220, 440, 600, 110],
        p2: [900, 440, 440, 110],
        s: [1160, 260, 170, 150],
      },
      {
        p: ["x-as-a-service", 520, 413],
        p2: ["x-as-a-service", 1000, 413],
        s: ["x-as-a-service", 1245, 425],
      },
    ),
    teams: {
      l2: [220, 276, 860, 96],
      p: [220, 426, 600, 110],
      p2: [880, 426, 440, 110],
      s: [1140, 249, 170, 150],
    },
    lines: [
      "redrew team_l2 as lane 2",
      "widened team_l2 over team_p2",
      "redrew team_p below the stream-aligned teams",
      "redrew team_p2 below team_l2",
      "redrew team_s right of the stream-aligned teams",
      "re-seated int_p on team_l2 and team_p",
      "re-seated int_p2 on team_l2 and team_p2",
      "re-seated int_s on team_s and team_p2",
    ],
  },
  "a team over the end of a lower platform stands right of the upper one": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], p2: [220, 470, 800, 130], s: [850, 290, 170, 150] },
      { s: ["x-as-a-service", 935, 455] },
    ),
    teams: {
      p2: [220, 464, 830, 130],
      s: [880, 280, 170, 150],
    },
    lines: [
      "redrew team_p2 below team_p",
      "widened team_p2 under team_s",
      "redrew team_s right of the stream-aligned teams",
      "re-seated int_s on team_s and team_p2",
    ],
  },
  "a team under a lane works with the lane below it": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: [220, 290, 600, 96],
        p: [220, 440, 600, 110],
        s: [880, 310, 170, 150],
      },
      {
        p: ["x-as-a-service", 520, 413],
        s: ["x-as-a-service", 965, 278],
        w: ["collaboration", 850, 348],
      },
    ),
    teams: {
      l2: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
      s: [880, 300, 170, 150],
    },
    lines: [
      "redrew team_l2 as lane 2",
      "redrew team_p below the stream-aligned teams",
      "redrew team_s below team_l1",
      "re-seated int_p on team_l2 and team_p",
      "re-seated int_s on team_l1 and team_s",
      "re-seated int_w on team_l2 and team_s",
    ],
  },
  "a team between a lane and the platform is as high as the room, for which a lane below goes down":
    {
      from: drawn(
        {
          l1: [220, 150, 830, 96],
          l2: [220, 290, 600, 96],
          p: [220, 460, 830, 110],
          s: [880, 310, 170, 100],
        },
        {
          p: ["x-as-a-service", 520, 423],
          s: ["x-as-a-service", 965, 278],
          r: ["x-as-a-service", 965, 435],
        },
      ),
      teams: {
        l2: [220, 306, 600, 96],
        p: [220, 456, 830, 110],
        s: [880, 300, 170, 102],
      },
      lines: [
        "redrew team_l2 as lane 2",
        "redrew team_p below the stream-aligned teams",
        "redrew team_s below team_l1",
        "resized team_s to the teams it works with",
        "re-seated int_p on team_l2 and team_p",
        "re-seated int_r on team_s and team_p",
        "re-seated int_s on team_l1 and team_s",
      ],
    },
  "the platform goes down for it where that lane is the lowest": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [240, 440, 830, 110], s: [880, 290, 170, 100] },
      { s: ["x-as-a-service", 965, 268], r: ["x-as-a-service", 965, 415] },
    ),
    teams: {
      p: [220, 454, 830, 110],
      s: [880, 300, 170, 100],
    },
    lines: [
      "redrew team_p below the stream-aligned teams",
      "redrew team_s below team_l1",
      "re-seated int_r on team_s and team_p",
      "re-seated int_s on team_l1 and team_s",
    ],
  },
  "two lanes below it are room enough": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: [220, 280, 600, 96],
        l3: [220, 410, 600, 96],
        p: [220, 560, 830, 110],
        s: [880, 310, 170, 200],
      },
      {
        p: ["x-as-a-service", 520, 533],
        s: ["x-as-a-service", 965, 278],
        r: ["x-as-a-service", 965, 535],
      },
    ),
    teams: {
      l2: [220, 276, 600, 96],
      l3: [220, 402, 600, 96],
      p: [220, 552, 830, 110],
      s: [880, 300, 170, 198],
    },
    lines: [
      "redrew team_l2 as lane 2",
      "redrew team_l3 as lane 3",
      "redrew team_p below the stream-aligned teams",
      "redrew team_s below team_l1",
      "resized team_s to the teams it works with",
      "re-seated int_p on team_l3 and team_p",
      "re-seated int_r on team_s and team_p",
      "re-seated int_s on team_l1 and team_s",
    ],
  },
  "a team that works with the platform and serves the lowest lane stands between the two": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [220, 310, 600, 110], s: [880, 290, 170, 150] },
      { s: ["x-as-a-service", 965, 268], w: ["collaboration", 850, 365] },
    ),
    teams: {
      p: [220, 300, 600, 110],
      s: [880, 300, 170, 150],
    },
    lines: [
      "redrew team_p below the stream-aligned teams",
      "redrew team_s below team_l1",
      "re-seated int_s on team_l1 and team_s",
      "re-seated int_w on team_p and team_s",
    ],
  },
  "one that a team works with takes that along, level with it as before": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 290, 600, 96],
        e: [60, 280, 120, 120],
        e2: [-140, 270, 120, 120],
        s: [-390, 260, 170, 150],
      },
      {
        e: ["facilitating", 200, 338],
        e2: ["facilitating", 20, 335],
        s: ["collaboration", -180, 330],
      },
    ),
    teams: {
      e: [40, 264, 120, 120],
      e2: [-140, 254, 120, 120],
      l2: [220, 276, 600, 96],
      s: [-370, 244, 170, 150],
    },
    lines: [
      "redrew team_l2 as lane 2",
      "redrew team_e left of the stream-aligned teams",
      "redrew team_e2 left of the stream-aligned teams",
      "redrew team_s left of the stream-aligned teams",
      "re-seated int_e on team_e and team_l2",
      "re-seated int_e2 on team_e2 and team_e",
      "re-seated int_s on team_s and team_e2",
    ],
  },
  "those that stood above and below it do so again": {
    from: drawn(
      { l1: L1, l2: L2, s: [880, 249, 170, 150], e: [900, 70, 120, 120], e2: [900, 460, 120, 120] },
      {
        s: ["collaboration", 850, 324],
        e: ["facilitating", 960, 220],
        e2: ["facilitating", 960, 430],
      },
    ),
    teams: {
      e: [900, 75, 120, 120],
      e2: [900, 453, 120, 120],
    },
    lines: [
      "redrew team_e right of the stream-aligned teams",
      "redrew team_e2 right of the stream-aligned teams",
      "re-seated int_e on team_e and team_s",
      "re-seated int_e2 on team_s and team_e2",
    ],
  },
  "a team under the end of a lane below the platform": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], l2: [220, 460, 470, 96], s: [520, 606, 170, 150] },
      {
        a: ["x-as-a-service", 520, 273],
        b: ["collaboration", 340, 435],
        s: ["x-as-a-service", 605, 583],
      },
    ),
    teams: {
      l2: [220, 464, 830, 96],
      s: [880, 614, 170, 150],
    },
    lines: [
      "redrew team_l2 below team_p",
      "widened team_l2 over team_s",
      "redrew team_s below team_l2",
      "re-seated int_b on team_p and team_l2",
      "re-seated int_s on team_l2 and team_s",
    ],
  },
  "a team over a further platform, beside the lanes": {
    from: drawn(
      {
        l1: [220, 150, 860, 96],
        l2: L2,
        p: [220, 426, 600, 110],
        p2: [880, 300, 430, 130],
        s: [1140, 116, 170, 150],
      },
      { a: ["x-as-a-service", 980, 273], s: ["x-as-a-service", 1225, 283] },
    ),
    teams: {
      s: [1140, 123, 170, 150],
    },
    lines: [
      "redrew team_s right of the stream-aligned teams",
      "re-seated int_s on team_s and team_p2",
    ],
  },
  "a lane over a team that ends past it": {
    from: drawn(
      { l1: [214, 150, 600, 96], s: [647, 300, 170, 150], e: [688, 504, 120, 120] },
      { a: ["collaboration", 731, 273], b: ["facilitating", 748, 477] },
    ),
    teams: {
      l1: [214, 150, 603, 96],
    },
    lines: ["widened team_l1 over team_s", "re-seated int_a on team_l1 and team_s"],
  },
  "platforms over the only lanes": {
    from: drawn(
      {
        l1: [226, 164, 600, 96],
        l2: [222, 320, 1040, 96],
        p: [437, 0, 380, 110],
        s: [881, 858, 170, 100],
      },
      { a: ["collaboration", 526, 290], b: ["collaboration", 627, 137] },
    ),
    teams: {
      l1: [222, 164, 1040, 96],
      p: [222, 0, 1040, 110],
      s: [1322, 318, 170, 100],
    },
    lines: [
      "redrew team_p above the stream-aligned teams",
      "widened team_p to the lanes' width",
      "redrew team_l1 below team_p",
      "widened team_l1 to the lanes' width",
      "redrew team_s right of the stream-aligned teams",
      "re-seated int_a on team_l1 and team_l2",
      "re-seated int_b on team_p and team_l1",
    ],
  },
});

redrawRefusalTests({
  "a platform and a subsystem over the only lane": {
    from: drawn(
      {
        l1: [213, 150, 830, 96],
        p: [425, -19, 380, 110],
        s: [865, -54, 170, 150],
        s3: [1103, 149, 170, 100],
      },
      {
        i1: ["collaboration", 615, 121],
        i2: ["x-as-a-service", 950, 123],
        i3: ["collaboration", 1073, 198],
      },
    ),
    unseated: "int_i2 on team_s and team_l1",
  },
  "a platform under the end of the first lane that works with the last": {
    from: drawn(
      {
        l1: [213, 150, 830, 96],
        l2: [212, 276, 600, 96],
        l3: [223, 432, 1040, 96],
        p3: [215, 770, 830, 110],
        p: [881, 268, 380, 110],
      },
      { i2: ["x-as-a-service", 962, 257], i6: ["collaboration", 1071, 405] },
    ),
    unseated: "int_i6 on team_p and team_l3",
  },
  "a team beside a lane that works with the platform over that too": {
    from: drawn(
      {
        l1: [218, 150, 1040, 96],
        l2: [219, 548, 600, 96],
        p: [226, 360, 830, 110],
        s: [1098, 300, 170, 100],
        s2: [879, 530, 170, 100],
      },
      {
        i1: ["collaboration", 1178, 273],
        i2: ["collaboration", 849, 589],
        i4: ["collaboration", 964, 500],
      },
    ),
    unseated: "int_i4 on team_p and team_s2",
  },
});
