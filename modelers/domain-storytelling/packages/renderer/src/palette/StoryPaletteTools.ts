import type Palette from "diagram-js/lib/features/palette/Palette";
import type HandTool from "diagram-js/lib/features/hand-tool/HandTool";
import type { PaletteEntries, PaletteEntry } from "diagram-js/lib/features/palette/PaletteProvider";

/** After egon-core's provider (diagram-js's default 1000), so its entries are there to adjust. */
const AFTER_EGON_CORE = 500;

/** What the suite's chrome reads of a tool entry: a short title and its key as a chip of its own. */
const TOOL_TITLES: Readonly<Record<string, { title: string; shortcut: string }>> = {
  "lasso-tool": { title: "Lasso", shortcut: "L" },
  "hand-tool": { title: "Hand", shortcut: "H" },
  "space-tool": { title: "Space", shortcut: "S" },
};

/**
 * The palette's tools as the suite's chrome shows them (guide §5.5): Lasso, Hand and Space in the
 * group `tools`, each with a short title and its key as a separate `shortcut`. egon-core binds H to
 * the hand tool but offers it in no entry, so this adds one.
 */
export default class StoryPaletteTools {
  static $inject = ["palette", "handTool"];

  constructor(
    palette: Palette,
    private readonly handTool: HandTool,
  ) {
    palette.registerProvider(AFTER_EGON_CORE, this);
  }

  getPaletteEntries(): (entries: PaletteEntries) => PaletteEntries {
    return (entries) => {
      const adjusted: PaletteEntries = {};
      for (const [id, entry] of Object.entries(entries)) {
        adjusted[id] = StoryPaletteTools.#retitled(id, entry);
        if (id === "lasso-tool")
          adjusted["hand-tool"] = StoryPaletteTools.#retitled("hand-tool", this.handEntry());
      }
      return adjusted;
    };
  }

  private handEntry(): PaletteEntry {
    return {
      group: "tools",
      className: "bpmn-icon-hand-tool",
      title: "Hand",
      action: {
        click: (event: Event) => this.handTool.activateHand(event, false, false),
      },
    };
  }

  static #retitled(id: string, entry: PaletteEntry): PaletteEntry {
    const tool = TOOL_TITLES[id];
    return tool ? { ...entry, ...tool } : entry;
  }
}
