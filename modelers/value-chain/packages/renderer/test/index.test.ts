import { describe, expect, it } from "vitest";
// Loaded with the file: a first load of the renderer inside the case can outlast its timeout.
import * as renderer from "../src/index.js";

describe("the chrome content for hosts", () => {
  it("leaves the keyboard shortcuts dialog and the PNG export to the shell (#257)", () => {
    expect(renderer).not.toHaveProperty("createShortcutsDialog");
    expect(renderer).not.toHaveProperty("svgToPng");
  });
});
