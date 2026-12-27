import { describe, expect, it } from "vitest";
import { ALL_INTERACTION_SPECS, ALL_TEAM_SPECS } from "@miragon/team-topologies-schema-model";
import {
  HIGH_CONTRAST_UNDERLAY,
  NON_TEXT_CONTRAST,
  OFFICIAL_STROKES_BELOW_NON_TEXT_CONTRAST,
  PREVIEW_SURFACE,
} from "../../test/support/notation-contrast.js";
import { Colour } from "./colour.js";
import { interactionIconSvg, teamIconSvg } from "./palette-icons.js";
import { HIGH_CONTRAST_UNDERLAY_CLASS } from "./underlay.js";

function contrast(first: string, second: string): number {
  const hexColour = (colour: string): Colour => {
    const parsed = Colour.ofHex(colour);
    if (!parsed) throw new Error(`expected a hex colour, got ${colour}`);
    return parsed;
  };
  return hexColour(first).contrastWith(hexColour(second));
}

/** The shapes of a preview's markup with their attributes, in drawing order. */
function previewShapes(markup: string): Record<string, string>[] {
  return [...markup.matchAll(/<(?:polygon|rect|circle)\b([^>]*?)\/>/g)].map((shape) =>
    Object.fromEntries(
      [...shape[1]!.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name!, value!]),
    ),
  );
}

function geometry(shape: Record<string, string>): Record<string, string> {
  const painted = ["class", "fill", "stroke", "stroke-width", "stroke-dasharray"];
  return Object.fromEntries(Object.entries(shape).filter(([name]) => !painted.includes(name)));
}

// Guide §10.6 puts the notation previews of palette and legend (§5.5, §5.10) under the same
// exception as the canvas, the high-contrast underlay included.
describe("the notation previews of palette and legend under high contrast", () => {
  const previews = [
    ...ALL_TEAM_SPECS.map((spec) => [spec.type, spec.stroke, teamIconSvg(spec.type)] as const),
    ...ALL_INTERACTION_SPECS.map(
      (spec) => [spec.mode, spec.stroke, interactionIconSvg(spec.mode)] as const,
    ),
  ];
  const exempt = previews.filter(([name]) => name in OFFICIAL_STROKES_BELOW_NON_TEXT_CONTRAST);
  const others = previews.filter(([name]) => !(name in OFFICIAL_STROKES_BELOW_NON_TEXT_CONTRAST));

  it("lay exactly the exempt strokes on the underlay", () => {
    const onUnderlay = Object.fromEntries(
      previews
        .filter(([, , markup]) => markup.includes(HIGH_CONTRAST_UNDERLAY_CLASS))
        .map(([name, stroke]) => [name, stroke.toUpperCase()]),
    );
    expect(onUnderlay).toEqual(OFFICIAL_STROKES_BELOW_NON_TEXT_CONTRAST);
  });

  it.each(exempt)(
    "draw the %s contour above its fill, whose stroke is the underlay, 2px wider",
    (_name, stroke, markup) => {
      const [underlay, contour, ...rest] = previewShapes(markup);
      expect(rest).toEqual([]);
      expect(underlay).toMatchObject({ class: HIGH_CONTRAST_UNDERLAY_CLASS, stroke: "none" });
      expect(Number(underlay!["stroke-width"])).toBe(Number(contour!["stroke-width"]) + 2);
      expect(underlay!["stroke-dasharray"]).toBe(contour!["stroke-dasharray"]);
      expect(underlay!.fill).not.toBe("none");
      expect(contour).toMatchObject({ fill: "none", stroke });
      expect(contour!.class).toBeUndefined();
      expect(geometry(underlay!)).toEqual(geometry(contour!));
    },
  );

  it.each(others)(
    "draw the %s preview as one shape, without an underlay",
    (_name, stroke, markup) => {
      const shapes = previewShapes(markup);
      expect(shapes).toHaveLength(1);
      expect(shapes[0]).toMatchObject({ stroke });
      expect(shapes[0]!.class).toBeUndefined();
    },
  );

  it("on an underlay that reaches 3:1 on the previews' surface", () => {
    expect(contrast(HIGH_CONTRAST_UNDERLAY, PREVIEW_SURFACE)).toBeGreaterThanOrEqual(
      NON_TEXT_CONTRAST,
    );
  });
});
