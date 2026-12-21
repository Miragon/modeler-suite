import { describe, expect, it } from "vitest";
import { IdSequence } from "../src/index.js";

describe("IdSequence", () => {
  it("counts per instance from 1", () => {
    const first = new IdSequence("tooltip");
    const second = new IdSequence("tooltip");
    expect([first.next(), first.next(), second.next()]).toEqual([
      "tooltip-1",
      "tooltip-2",
      "tooltip-1",
    ]);
  });
});
