import { describe, expect, it } from "vitest";
import { fest } from "../src/theme/cd-tokens.generated.json";
import { COLORS, ShapeFill } from "../src/draw/index.js";

/**
 * Without a 2D canvas (jsdom, a server-side render) the browser cannot read a colour, but hex and
 * rgb() still fill the shape, as the picker writes hex.
 */
describe("shape colours without a 2D canvas", () => {
  it("still fill the shape with hex and rgb() colours", () => {
    expect(new ShapeFill(fest["--cd-blau"]).colors()).toEqual({
      fill: fest["--cd-blau"],
      label: fest["--cd-weiss"],
      halo: fest["--cd-blau"],
    });
    expect(new ShapeFill("rgb(255, 176, 0)").colors()).toEqual({
      fill: fest["--cd-warning"],
      label: fest["--cd-schwarz"],
      halo: fest["--cd-warning"],
    });
  });

  it("draw every other value and no value as Default", () => {
    const fallback = { fill: COLORS.fill, label: COLORS.ink, halo: COLORS.fill };
    expect(new ShapeFill(undefined).colors()).toEqual(fallback);
    expect(new ShapeFill("hsl(205, 100%, 45%)").colors()).toEqual(fallback);
    expect(new ShapeFill("not a colour").colors()).toEqual(fallback);
  });
});
