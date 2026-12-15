import type { EditorPlatform } from "@miragon/modeler-confluence";
import { describe, expect, it, vi } from "vitest";
import { openRelativeMapLink } from "../src/relative-link.js";

function platformWith(openModelTitled: EditorPlatform["openModelTitled"]) {
  const show = vi.fn();
  const platform: EditorPlatform = {
    openExternalLink: vi.fn(),
    openModelTitled: vi.fn(openModelTitled),
    flags: { show },
  };
  return { platform, show };
}

describe("openRelativeMapLink", () => {
  it("opens the space's map titled as the file the address names, without a flag", async () => {
    const { platform, show } = platformWith(async () => true);
    await openRelativeMapLink(platform, "../maps/Tea Shop.wmap");
    expect(platform.openModelTitled).toHaveBeenCalledWith("Tea Shop");
    expect(show).not.toHaveBeenCalled();
  });

  it("says that Confluence holds no files when the space has no map of that title", async () => {
    const { platform, show } = platformWith(async () => false);
    await openRelativeMapLink(platform, "kettle.owm");
    expect(platform.openModelTitled).toHaveBeenCalledWith("kettle");
    expect(show).toHaveBeenCalledWith(
      "info",
      'Confluence holds no files, and no Wardley map in this space is titled "kettle".',
    );
  });

  it("looks up no map for an address that names no map file, as VS Code opens none", async () => {
    const { platform, show } = platformWith(async () => true);
    await openRelativeMapLink(platform, "docs/notes.md");
    expect(platform.openModelTitled).not.toHaveBeenCalled();
    expect(show).toHaveBeenCalledWith(
      "info",
      '"docs/notes.md" is not a map. Only .wmap and .owm files open from a map link.',
    );
  });

  it("says that the map couldn't be looked up when Confluence fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { platform, show } = platformWith(async () => {
      throw new Error("HTTP 429");
    });
    await openRelativeMapLink(platform, "./kettle.wmap");
    expect(show).toHaveBeenCalledWith(
      "error",
      'Couldn\'t look for the Wardley map "kettle" in this space. Try again in a moment.',
    );
  });
});
