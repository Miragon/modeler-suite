// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import EvolutionConstraintBehavior from "../src/evolution-constraint/EvolutionConstraintBehavior.js";

describe("clampRange (pipeline invariant 0 <= start < end <= 1)", () => {
  // Regression: pipeline dragged past the right plot edge -> fromCanvas clamped start AND end
  // to 1, evolutionEnd became 1.001 -> Zod schema violated -> export/share/autosave crashed.
  it("keeps the invariant when both edges are clamped to 1", () => {
    const [s, e] = EvolutionConstraintBehavior.clampRange(1, 1);
    expect(e).toBeLessThanOrEqual(1);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThan(e);
  });

  it("keeps the invariant when both edges are clamped to 0", () => {
    const [s, e] = EvolutionConstraintBehavior.clampRange(0, 0);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThan(e);
    expect(e).toBeLessThanOrEqual(1);
  });

  it("leaves valid ranges untouched", () => {
    expect(EvolutionConstraintBehavior.clampRange(0.2, 0.8)).toEqual([0.2, 0.8]);
  });
});
