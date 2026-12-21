import { describe, expect, it } from "vitest";
import {
  ALL_INTERACTION_SPECS,
  ALL_TEAM_SPECS,
  FLOW_SPEC,
} from "@miragon/team-topologies-schema-model";
import {
  CANVAS_GROUND,
  HIGH_CONTRAST_UNDERLAY,
  NON_TEXT_CONTRAST,
  OFFICIAL_STROKES_BELOW_NON_TEXT_CONTRAST,
} from "../../test/support/notation-contrast.js";
import { Colour } from "./colour.js";
import { STROKE_MUTED } from "./styles.js";
import { Underlay } from "./underlay.js";

function contrast(first: string, second: string): number {
  const hexColour = (colour: string): Colour => {
    const parsed = Colour.ofHex(colour);
    if (!parsed) throw new Error(`expected a hex colour, got ${colour}`);
    return parsed;
  };
  return hexColour(first).contrastWith(hexColour(second));
}

describe("structural strokes on the canvas ground", () => {
  const strokes: ReadonlyArray<readonly [string, string]> = [
    ...ALL_TEAM_SPECS.map((spec) => [spec.type, spec.stroke] as const),
    ...ALL_INTERACTION_SPECS.map((spec) => [spec.mode, spec.stroke] as const),
    ["flow of change", FLOW_SPEC.stroke],
    ["annotation bracket and association", STROKE_MUTED],
  ];

  it("reach 3:1, except exactly the official Team-Shape-Templates strokes below it", () => {
    const below = Object.fromEntries(
      strokes
        .filter(([, stroke]) => contrast(stroke, CANVAS_GROUND) < NON_TEXT_CONTRAST)
        .map(([name, stroke]) => [name, stroke.toUpperCase()]),
    );
    expect(below).toEqual(OFFICIAL_STROKES_BELOW_NON_TEXT_CONTRAST);
  });
});

// Decided in #213, guide §10.6 since release 1.27.0: under data-cd-kontrast="hoch" each exempt
// stroke lies on an underlay in --cd-ui-kontur, so in high contrast no stroke stays below 3:1.
describe("the exempt strokes under high contrast", () => {
  const exempt = Object.values(OFFICIAL_STROKES_BELOW_NON_TEXT_CONTRAST);

  it("are exactly the template strokes the renderer draws on the high-contrast underlay", () => {
    expect(Underlay.templateContours().sort()).toEqual([...exempt].sort());
  });

  it("lie on the underlay only as the template draws them, never in a colour the user set", () => {
    for (const stroke of exempt) {
      expect(new Underlay(stroke).carriesContour(undefined)).toBe(true);
      expect(new Underlay(stroke).carriesContour(stroke)).toBe(false);
    }
    expect(new Underlay(FLOW_SPEC.stroke).carriesContour(undefined)).toBe(false);
    expect(new Underlay(STROKE_MUTED).carriesContour(undefined)).toBe(false);
  });

  it.each(Object.entries(OFFICIAL_STROKES_BELOW_NON_TEXT_CONTRAST))(
    "reach 3:1 on their underlay: %s",
    (_name, stroke) => {
      expect(contrast(stroke, HIGH_CONTRAST_UNDERLAY)).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST);
    },
  );

  it("on an underlay that itself reaches 3:1 on the canvas ground", () => {
    expect(contrast(HIGH_CONTRAST_UNDERLAY, CANVAS_GROUND)).toBeGreaterThanOrEqual(
      NON_TEXT_CONTRAST,
    );
  });
});
