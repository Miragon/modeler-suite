import { describe, expect, test } from "vitest";
import { StickyId } from "../src/index.js";

describe("sticky ids", () => {
  test("a sticky id is letters, digits, - and _, and no name of Object.prototype", () => {
    expect(StickyId.parse("agent-teams_2")?.toString()).toBe("agent-teams_2");
    expect(StickyId.parse("-lead")).toBeUndefined();
    expect(StickyId.parse("two words")).toBeUndefined();
    expect(StickyId.parse("__proto__")).toBeUndefined();
    expect(StickyId.parse("hasOwnProperty")).toBeUndefined();
  });
});
