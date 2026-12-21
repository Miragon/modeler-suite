import { describe, expect, it } from "vitest";
import { CaughtError } from "../src/index.js";

describe("CaughtError", () => {
  it("keeps an Error as it is", () => {
    const error = new TypeError("no document");
    expect(CaughtError.of(error)).toBe(error);
  });

  it("wraps anything else in an Error with its text", () => {
    expect(CaughtError.of("no document")).toEqual(new Error("no document"));
    expect(CaughtError.of(42).message).toBe("42");
  });
});
