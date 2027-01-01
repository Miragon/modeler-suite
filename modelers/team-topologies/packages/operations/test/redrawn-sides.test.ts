/**
 * Where a redraw in lanes puts the teams at the sides (src/engine/redrawn-sides.ts): those over
 * the end of a platform, and those that work with one at the lanes and with no lane or platform.
 */
import { redrawRefusalTests, redrawTests } from "./lane-batches.js";
import { drawn, L1, L2 } from "./lane-fixtures.js";

redrawTests({
  "and one under it": {
    from: drawn(
      { l1: L1, s: [880, 123, 170, 150], s2: [890.6, 330, 170, 150] },
      { s: ["collaboration", 850, 198], s2: ["x-as-a-service", 970, 301] },
    ),
    teams: { s2: [891, 327, 170, 150] },
    lines: [
      "redrew team_s2 right of the stream-aligned teams",
      "re-seated int_s2 on team_s and team_s2",
    ],
  },
  "one beside a team in decimals stands on whole pixels": {
    from: drawn(
      { l1: L1, s: [900, 123, 170, 150], s2: [1130.6, 140.6, 170, 150] },
      { s: ["collaboration", 860, 198], s2: ["collaboration", 1100, 210] },
    ),
    teams: { s2: [1110, 141, 170, 150], s: [880, 123, 170, 150] },
    lines: [
      "redrew team_s right of the stream-aligned teams",
      "redrew team_s2 right of the stream-aligned teams",
      "re-seated int_s on team_l1 and team_s",
      "re-seated int_s2 on team_s and team_s2",
    ],
  },
  "one that helps the first of two over the end of a platform keeps its place between them": {
    from: drawn(
      {
        l1: L1,
        p: [220, 300, 1240, 110],
        s: [880, 123, 170, 150],
        e: [1110, 138, 120, 120],
        s2: [1290, 123, 170, 150],
      },
      {
        a: ["x-as-a-service", 965, 287],
        b: ["x-as-a-service", 1375, 287],
        c: ["facilitating", 1080, 198],
      },
    ),
    teams: {},
    lines: [],
  },
  "one that reached down from a lane that is gone is as high as the guide has it": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 426, 830, 110], s: [880, 48, 170, 324] },
      { p: ["x-as-a-service", 520, 399], s: ["x-as-a-service", 965, 399] },
    ),
    teams: { s: [880, 249, 170, 150] },
    lines: [
      "redrew team_s right of the stream-aligned teams",
      "resized team_s to the teams it works with",
      "re-seated int_s on team_s and team_p",
    ],
  },
  "two over the end of a platform stay in their order": {
    from: drawn(
      { l1: L1, p: [220, 300, 1060, 110], s: [1110, 123, 170, 150], s2: [880, 123, 170, 150] },
      { a: ["x-as-a-service", 1195, 287], b: ["x-as-a-service", 965, 287] },
    ),
    teams: {},
    lines: [],
  },
  "one that serves a team beside a lane stays under that": {
    from: drawn(
      { l1: L1, l2: L2, s: [900, 129, 170, 150], s2: [900, 340, 170, 150] },
      { a: ["collaboration", 860, 198], b: ["x-as-a-service", 985, 310] },
    ),
    teams: {
      s: [880, 123, 170, 150],
      s2: [880, 327, 170, 150],
    },
    lines: [
      "redrew team_s right of the stream-aligned teams",
      "redrew team_s2 right of the stream-aligned teams",
      "re-seated int_a on team_l1 and team_s",
      "re-seated int_b on team_s and team_s2",
    ],
  },
  "one over a team beside a lane stays over that": {
    from: drawn(
      { l1: L1, l2: L2, s: [900, 249, 170, 150], s2: [900, 40, 170, 150] },
      { a: ["collaboration", 860, 324], b: ["x-as-a-service", 985, 220] },
    ),
    teams: {
      s: [880, 249, 170, 150],
      s2: [880, 45, 170, 150],
    },
    lines: [
      "redrew team_s right of the stream-aligned teams",
      "redrew team_s2 right of the stream-aligned teams",
      "re-seated int_a on team_l2 and team_s",
      "re-seated int_b on team_s2 and team_s",
    ],
  },
  "one below the lanes beside a team there": {
    from: drawn(
      {
        l1: L1,
        p: [232, 300, 830, 110],
        e: [52, 296, 120, 120],
        s: [-6, 470, 170, 150],
        s2: [224, 500, 170, 100],
      },
      {
        a: ["facilitating", 202, 355],
        b: ["facilitating", 108, 443],
        c: ["collaboration", 194, 550],
      },
    ),
    teams: {
      e: [40, 295, 120, 120],
      p: [220, 300, 830, 110],
      s: [-18, 469, 170, 150],
      s2: [212, 499, 170, 100],
    },
    lines: [
      "redrew team_p below the stream-aligned teams",
      "redrew team_e left of the stream-aligned teams",
      "redrew team_s left of the stream-aligned teams",
      "redrew team_s2 below the stream-aligned teams",
      "re-seated int_a on team_e and team_p",
      "re-seated int_b on team_e and team_s",
      "re-seated int_c on team_s and team_s2",
    ],
  },
  "two that work with each other alone": {
    from: drawn(
      { l1: L1, s2: [220, 400, 400, 124], s: [680, 387, 170, 150] },
      { a: ["collaboration", 650, 462] },
    ),
    teams: {
      s: [1340, 123, 170, 150],
      s2: [880, 136, 400, 124],
    },
    lines: [
      "redrew team_s right of the stream-aligned teams",
      "redrew team_s2 right of the stream-aligned teams",
      "re-seated int_a on team_s2 and team_s",
    ],
  },
});

redrawRefusalTests({
  "one over a platform that stands over the lanes and works with none": {
    from: drawn(
      {
        l2: [226, 494, 600, 96],
        p3: [208, 330, 380, 110],
        p: [871, -14, 380, 110],
        s: [1077, -168, 170, 100],
      },
      { i3: ["collaboration", 407, 467], i4: ["x-as-a-service", 1162, -41] },
    ),
    unseated: "int_i4 on team_s and team_p",
  },
  "one beside a lane and beside an enabling team drawn as one": {
    from: drawn(
      {
        e: [220, 150, 600, 96],
        l1: [220, 276, 830, 96],
        s: [880, 123, 170, 150],
        s2: [-10, 150, 170, 222],
      },
      {
        i2: ["collaboration", 850, 198],
        i3: ["collaboration", 190, 198],
        i4: ["collaboration", 190, 324],
      },
    ),
    unseated: "int_i3 on team_s2 and team_e",
  },
});
