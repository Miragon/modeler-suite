import { describe, expect, it } from "vitest";
import { MarkupWriter } from "../src/index.js";

describe("MarkupWriter", () => {
  it("escapes the five characters markup reads", () => {
    expect(MarkupWriter.escape(`<a href="x">Tom & Jerry's</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;",
    );
    expect(new MarkupWriter().text("1 < 2")).toBe("1 &lt; 2");
  });

  it("writes an element with escaped attributes, skips undefined ones and nests its children", () => {
    const writer = new MarkupWriter();
    const child = writer.element("rect", { fill: '"red"', stroke: undefined, x: 1.23456 });
    expect(child).toBe('<rect fill="&quot;red&quot;" x="1.23456"/>');
    expect(writer.element("svg", { viewBox: "0 0 8 8" }, child, writer.text("&"))).toBe(
      `<svg viewBox="0 0 8 8">${child}&amp;</svg>`,
    );
  });

  it("rounds numbers to the decimals it was given", () => {
    const writer = new MarkupWriter({ decimals: 3 });
    expect(writer.element("circle", { r: 1.23456, cx: 2, cy: "1.23456" })).toBe(
      '<circle r="1.235" cx="2" cy="1.23456"/>',
    );
  });
});
