import { describe, expect, it } from "vitest";
import { LucideSvg } from "../src/index.js";

const X = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';

describe("LucideSvg", () => {
  it("draws the nodes in currentColor at the size and stroke it is given, hidden from assistive tech", () => {
    expect(LucideSvg.CHROME.of(X)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
        `${X}</svg>`,
    );
  });

  it("sizes a palette tool at 20px with stroke 2", () => {
    const svg = LucideSvg.PALETTE_TOOL.of(X);
    expect(svg).toContain('width="20" height="20"');
    expect(svg).toContain('stroke-width="2"');
  });
});
