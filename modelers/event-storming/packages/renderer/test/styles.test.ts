import { describe, it, expect } from "vitest";
import { STICKY_STYLES, NoteBox } from "../src/draw/index.js";

describe("NoteBox.isManual: the shared auto-vs-manual rule", () => {
  it("is manual iff the box differs from its metrics", () => {
    const metrics = new NoteBox("Hint").metrics();
    expect(new NoteBox("Hint").isManual(metrics)).toBe(false);
    expect(new NoteBox("Hint").isManual({ width: metrics.width + 1, height: metrics.height })).toBe(
      true,
    );
    expect(new NoteBox("Hint").isManual({ width: metrics.width, height: metrics.height - 1 })).toBe(
      true,
    );
  });
});

describe("NoteBox.metrics: measures the plain note text (markdown markers are invisible)", () => {
  // Labels stay longer than the default box on purpose: below it every width clamps to the same
  // value, so the measurement assertions would pass without measuring anything.
  const formatted = "**Check the legal implications**";
  const plain = "Check the legal implications";

  it("starts at the aggregate block format and only grows beyond it", () => {
    expect(new NoteBox("Note").metrics()).toMatchObject({
      width: STICKY_STYLES.aggregate.width,
      height: STICKY_STYLES.aggregate.height,
    });
    expect(new NoteBox(plain).metrics().width).toBeGreaterThan(STICKY_STYLES.aggregate.width);
    expect(new NoteBox("a\nb\nc\nd\ne\nf\ng").metrics().height).toBeGreaterThan(
      STICKY_STYLES.aggregate.height,
    );
  });

  it("sizes markdown labels by their rendered text, not the raw marker characters", () => {
    expect(new NoteBox(formatted).metrics()).toEqual(new NoteBox(plain).metrics());
    expect(new NoteBox("*a* and ***b*** on a line past the default box").metrics()).toEqual(
      new NoteBox("a and b on a line past the default box").metrics(),
    );
  });

  it("counts the visible '• ' prefix of bullet lines", () => {
    // Rendered as '• …': 2 chars wider than the bare text, markers not counted.
    expect(new NoteBox(`- ${formatted}`).metrics().width).toBe(
      new NoteBox(`• ${plain}`).metrics().width,
    );
    expect(new NoteBox(`- ${plain}`).metrics().width).toBeGreaterThan(
      new NoteBox(plain).metrics().width,
    );
  });

  it("keeps the auto-vs-manual verdict stable for formatted labels", () => {
    expect(new NoteBox(formatted).isManual(new NoteBox(formatted).metrics())).toBe(false);
    expect(new NoteBox(formatted).isManual(new NoteBox(plain).metrics())).toBe(false);
  });
});
