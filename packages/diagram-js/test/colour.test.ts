import { describe, expect, it } from "vitest";
import { Colour, readableTextOn } from "../src/index.js";

const PALETTE = { ground: "#f6f6f6", dark: "#1e1e1e", light: "#ffffff" } as const;

describe("Colour", () => {
  it("reads every hex form and nothing else without a canvas", () => {
    expect(Colour.ofHex("#fff")?.luminance()).toBeCloseTo(1);
    expect(Colour.ofHex("#00000080")?.alpha).toBeCloseTo(128 / 255);
    expect(Colour.ofHex("red")).toBeUndefined();
    expect(Colour.parse("  #000  ")?.luminance()).toBe(0);
    expect(Colour.parse("rebeccapurple")).toBeUndefined();
  });

  it("gives the WCAG ratio, 21 for black on white, the same both ways", () => {
    const black = Colour.ofHex("#000")!;
    const white = Colour.ofHex("#fff")!;
    expect(black.contrastWith(white)).toBeCloseTo(21);
    expect(white.contrastWith(black)).toBeCloseTo(21);
  });

  it("takes channels as a renderer computed them, unrounded", () => {
    const grey = Colour.ofChannels(127.5, 127.5, 127.5);
    expect(grey.alpha).toBe(1);
    expect(grey.red).toBe(127.5);
    expect(grey.luminance()).toBeCloseTo(Colour.ofHex("#808080")!.luminance(), 2);
    expect(Colour.ofChannels(0, 0, 0, 0.5).alpha).toBe(0.5);
  });

  it("mixes a translucent colour over its ground", () => {
    const half = Colour.ofHex("#00000080")!.over(Colour.ofHex("#ffffff")!);
    expect(half.alpha).toBe(1);
    expect(half.red).toBeCloseTo(255 * (1 - 128 / 255));
  });
});

describe("readableTextOn", () => {
  it("takes the text colour that contrasts more, the dark one for what it cannot read", () => {
    expect(readableTextOn("#ffe680", PALETTE)).toBe(PALETTE.dark);
    expect(readableTextOn("#1d3f8f", PALETTE)).toBe(PALETTE.light);
    expect(readableTextOn("#1d3f8f10", PALETTE)).toBe(PALETTE.dark);
    expect(readableTextOn("not a colour", PALETTE)).toBe(PALETTE.dark);
  });
});
