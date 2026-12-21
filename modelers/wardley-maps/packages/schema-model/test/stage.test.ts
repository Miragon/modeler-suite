import { describe, it, expect } from "vitest";
import {
  evolutionStage,
  DEFAULT_STAGE_BOUNDARIES,
  DEFAULT_EVOLUTION_LABELS,
  EVOLUTION_PRESETS,
  normalizeEvolutionLabels,
  sameEvolutionLabels,
} from "../src/index.js";

describe("EVOLUTION_PRESETS (Landscape-Cheat-Sheet)", () => {
  it("the first preset (Activities) matches the default", () => {
    expect(EVOLUTION_PRESETS[0]?.id).toBe("activities");
    expect(EVOLUTION_PRESETS[0]?.labels).toEqual(DEFAULT_EVOLUTION_LABELS);
  });

  it("each preset has exactly four stage labels and a unique id", () => {
    for (const p of EVOLUTION_PRESETS) {
      expect(p.labels).toHaveLength(4);
      expect(p.labels.every((l) => l.length > 0)).toBe(true);
    }
    const ids = EVOLUTION_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("contains the classic Landscape variants", () => {
    const ids = EVOLUTION_PRESETS.map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(["activities", "practices", "data", "knowledge"]));
  });
});

describe("evolutionStage", () => {
  it("maps the four stages correctly", () => {
    expect(evolutionStage(0.0)).toBe(0);
    expect(evolutionStage(0.16)).toBe(0);
    expect(evolutionStage(0.17)).toBe(1);
    expect(evolutionStage(0.39)).toBe(1);
    expect(evolutionStage(0.4)).toBe(2);
    expect(evolutionStage(0.69)).toBe(2);
    expect(evolutionStage(0.7)).toBe(3);
    expect(evolutionStage(1.0)).toBe(3);
  });

  it("respects custom boundaries", () => {
    expect(evolutionStage(0.5, [0.6, 0.7, 0.8])).toBe(0);
    expect(DEFAULT_STAGE_BOUNDARIES).toEqual([0.17, 0.4, 0.7]);
  });
});

describe("normalizeEvolutionLabels", () => {
  it("stores nothing for the default labels", () => {
    expect(normalizeEvolutionLabels([...DEFAULT_EVOLUTION_LABELS])).toBeUndefined();
    expect(normalizeEvolutionLabels(undefined)).toBeUndefined();
  });

  it("falls back per empty stage and defuses the DSL separator", () => {
    expect(normalizeEvolutionLabels(["Novel", " ", "Good -> Best", "Best"])).toEqual([
      "Novel",
      "Custom-Built",
      "Good → Best",
      "Best",
    ]);
  });

  it("compares label sets, the default (undefined) only with itself", () => {
    expect(sameEvolutionLabels(["A", "B", "C", "D"], ["A", "B", "C", "D"])).toBe(true);
    expect(sameEvolutionLabels(undefined, ["A", "B", "C", "D"])).toBe(false);
    expect(sameEvolutionLabels(undefined, undefined)).toBe(true);
  });
});
