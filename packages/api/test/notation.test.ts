import { describe, expect, it } from "vitest";
import { ModelOutline } from "../src/index.js";

describe("ModelOutline", () => {
  it("writes each section as a Markdown heading with a list", () => {
    const outline = new ModelOutline([{ title: "Timeline", lines: ["Command: Place Order"] }]);
    expect(outline.markdownLines()).toEqual(["", "## Timeline", "- Command: Place Order"]);
  });
});
