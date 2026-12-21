import { describe, expect, it } from "vitest";
import { renderLegend } from "../../src/index.js";

describe("the legend", () => {
  it("the legend explains the folded corner and names no colour", () => {
    const body = document.createElement("div");
    renderLegend(body);
    expect(
      [...body.querySelectorAll(".cd-shell-legend-row")].map((row) => row.textContent),
    ).toEqual(["Has notes"]);
  });
});
