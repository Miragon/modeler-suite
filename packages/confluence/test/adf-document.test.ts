import { describe, expect, it } from "vitest";
import { pngOf } from "./support.js";
import { ModelPicture } from "../src/core/index.js";
import { AdfDocument } from "../src/server/index.js";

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
