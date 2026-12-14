import { describe, expect, it } from "vitest";
import { updatedLabel } from "../src/browser/updated-label.js";

const NOW = new Date("2026-12-14T12:00:00Z");
const ago = (seconds: number) => new Date(NOW.getTime() - seconds * 1000);

describe("updatedLabel", () => {
  it("says when a model was saved as people say it", () => {
    expect(updatedLabel(ago(20), NOW)).toBe("just now");
    expect(updatedLabel(ago(5 * 60), NOW)).toBe("5 minutes ago");
    expect(updatedLabel(ago(2 * 3600), NOW)).toBe("2 hours ago");
    expect(updatedLabel(ago(26 * 3600), NOW)).toBe("yesterday");
    expect(updatedLabel(ago(15 * 24 * 3600), NOW)).toBe("2 weeks ago");
  });

  it("says nothing when Confluence names no time", () => {
    expect(updatedLabel(undefined, NOW)).toBe("");
  });
});
