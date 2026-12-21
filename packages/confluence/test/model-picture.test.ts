import { describe, expect, it } from "vitest";
import { pngOf } from "./support.js";
import { ModelPicture } from "../src/core/index.js";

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
