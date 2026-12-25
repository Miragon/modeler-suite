import "../../src/style/domain-storytelling.css";

import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import { mounts } from "./support/mount.js";

const ENTRY_COLOUR = "rgb(1, 2, 3)";

/** egon-core 0.6 names an icon of the icon set `egon-icon-<name>`, a built-in glyph `icon-domain-story-<glyph>`. */
describe("the palette's icons against egon-core's class names", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("paint every icon, of the icon set and built in, in the colour of its entry", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const palette = modeler.diagram.container.querySelector(".djs-palette");
    const entries = [...(palette?.querySelectorAll<HTMLElement>(".entry") ?? [])];
    const iconSetEntries = entries.filter((entry) => /\begon-icon-/.test(entry.className));
    const glyphEntries = entries.filter((entry) => /\bicon-domain-story-/.test(entry.className));
    expect(iconSetEntries.map((entry) => entry.className)).toEqual(
      expect.arrayContaining([expect.stringContaining("egon-icon-Person")]),
    );
    expect(glyphEntries).not.toEqual([]);
    for (const entry of [...iconSetEntries, ...glyphEntries]) {
      entry.style.color = ENTRY_COLOUR;
      expect(getComputedStyle(entry, "::before").backgroundColor, entry.className).toBe(
        ENTRY_COLOUR,
      );
    }
  });
});
