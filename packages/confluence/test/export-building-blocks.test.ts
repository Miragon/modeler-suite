import { describe, expect, it } from "vitest";
import { ModelOutline, ModelPicture } from "../src/core/index.js";
import { AdfDocument } from "../src/server/index.js";

/** The start of a PNG of the given size: signature, IHDR length and type, width and height. */
function pngOf(width: number, height: number): Uint8Array {
  const png = new Uint8Array(33);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(png.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return png;
}

describe("ModelPicture", () => {
  it("shows a PNG at half its pixels, as the editor renders it at twice its size", () => {
    const picture = ModelPicture.fromPng(pngOf(800, 400));
    expect([picture.width, picture.height]).toEqual([400, 200]);
    expect(picture.dataUrl()).toMatch(/^data:image\/png;base64,iVBORw0KGgo/);
  });

  it("refuses bytes that are no PNG", () => {
    expect(() => ModelPicture.fromPng(new Uint8Array(40))).toThrow("Not a PNG");
  });
});

describe("ModelOutline", () => {
  it("writes each section as a Markdown heading with a list", () => {
    const outline = new ModelOutline([{ title: "Timeline", lines: ["Command: Place Order"] }]);
    expect(outline.markdownLines()).toEqual(["", "## Timeline", "- Command: Place Order"]);
  });
});

describe("AdfDocument", () => {
  it("builds a heading with a link, a picture and a section", () => {
    const document = new AdfDocument()
      .heading(3, "Board", "https://example.org/b")
      .picture(ModelPicture.fromPng(pngOf(20, 10)))
      .section({ title: "Timeline", lines: ["a", "b"] })
      .toJSON();
    expect(document).toMatchObject({
      type: "doc",
      version: 1,
      content: [
        { type: "heading", content: [{ marks: [{ attrs: { href: "https://example.org/b" } }] }] },
        { type: "mediaSingle", content: [{ attrs: { type: "external", width: 10, height: 5 } }] },
        { type: "heading", attrs: { level: 4 } },
        { type: "bulletList", content: [{ type: "listItem" }, { type: "listItem" }] },
      ],
    });
  });

  it("cuts a long section and says how many lines it left out", () => {
    const lines = Array.from({ length: 205 }, (_, index) => `line ${index}`);
    const content = new AdfDocument().section({ title: "Timeline", lines }).toJSON()["content"] as {
      type: string;
      content?: unknown[];
    }[];
    expect(content[1]?.content).toHaveLength(200);
    expect(JSON.stringify(content[2])).toContain("… and 5 more.");
  });
});
