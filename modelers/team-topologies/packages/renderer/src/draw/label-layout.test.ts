import { describe, expect, it } from "vitest";
import { ALL_INTERACTION_SPECS, ALL_TEAM_SPECS } from "@miragon/team-topologies-schema-model";
import { CANVAS_GROUND, TEXT_CONTRAST } from "../../test/support/notation-contrast.js";
import type { TtElement } from "../model/index.js";
import { Colour } from "./colour.js";
import { LabelPlacement } from "./label-layout.js";

function team(label: string, width = 240, height = 96): TtElement {
  return {
    id: "team",
    ttKind: "team",
    teamType: "stream-aligned",
    ttLabel: label,
    x: 0,
    y: 0,
    width,
    height,
  } as unknown as TtElement;
}

function annotation(text: string, width = 120, height = 40): TtElement {
  return {
    id: "note",
    ttKind: "annotation",
    ttLabel: text,
    x: 0,
    y: 0,
    width,
    height,
  } as unknown as TtElement;
}

/** Ten units per character, so a width of 100 holds ten characters, spaces included. */
const tenPerCharacter = (line: string) => line.length * 10;

describe("wrapLabel", () => {
  it("breaks a line only when its next word no longer fits", () => {
    expect(LabelPlacement.wrap("aaaa bbbb cc dd", 100, tenPerCharacter)).toEqual([
      "aaaa bbbb",
      "cc dd",
    ]);
  });

  it("keeps a line that fills the width exactly", () => {
    expect(LabelPlacement.wrap("aaaa bbbbb", 100, tenPerCharacter)).toEqual(["aaaa bbbbb"]);
  });

  it("puts a word wider than a line on a line of its own", () => {
    expect(LabelPlacement.wrap("a reconciliation b", 50, tenPerCharacter)).toEqual([
      "a",
      "reconciliation",
      "b",
    ]);
  });

  it("keeps explicit line breaks and drops blank lines around the text", () => {
    expect(LabelPlacement.wrap("\nfirst\n\nsecond\n", 100, tenPerCharacter)).toEqual([
      "first",
      "",
      "second",
    ]);
  });
});

describe("labelTextBox", () => {
  it("is undefined without text", () => {
    expect(new LabelPlacement(team("")).textBox()).toBeUndefined();
    expect(new LabelPlacement(team("  \n ")).textBox()).toBeUndefined();
  });

  it("stays inside a shape whose label fits", () => {
    const box = new LabelPlacement(team("Checkout & Payments")).textBox();
    expect(box).toBeDefined();
    if (!box) return;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(240);
    expect(box.y + box.height).toBeLessThanOrEqual(96);
  });

  it("reaches past both sides of the shape, centred, for a word longer than a line", () => {
    const box = new LabelPlacement(
      team("reconciliationservicesforallregionalmarketplaces", 160, 64),
    ).textBox();
    expect(box).toBeDefined();
    if (!box) return;
    expect(box.x).toBeLessThan(0);
    expect(box.x + box.width / 2).toBeCloseTo(80);
  });

  it("flows down from the top-left of an annotation past its bottom", () => {
    const note = annotation(Array.from({ length: 12 }, (_, index) => `Line ${index}`).join("\n"));
    const box = new LabelPlacement(note).textBox();
    const layout = new LabelPlacement(note).layout();
    expect(box).toBeDefined();
    if (!box) return;
    expect(box.x).toBe(layout.box.x);
    expect(box.y).toBe(layout.box.y);
    expect(box.y + box.height).toBeGreaterThan(40);
  });
});

function contrast(first: string, second: string): number {
  const hexColour = (colour: string): Colour => {
    const parsed = Colour.ofHex(colour);
    if (!parsed) throw new Error(`expected a hex colour, got ${colour}`);
    return parsed;
  };
  return hexColour(first).contrastWith(hexColour(second));
}

function notationElement(fields: Record<string, unknown>): TtElement {
  return { id: "element", x: 0, y: 0, width: 240, height: 96, ...fields } as unknown as TtElement;
}

describe("label text on the notation", () => {
  it.each(ALL_TEAM_SPECS.map((spec) => [spec.type, spec] as const))(
    "reaches 4.5:1 on the %s team fill",
    (_type, spec) => {
      const label = new LabelPlacement(
        notationElement({ ttKind: "team", teamType: spec.type }),
      ).layout();
      expect(contrast(label.fill, spec.fill)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
    },
  );

  // Interactions are drawn opaque, their fill premixed over white (guide §10.6), so their labels
  // sit on that fill whatever lies below: the ground or a team.
  it.each(ALL_INTERACTION_SPECS.map((spec) => [spec.mode, spec] as const))(
    "reaches 4.5:1 on the %s interaction's premixed fill",
    (_mode, spec) => {
      const label = new LabelPlacement(
        notationElement({ ttKind: "interaction", mode: spec.mode }),
      ).layout();
      expect(contrast(label.fill, Colour.interactionPaint(spec).fill)).toBeGreaterThanOrEqual(
        TEXT_CONTRAST,
      );
    },
  );

  it.each(["flow", "annotation"])("reaches 4.5:1 for a %s on the canvas ground", (ttKind) => {
    const label = new LabelPlacement(notationElement({ ttKind })).layout();
    expect(contrast(label.fill, CANVAS_GROUND)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
  });
});
