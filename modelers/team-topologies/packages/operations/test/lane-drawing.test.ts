/**
 * Redraw in lanes (src/engine/lane-drawing.ts, and lane-order.ts and beside-lanes.ts
 * through it): the grid of the tt-format skill's layout reference (lane-grid.test.ts) and
 * which teams it resizes and why. A drawing on the grid stays as it is, so most cases are
 * the guide's own drawings, and what redraw makes of one that a person or a batch took off
 * the grid. That a platform serves the same lanes after it: served-lanes.test.ts.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { isEngineRefusal } from "@miragon/modeler-operations";
import {
  arrangementOf,
  EVERY_OP_WALK,
  parsed,
  RIDE_HAILING,
  TOPOLOGY,
  walkBatches,
} from "./engine-team-topology-fixtures.js";
import { redrawTests } from "./lane-batches.js";
import {
  drawn,
  L1,
  L2,
  L3,
  LANES,
  noted,
  notesAt,
  P,
  type Rect,
  servedIn,
  SERVES,
  teamsAt,
} from "./lane-fixtures.js";
import { answersEverywhere } from "./moved-drawings.js";

const redraw = (text: string) => TOPOLOGY.layout(text, "redraw");
/** a subsystem right of the second lane */
const S2: Rect = [880, 249, 170, 150];
/** the triangle of a platform right below the second of two lanes, 60 below the first */
const SERVES_SECOND = ["x-as-a-service", 520, 430] as const;

test("a drawing on the guide's grid stays as it is", async () => {
  const cases: Readonly<Record<string, string>> = {
    "ride-hailing.tt": RIDE_HAILING,
    "two areas 60 apart": drawn(
      { l1: L1, l2: L2, l3: [220, 432, 600, 96], p: [220, 582, 600, 110] },
      { p: ["x-as-a-service", 520, 555] },
    ),
    "a lane the platform does not serve, 90 above the others": drawn(
      { l1: L1, l2: [220, 336, 600, 96], l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
      { p: ["x-as-a-service", 520, 585] },
    ),
    "two platforms that share the lanes' width": drawn(
      { ...LANES, p1: [220, 552, 270, 110], p2: [550, 552, 270, 110] },
      { p1: ["x-as-a-service", 355, 525], p2: ["x-as-a-service", 685, 525] },
    ),
    "a team under the end of the lowest lane, past two platforms": drawn(
      {
        l1: L1,
        l2: [220, 276, 1490, 96],
        p1: [220, 426, 600, 110],
        p2: [880, 426, 600, 110],
        s: [1540, 426, 170, 150],
      },
      { p1: ["x-as-a-service", 520, 399], s: ["x-as-a-service", 1625, 399] },
    ),
    "an enabling team beside the third lane alone": drawn(
      { ...LANES, p: P, e: [40, 390, 120, 120] },
      { p: SERVES, e: ["facilitating", 190, 450] },
    ),
    "a second enabling team on the right, whose lanes overlap the first one's": drawn(
      { ...LANES, p: P, e1: [40, 150, 120, 222], e2: [880, 276, 120, 222] },
      {
        p: SERVES,
        e11: ["facilitating", 190, 198],
        e12: ["facilitating", 190, 324],
        e22: ["facilitating", 850, 324],
        e23: ["facilitating", 850, 450],
      },
    ),
    "an enabling team beside the platform": drawn(
      { ...LANES, p: P, e: [40, 547, 120, 120] },
      { p: SERVES, e: ["facilitating", 190, 607] },
    ),
    "a loose enabling team beside another": drawn({
      ...LANES,
      e1: [-140, 138, 120, 120],
      e2: [40, 138, 120, 120],
    }),
    "teams beside two areas, no closer than two lanes": drawn(
      { l1: L1, l2: [220, 306, 600, 96], s1: [880, 138, 170, 120], s2: [880, 294, 170, 120] },
      { s1: ["collaboration", 850, 198], s2: ["collaboration", 850, 354] },
    ),
    "a subsystem that works with the first lane": drawn(
      { ...LANES, p: P, s: [880, 123, 170, 150] },
      { p: SERVES, s: ["collaboration", 850, 198] },
    ),
    "subsystems on neighbouring lanes": drawn(
      { ...LANES, p: P, s1: [880, 148, 170, 100], s2: [880, 274, 170, 100] },
      { p: SERVES, s1: ["collaboration", 850, 198], s2: ["collaboration", 850, 324] },
    ),
    "enabling teams on neighbouring lanes, lower than their type is drawn": drawn(
      { ...LANES, e1: [40, 148, 120, 100], e2: [40, 274, 120, 100] },
      { e1: ["facilitating", 190, 198], e2: ["facilitating", 190, 324] },
    ),
    "a subsystem as a service under the extension of its lane": drawn(
      { l1: L1, l2: [220, 276, 830, 96], l3: L3, p: P, s: [880, 426, 170, 150] },
      { p: SERVES, s: ["x-as-a-service", 965, 399] },
    ),
    "the same on the lowest lane, beside the platform": drawn(
      { l1: L1, l2: L2, l3: [220, 402, 830, 96], p: P, s: [880, 552, 170, 150] },
      { p: SERVES, s: ["x-as-a-service", 965, 525] },
    ),
    "a lane that goes on past the team under it": drawn(
      { l1: L1, l2: [220, 276, 900, 96], l3: L3, p: P, s: [880, 426, 170, 150] },
      { p: SERVES, s: ["x-as-a-service", 965, 399] },
    ),
    "the only lane, with an extension": drawn(
      { l1: [220, 150, 830, 96], p: [220, 300, 600, 110], s: [880, 300, 170, 150] },
      { p: ["x-as-a-service", 520, 273], s: ["x-as-a-service", 965, 273] },
    ),
    "a subsystem as a service that runs on the platform": drawn(
      {
        l1: [220, 150, 830, 96],
        l2: L2,
        l3: L3,
        p: [220, 552, 830, 110],
        s: [880, 300, 170, 198],
      },
      { p: SERVES, s: ["x-as-a-service", 965, 273], sp: ["x-as-a-service", 965, 525] },
    ),
    "a platform past the lanes' end that serves a subsystem alone": drawn(
      {
        l1: [220, 150, 610, 96],
        l2: [220, 276, 380, 96],
        l3: [220, 402, 380, 96],
        s: [660, 300, 170, 198],
        p1: [220, 552, 380, 110],
        p2: [660, 552, 380, 110],
      },
      {
        s: ["x-as-a-service", 745, 273],
        p1: ["x-as-a-service", 410, 525],
        p2: ["x-as-a-service", 745, 525],
      },
    ),
    "a team beside the first platform, higher than it, that reaches no other": drawn(
      { ...LANES, p1: [220, 552, 270, 110], p2: [550, 552, 270, 110], e: [40, 532, 120, 150] },
      {
        p1: ["x-as-a-service", 355, 525],
        p2: ["x-as-a-service", 685, 525],
        e: ["facilitating", 190, 607],
      },
    ),
    "a team beside two lanes, higher than them, that one beside the first alone stands level with":
      drawn(
        {
          l1: [220, 150, 400, 120],
          l2: [220, 300, 630, 120],
          s1: [680, 160, 170, 100],
          s2: [680, 474, 170, 150],
          e: [40, 147, 120, 276],
        },
        {
          s1: ["collaboration", 650, 210],
          s2: ["x-as-a-service", 765, 447],
          e1: ["facilitating", 190, 210],
          e2: ["facilitating", 190, 360],
        },
      ),
    "a team that works with the first and the third lane, past the second": drawn(
      { ...LANES, e: [40, 150, 120, 348] },
      { e1: ["facilitating", 190, 198], e3: ["facilitating", 190, 450] },
    ),
    "lanes of the default size over a wider platform": drawn(
      { l1: [240, 240, 240, 96], l2: [240, 366, 240, 96], p: [240, 516, 380, 130] },
      { p: ["x-as-a-service", 360, 489] },
    ),
  };
  for (const [name, text] of Object.entries(cases)) {
    assert.equal(arrangementOf(parsed(text).nodes).orientation, "lanes", name);
    const { unchanged, report } = await redraw(text);
    assert.deepEqual([unchanged, report.format ?? []], [true, []], name);
  }
});

test("lanes that a person dragged go to one x, one width and the guide's gaps, the platform to their width", async () => {
  // no two at one x: crooked.tt of the lanes that people drew
  const crooked = drawn(
    {
      l1: [220, 150, 600, 96],
      l2: [231, 283, 580, 96],
      l3: [214, 405, 610, 96],
      p: [226, 558, 590, 112],
    },
    { p: ["x-as-a-service", 524, 530] },
  );
  const { text, report } = await redraw(crooked);
  assert.deepEqual(teamsAt(text), {
    l1: [214, 150, 610, 96],
    l2: [214, 276, 610, 96],
    l3: [214, 402, 610, 96],
    p: [214, 552, 610, 112],
  });
  assert.deepEqual(report.format, [
    "redrew team_l1 as lane 1",
    "widened team_l1 to the lanes' width",
    "redrew team_l2 as lane 2",
    "widened team_l2 to the lanes' width",
    "redrew team_l3 as lane 3",
    "redrew team_p below the stream-aligned teams",
    "widened team_p to the lanes' width",
    "re-seated int_p on team_l3 and team_p",
  ]);
  assert.equal((await redraw(text)).unchanged, true);
});

test("lanes no platform serves go above the ones it serves, 90 apart; the gap of two areas stays", async () => {
  // l1 stands 90 above the stack, l4 where an add put a lane below the platform
  const { text, report } = await redraw(
    drawn(
      {
        l1: L1,
        l2: [220, 336, 600, 96],
        l3: [220, 487, 600, 96],
        l4: [220, 777, 240, 96],
        p: [220, 637, 600, 110],
      },
      { p: ["x-as-a-service", 520, 610] },
    ),
  );
  assert.deepEqual(teamsAt(text), {
    l1: L1,
    l4: [220, 276, 600, 96],
    l2: [220, 462, 600, 96],
    l3: [220, 618, 600, 96],
    p: [220, 768, 600, 110],
  });
  assert.deepEqual(report.format, [
    "redrew team_l4 as lane 2",
    "widened team_l4 to the lanes' width",
    "redrew team_l2 as lane 3, a gap below the lanes no platform serves",
    "redrew team_l3 as lane 4",
    "redrew team_p below the stream-aligned teams",
    "re-seated int_p on team_l3 and team_p",
  ]);
  // without a platform a gap over 60 is the one between two stacks as well
  const loose = await redraw(
    drawn({ l1: L1, l2: L2, l3: [220, 526, 600, 96], l4: [220, 652, 600, 96] }),
  );
  assert.deepEqual(teamsAt(loose.text), {
    l1: L1,
    l2: L2,
    l3: [220, 462, 600, 96],
    l4: [220, 588, 600, 96],
  });
});

test("a lane that collaborates with a platform below it goes last too", async () => {
  const { text } = await redraw(
    drawn(
      { l1: L1, l2: [220, 500, 600, 96], p: [220, 300, 600, 110] },
      { p: ["collaboration", 520, 273] },
    ),
  );
  assert.deepEqual(teamsAt(text), { l2: L1, l1: [220, 276, 600, 96], p: [220, 426, 600, 110] });
});

test("the line of a lane over many teams names three of them", async () => {
  const at = [600, 780, 960, 1140];
  const { report } = await redraw(
    drawn(
      {
        l1: [220, 150, 1300, 96],
        l2: [220, 520, 1200, 96],
        ...Object.fromEntries(at.map((x, i): [string, Rect] => [`s${i}`, [x, 300, 120, 150]])),
      },
      Object.fromEntries(at.map((x, i) => [`s${i}`, ["x-as-a-service", x + 60, 273]])),
    ),
  );
  assert.equal(report.format?.[0], "widened team_l1 over team_s0, team_s1, team_s2 and 1 more");
});

test("platforms keep their order; one that serves a lane goes before an idle one only where it would not reach them", async () => {
  const l1: Rect = [220, 150, 380, 96];
  const l2: Rect = [220, 276, 380, 96];
  const far = await redraw(
    drawn(
      { l1, l2, p1: [-240, 426, 380, 110], p2: [220, 426, 380, 110] },
      { p2: ["x-as-a-service", 410, 399] },
    ),
  );
  assert.deepEqual(
    teamsAt(far.text),
    { l1, l2, p1: [660, 426, 380, 110], p2: [220, 426, 380, 110] },
    "so the lanes keep their width",
  );
  const near = drawn(
    { ...LANES, p1: [220, 552, 270, 110], p2: [550, 552, 270, 110] },
    { p2: ["x-as-a-service", 685, 525] },
  );
  assert.equal((await redraw(near)).unchanged, true, "the idle one stays first");
  // a platform that works with another one alone stays below that
  const pair = drawn(
    { l1, l2, p1: [220, 426, 380, 110], p2: [660, 426, 380, 110], p3: [660, 590, 380, 110] },
    { p1: ["x-as-a-service", 410, 399], p3: ["x-as-a-service", 850, 563] },
  );
  assert.equal((await redraw(pair)).unchanged, true);
});

test("lanes that no width of theirs seats every platform widen to the last one that serves a lane", async () => {
  const { text, report } = await redraw(
    drawn(
      {
        l1: [220, 150, 240, 96],
        l2: [220, 276, 700, 96],
        p1: [220, 426, 380, 110],
        p2: [440, 426, 380, 110],
      },
      { p1: ["x-as-a-service", 330, 399], p2: ["collaboration", 710, 399] },
    ),
  );
  assert.deepEqual(teamsAt(text), {
    l1: [220, 150, 700, 96],
    l2: [220, 276, 700, 96],
    p1: [220, 426, 380, 110],
    p2: [660, 426, 380, 110],
  });
  assert.deepEqual(report.format?.slice(0, 2), [
    "widened team_l1 to the lanes' width",
    "redrew team_p2 below the stream-aligned teams",
  ]);
});

test("a team that serves a lane from below stands under its extension, two of them side by side", async () => {
  // s1 and s2 below l1 and l2, which end over them; each lane has an extension of its own after
  const text = drawn(
    {
      l1: [220, 150, 700, 96],
      s1: [740, 300, 170, 150],
      l2: [220, 480, 900, 96],
      s2: [600, 630, 170, 150],
      s3: [900, 630, 170, 150],
      l3: [220, 810, 600, 96],
    },
    {
      b1: ["x-as-a-service", 825, 273],
      b3: ["x-as-a-service", 685, 603],
      b2: ["collaboration", 985, 603],
    },
  );
  const out = await redraw(text);
  assert.deepEqual(teamsAt(out.text), {
    l1: [220, 150, 1290, 96],
    l2: [220, 336, 1060, 96],
    l3: [220, 522, 600, 96],
    s1: [1340, 300, 170, 150],
    s2: [880, 486, 170, 150],
    s3: [1110, 486, 170, 150],
  });
  assert.deepEqual(out.report.format, [
    "widened team_l1 over team_s1",
    "redrew team_l2 as lane 2",
    "widened team_l2 over team_s2 and team_s3",
    "redrew team_l3 as lane 3",
    "redrew team_s1 below team_l1",
    "redrew team_s2 below team_l2",
    "redrew team_s3 below team_l2",
    "re-seated int_b1 on team_l1 and team_s1",
    "re-seated int_b2 on team_l2 and team_s3",
    "re-seated int_b3 on team_l2 and team_s2",
  ]);
});

test("an enabling team below a lane it works with stands under its extension too", async () => {
  const { text } = await redraw(
    drawn(
      { l1: L1, l2: L2, e: [220, 426, 120, 120], p: [400, 426, 420, 110] },
      { e: ["facilitating", 280, 399], p: ["x-as-a-service", 610, 399] },
    ),
  );
  assert.deepEqual(teamsAt(text), {
    l1: L1,
    l2: [220, 276, 780, 96],
    e: [880, 426, 120, 120],
    p: [220, 426, 600, 110],
  });
});

test("fractions a person's drag left are off the grid once: a second redraw changes nothing", async () => {
  const uneven = drawn(
    {
      l1: [220.3, 150, 830.4, 96.5],
      l2: [231, 300, 590.2, 96.6],
      s: [880.8, 301, 170, 150],
      p: [220, 451, 600.2, 110],
    },
    { s: ["x-as-a-service", 965, 273], p: ["x-as-a-service", 520, 424] },
  );
  const only = drawn(
    { l1: [220, 150, 830.4, 96], p: [220, 300, 600.58, 110], s: [880.8, 300, 170, 150] },
    { s: ["x-as-a-service", 965, 273], p: ["x-as-a-service", 520, 273] },
  );
  for (const text of [uneven, only]) {
    const out = await redraw(text);
    assert.equal(out.unchanged, false);
    assert.equal((await redraw(out.text)).unchanged, true);
  }
  // two areas 60 apart stay one stack, though the lanes end on fractions
  const areas = drawn(
    { l1: [220, 150, 600, 96.5], l2: [220, 306.5, 600, 96.5], p: [220, 457, 600, 110] },
    { p: SERVES_SECOND },
  );
  const out = await redraw(areas);
  assert.deepEqual(teamsAt(out.text)["l2"], [220, 306, 600, 96.5]);
  assert.deepEqual(servedIn(out.text), ["p > l1", "p > l2"]);
});

test("a team beside the lanes grows over the lanes it works with, and gets lower only off one it does not", async () => {
  const serves = { p: SERVES } as const;
  // 200 high beside the first of three lanes, it reaches past the second; it stands level with it after
  const first = await redraw(
    drawn({ ...LANES, p: P, e: [40, 98, 120, 200] }, { ...serves, e: ["facilitating", 190, 198] }),
  );
  assert.deepEqual(teamsAt(first.text)["e"], [40, 138, 120, 120]);
  assert.deepEqual(first.report.format, [
    "redrew team_e left of the stream-aligned teams",
    "resized team_e to the teams it works with",
  ]);
  // beside the only lane there is nothing it could be taken to work with
  const tall = drawn(
    { l1: L1, l2: [220, 400, 600, 96], e: [40, 98, 120, 200] },
    { e: ["facilitating", 190, 198] },
  );
  assert.deepEqual(
    teamsAt((await redraw(tall)).text)["e"],
    [40, 98, 120, 200],
    "90 to the next lane",
  );
  // it reaches a lane by a corner alone: over the whole of both after
  const corner = await redraw(
    drawn(
      { ...LANES, p: P, e: [40, 190, 120, 150] },
      { ...serves, e1: ["facilitating", 190, 218], e2: ["facilitating", 190, 306] },
    ),
  );
  assert.deepEqual(teamsAt(corner.text)["e"], [40, 150, 120, 222]);
  // two at the default height collide on neighbouring lanes: both get lower
  const two = await redraw(
    drawn(
      { ...LANES, p: P, s1: [880, 110, 170, 150], s2: [880, 270, 170, 150] },
      { ...serves, s1: ["collaboration", 850, 198], s2: ["collaboration", 850, 324] },
    ),
  );
  const at = teamsAt(two.text);
  assert.deepEqual(
    [at["s1"], at["s2"]],
    [
      [880, 148, 170, 100],
      [880, 274, 170, 100],
    ],
  );
});

test("a team beside a lane is as low as it may be beside another it would crowd or lie on, else further out", async () => {
  // 6 between the two at their height
  const near = await redraw(
    drawn(
      { ...LANES, s1: [880, 138, 170, 120], s2: [880, 264, 170, 120] },
      { s1: ["collaboration", 850, 198], s2: ["collaboration", 850, 324] },
    ),
  );
  const at = teamsAt(near.text);
  assert.deepEqual(
    [at["s1"], at["s2"]],
    [
      [880, 148, 170, 100],
      [880, 274, 170, 100],
    ],
  );
  // at its height s2 would lie on s1, which stands under the extension of l1
  const under = await redraw(
    drawn(
      {
        l1: [220, 150, 830, 96],
        l2: L2,
        l3: L3,
        s1: [880, 300, 170, 100],
        s2: [880, 410, 170, 150],
      },
      { s1: ["x-as-a-service", 965, 273], s2: ["collaboration", 850, 450] },
    ),
  );
  assert.deepEqual(teamsAt(under.text)["s2"], [880, 400, 170, 100]);
  // as low as it may be too: it goes past s1, out of reach of its lane
  const past = drawn(
    { l1: [220, 150, 600, 140], s1: [880, 110, 170, 100], s2: [880, 230, 170, 100], l2: L3 },
    { s1: ["collaboration", 850, 180], s2: ["collaboration", 850, 260] },
  );
  await assert.rejects(
    redraw(past),
    /^EngineRefusal: redraw cannot seat int_s2 on team_l1 and team_s2 in the lanes/,
  );
});

test("a team under an extension leaves the room beside the lanes below to the teams that work with them", async () => {
  // s1 comes under l1, s2 beside l3; at 880 there is room for one of them
  const { text } = await redraw(
    drawn(
      {
        l1: L1,
        l2: [220, 276, 830, 96],
        l3: [220, 402, 360, 96],
        s1: [880, 426, 170, 150],
        s2: [640, 402, 170, 100],
      },
      { s1: ["x-as-a-service", 965, 399], s2: ["collaboration", 610, 450] },
    ),
  );
  const at = teamsAt(text);
  assert.deepEqual(
    [at["l2"], at["s1"], at["s2"]],
    [
      [220, 276, 1060, 96],
      [1110, 426, 170, 150],
      [880, 400, 170, 100],
    ],
  );
  const cases: Readonly<Record<string, string>> = {
    "beside the lane it serves": drawn(
      { l1: [220, 150, 1060, 96], l2: L2, l3: L3, p: P, s1: [1110, 300, 170, 150], s2: S2 },
      { p: SERVES, s1: ["x-as-a-service", 1195, 273], s2: ["collaboration", 850, 324] },
    ),
    "past one that stands at the end of an extension": drawn(
      {
        l1: [220, 150, 1290, 96],
        l2: [220, 276, 830, 96],
        l3: L3,
        p: P,
        s1: [1340, 300, 170, 150],
        s2: [1110, 249, 170, 150],
        s3: [880, 426, 170, 150],
      },
      {
        p: SERVES,
        s1: ["x-as-a-service", 1425, 273],
        s2: ["collaboration", 1080, 324],
        s3: ["x-as-a-service", 965, 399],
      },
    ),
    "over one that stands beside two lanes": drawn(
      {
        l1: [220, 150, 1060, 96],
        l2: L2,
        l3: L3,
        s1: [1110, 300, 170, 150],
        s2: [880, 276, 170, 222],
      },
      {
        s1: ["x-as-a-service", 1195, 273],
        s22: ["collaboration", 850, 324],
        s23: ["collaboration", 850, 450],
      },
    ),
  };
  for (const [name, drawing] of Object.entries(cases))
    assert.deepEqual((await redraw(drawing)).report.format ?? [], [], name);
});

test("a team that works with none of them stays level with the lane it stood nearest to, on the side it stood on", async () => {
  const { text } = await redraw(
    drawn({
      l1: L1,
      l2: [220, 296, 600, 96],
      e: [900, 306.4, 120, 120],
      s1: [-400, -300, 170, 150],
      s2: [900, 900, 170, 150],
    }),
  );
  const at = teamsAt(text);
  assert.deepEqual(at["e"], [880, 316, 120, 120], "10 below its lane, as it stood");
  assert.deepEqual(
    [at["s1"], at["s2"]],
    [
      [-10, 123, 170, 150],
      [1060, 279, 170, 150],
    ],
    "beside the first and the last lane, as nothing was level with them",
  );
  const below = await redraw(
    drawn({ l1: L1, l2: L2, e: [400, 700, 120, 120], s: [400, 900, 170, 150] }),
  );
  assert.deepEqual(
    [teamsAt(below.text)["e"], teamsAt(below.text)["s"]],
    [
      [40, 264, 120, 120],
      [880, 249, 170, 150],
    ],
    "on its type's side where it stood below the lanes",
  );
  // the nearest lane is the one whose middle is; the first of two as near
  const nearest = async (y: number, height: number): Promise<Rect | undefined> => {
    const lanes = { l1: L1, l2: [220, 290, 600, 96] as Rect };
    const out = await redraw(drawn({ ...lanes, e: [40, y, 120, height] }));
    return teamsAt(out.text)["e"];
  };
  assert.deepEqual(await nearest(180, 200), [40, 166, 120, 200], "goes up with the second");
  assert.deepEqual(await nearest(208, 120), [40, 208, 120, 120], "stays with the first");
});

test("a loose team goes to the same lane and side of it at every hundredth of the canvas", async () => {
  // e1 is as near to l1 as to l2; the middle of s is on the lanes' left edge, that of e2 on their right one
  const text = drawn({
    l1: L1,
    l2: [220, 290, 600, 96],
    e1: [40, 208, 120, 120],
    s: [135, 900, 170, 150],
    e2: [754.7, 1200, 130.6, 120],
  });
  const fromFirstLane = async (moved: string): Promise<number[][]> => {
    const at = teamsAt((await redraw(moved)).text);
    const [x, y] = at["l1"]!;
    return [at["e1"]!, at["s"]!, at["e2"]!].map((team) => [team[0] - x, team[1] - y]);
  };
  assert.deepEqual(await answersEverywhere(text, fromFirstLane), [
    [
      [-180, 58],
      [660, 99],
      [890, 114],
    ],
  ]);
});

test("a team that grew over several lanes and works with nobody gets its own height back", async () => {
  const tall = await redraw(
    drawn({ ...LANES, e: [40, 150, 120, 348], s: [880, 150, 170, 222], p: P }, { p: SERVES }),
  );
  const { e, s } = teamsAt(tall.text);
  assert.deepEqual(
    [e, s],
    [
      [40, 150, 120, 120],
      [880, 150, 170, 150],
    ],
  );
  assert.deepEqual(tall.report.format, [
    "resized team_e to its own height, as it works with no team",
    "resized team_s to its own height, as it works with no team",
  ]);
  const as = async (height: number) => {
    const { text } = await redraw(
      drawn({ ...LANES, e: [40, 150, 120, height], p: P }, { p: SERVES }),
    );
    return teamsAt(text)["e"]![3];
  };
  assert.deepEqual(
    [await as(200), await as(204), await as(205)],
    [200, 204, 120],
    "a new one is 200 high",
  );
  // one that works with a lane keeps its own
  const busy = drawn({ l1: L1, s: [880, 87, 170, 222] }, { s: ["collaboration", 850, 198] });
  assert.deepEqual(teamsAt((await redraw(busy)).text)["s"], [880, 87, 170, 222]);
});

test("the upper of two teams beside the lanes keeps its place, the other goes further out", async () => {
  const { text } = await redraw(
    drawn({ l1: L1, l2: [220, 290, 600, 96], e2: [40, 140, 120, 110], e1: [40, 260, 120, 110] }),
  );
  const at = teamsAt(text);
  assert.deepEqual(
    [at["e2"], at["e1"]],
    [
      [40, 140, 120, 110],
      [-140, 246, 120, 110],
    ],
  );
});

test("the order of the file changes nothing, not where two teams stand on one spot either", async () => {
  const text = drawn(
    {
      l1: [220, 150, 900, 96],
      l2: [220, 336, 600, 96],
      s1: [900, 300, 170, 150],
      s2: [900, 300, 170, 150],
      e1: [40, 138, 120, 120],
      e2: [40, 138, 120, 120],
      p1: [220, 486, 200, 110],
      p2: [220, 486, 200, 110],
      p3: [220, 700, 200, 110],
      p4: [220, 640, 200, 110],
    },
    { s: ["x-as-a-service", 985, 273] },
  );
  const doc = parsed(text);
  const reversed = JSON.stringify({ ...doc, nodes: doc.nodes.toReversed() });
  const out = await redraw(text);
  assert.equal((await redraw(reversed)).text, out.text);
  const at = teamsAt(out.text);
  const platforms = ["p1", "p2", "p4", "p3"].map((id) => at[id]![0]);
  assert.deepEqual(platforms, [220, 480, 220, 480], "from the left, the upper one first, by id");
});

test("an interaction that connects no two teams stays loose", async () => {
  const { text, report } = await redraw(
    drawn({ l1: L1, l2: [220, 290, 600, 96] }, { a: ["collaboration", 300, 180] }),
  );
  assert.deepEqual(report.format, ["redrew team_l2 as lane 2"]);
  assert.deepEqual(teamsAt(text)["l2"], L2);
});

test("the flow goes above the first lane, a little over a subsystem beside it, and stays further up", async () => {
  const doc = parsed(
    drawn(
      { ...LANES, p: P, s: [880, 123, 170, 150] },
      { p: SERVES, s: ["collaboration", 850, 198] },
    ),
  );
  const at = async (y: number): Promise<number> => {
    const position = { x: 220, y };
    const flows = [{ id: "flow_a", label: "Flow", position, size: { width: 830, height: 56 } }];
    const { text } = await redraw(JSON.stringify({ ...doc, flows }));
    return parsed(text).flows[0]!.position.y;
  };
  assert.equal(await at(40), 40, "the guide's: 54 above the lane, 27 above the subsystem");
  assert.equal(await at(13), 13, "54 above the subsystem, where a new flow goes");
  assert.equal(await at(60), 40, "too near");
  assert.equal(await at(-200), 40, "too far");
  const two = [13, -97].map((y, i) => ({
    id: `flow_${i}`,
    label: "Flow",
    position: { x: 220, y },
    size: { width: 830, height: 56 },
  }));
  const { text } = await redraw(JSON.stringify({ ...doc, flows: two }));
  assert.deepEqual(
    parsed(text).flows.map((f) => f.position.y),
    [13, -97],
  );
});

test("a note past the right edge of a team that gets wider goes with that edge", async () => {
  const text = noted(
    drawn(
      { l1: [220, 150, 500, 96], l2: L2, l3: L3, p: [220, 552, 380, 110] },
      { p: ["x-as-a-service", 410, 525] },
    ),
    {
      lane: [[744, 170, 160, 60], "team_l1"],
      platform: [[624, 560, 160, 60], "team_p"],
      left: [[36, 170, 160, 60], "team_l1"],
    },
  );
  const out = await redraw(text);
  assert.deepEqual(notesAt(out.text), { lane: [844, 170], platform: [844, 560], left: [36, 170] });
  assert.ok(out.report.format?.includes("moved ann_lane with team_l1"));
});

test("a note that only meets the lane it goes with stays beside it, at every hundredth of the canvas", async () => {
  const text = noted(drawn({ l1: [220, 150, 583.33, 96], l2: [220, 276, 583.33, 96] }), {
    note: [[803.33, 280, 160, 60]],
  });
  const downFromLane = async (moved: string): Promise<number> => {
    const out = await redraw(moved);
    return Math.round(notesAt(out.text)["note"]![1] - teamsAt(out.text)["l2"]![1]);
  };
  assert.deepEqual(await answersEverywhere(text, downFromLane), [4]);
});

test("a note below a team beside the lanes goes with its lower edge", async () => {
  // it reaches past its two lanes by 60, so it ends at the second one after
  const text = noted(
    drawn(
      { ...LANES, p: P, e: [40, 90, 120, 342] },
      { p: SERVES, e1: ["facilitating", 190, 198], e2: ["facilitating", 190, 324] },
    ),
    { below: [[40, 456, 156, 72], "team_e"], above: [[40, 0, 156, 72], "team_e"] },
  );
  const out = await redraw(text);
  assert.deepEqual(teamsAt(out.text)["e"], [40, 150, 120, 222]);
  assert.deepEqual(notesAt(out.text), { below: [40, 396], above: [40, 60] });
  // one whose upper edge alone moves takes no note along with the other
  const up = noted(
    drawn(
      { ...LANES, p: P, e: [40, 200, 120, 172] },
      { p: SERVES, e1: ["facilitating", 190, 220], e2: ["facilitating", 190, 324] },
    ),
    { below: [[40, 396, 156, 72], "team_e"] },
  );
  const grown = await redraw(up);
  assert.deepEqual(grown.report.format, [
    "redrew team_e left of the stream-aligned teams",
    "resized team_e to the teams it works with",
    "re-seated int_e1 on team_e and team_l1",
  ]);
});

test("a note on nothing goes with the lane it stands level with, one level with none stays", async () => {
  // two areas: the lower one has no platform, so it goes above the other
  const text = noted(
    drawn(
      { l1: L1, l2: L2, p: [220, 426, 600, 110], l3: [220, 626, 600, 96], l4: [220, 752, 600, 96] },
      { p: ["x-as-a-service", 520, 399] },
    ),
    {
      lending: [[844, 150, 200, 222]],
      legacy: [[844, 626, 200, 222]],
      above: [[1100, 40, 160, 60]],
    },
  );
  const out = await redraw(text);
  assert.deepEqual(teamsAt(out.text), {
    l3: L1,
    l4: L2,
    l1: [220, 462, 600, 96],
    l2: [220, 588, 600, 96],
    p: [220, 738, 600, 110],
  });
  assert.deepEqual(notesAt(out.text), {
    lending: [844, 462],
    legacy: [844, 150],
    above: [1100, 40],
  });
  assert.deepEqual(out.report.format?.slice(-2), [
    "moved ann_legacy with team_l3",
    "moved ann_lending with team_l1",
  ]);
});

test("after any answered batch in lanes a redraw keeps who is served, stacks every lane and is a fixed point, or refuses (seeded topologies)", async (t) => {
  const counts = { redrawn: 0, refused: 0 };
  const problems: string[] = [];
  const walk = { ...EVERY_OP_WALK, starts: [["ride-hailing.tt", RIDE_HAILING] as const] };
  await walkBatches(walk, async (where, before, ops) => {
    try {
      const { text } = await TOPOLOGY.apply(before, ops);
      if (arrangementOf(parsed(text).nodes).orientation !== "lanes") return text;
      try {
        const out = await redraw(text);
        counts.redrawn++;
        const lanes = parsed(out.text).nodes.filter((n) => n.type === "stream-aligned");
        if (new Set(lanes.map((n) => `${n.position.x} ${n.size.width}`)).size > 2)
          problems.push(`${where}: more than one lane off the common width`);
        if (new Set(lanes.map((n) => n.position.x)).size > 1) problems.push(`${where}: no stack`);
        if (servedIn(out.text).join() !== servedIn(text).join())
          problems.push(`${where}: another lane is served`);
        if (!(await redraw(out.text)).unchanged) problems.push(`${where}: no fixed point`);
      } catch (e) {
        if (!isEngineRefusal(e) || e.category === "internal") throw e;
        counts.refused++;
      }
      return text;
    } catch (e) {
      if (!isEngineRefusal(e) || e.category === "internal") throw e;
      return undefined;
    }
  });
  await t.annotate(`redraw in lanes over random topologies: ${JSON.stringify(counts)}`);
  assert.deepEqual(problems, []);
  assert.ok(counts.redrawn > 100, "many batches end in lanes to redraw");
});

redrawTests({
  "one over the lanes beside one that hangs on another": {
    from: drawn(
      {
        l1: [215, 150, 600, 96],
        s3: [-15, 138, 170, 150],
        s: [-5, -66, 170, 150],
        s2: [225, -56, 170, 100],
      },
      {
        i2: ["collaboration", 185, 198],
        i3: ["x-as-a-service", 75, 111],
        i4: ["collaboration", 195, -6],
      },
    ),
    teams: {
      s: [-5, -81, 170, 150],
      s2: [225, -71, 170, 100],
      s3: [-15, 123, 170, 150],
    },
    lines: [
      "redrew team_s left of the stream-aligned teams",
      "redrew team_s2 above the stream-aligned teams",
      "redrew team_s3 left of the stream-aligned teams",
      "re-seated int_i3 on team_s and team_s3",
      "re-seated int_i4 on team_s and team_s2",
    ],
  },
  "one at the end of a platform below another": {
    from: drawn(
      {
        l1: [218, 150, 600, 96],
        p2: [213, 494, 600, 110],
        p3: [223, 688, 380, 110],
        s: [663, 679, 170, 150],
      },
      { i1: ["collaboration", 633, 743] },
    ),
    teams: {
      p2: [218, 300, 600, 110],
      p3: [218, 464, 380, 110],
      s: [658, 444, 170, 150],
    },
    lines: [
      "redrew team_p2 below the stream-aligned teams",
      "redrew team_p3 below team_p2",
      "redrew team_s below the stream-aligned teams",
      "re-seated int_i1 on team_p3 and team_s",
    ],
  },
  "an enabling team at the end of the platform and one below that": {
    from: drawn(
      {
        e: [876, 536, 120, 120],
        l2: [214, 336, 600, 96],
        p: [216, 546, 600, 110],
        s: [816, 710, 170, 150],
      },
      { i1: ["facilitating", 931, 683], i2: ["facilitating", 846, 601] },
    ),
    teams: {
      e: [874, 481, 120, 120],
      p: [214, 486, 600, 110],
      s: [814, 655, 170, 150],
    },
    lines: [
      "redrew team_p below the stream-aligned teams",
      "redrew team_e right of the stream-aligned teams",
      "redrew team_s right of the stream-aligned teams",
      "re-seated int_i1 on team_e and team_s",
      "re-seated int_i2 on team_p and team_e",
    ],
  },
  "one below the end of a lane, over the next": {
    from: drawn(
      {
        e: [1136, 552, 120, 120],
        l3: [219, 402, 1040, 96],
        l4: [220, 806, 600, 96],
        s2: [1316, 553, 170, 150],
      },
      { i1: ["facilitating", 1286, 613], i4: ["facilitating", 1196, 525] },
    ),
    teams: {
      e: [879, 552, 120, 120],
      l4: [219, 588, 600, 96],
      s2: [1059, 553, 170, 150],
    },
    lines: [
      "redrew team_l4 as lane 2",
      "redrew team_e below team_l3",
      "redrew team_s2 right of the stream-aligned teams",
      "re-seated int_i1 on team_e and team_s2",
      "re-seated int_i4 on team_l3 and team_e",
    ],
  },
});
