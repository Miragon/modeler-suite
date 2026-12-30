import "../../src/style/domain-storytelling.css";

import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler } from "../../src/index.js";
import { canvasSvg, mounts } from "./support/mount.js";
import { centreOf, clickOn, pressEscape } from "./support/pointer.js";

function toolEntry(modeler: CollaborativeDomainStoryModeler, action: string): HTMLElement {
  const entry = modeler.diagram.container.querySelector<HTMLElement>(
    `.djs-palette [data-action="${action}"]`,
  );
  if (!entry) throw new Error(`${action} is not in the palette`);
  return entry;
}

describe("the palette's tools (guide §5.5)", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("gives the palette's tools short titles and their keys as chips of their own", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const tools = [
      ...modeler.diagram.container.querySelectorAll<HTMLElement>(
        '.djs-palette [data-group="tools"] .entry',
      ),
    ].map((tool) => tool.getAttribute("data-action"));
    expect(tools).toEqual(["lasso-tool", "hand-tool", "space-tool"]);
    const palette = modeler.diagram.get<{
      getEntries(): Record<string, { title?: string; shortcut?: string }>;
    }>("palette");
    const entries = palette.getEntries();
    expect([entries["lasso-tool"], entries["hand-tool"], entries["space-tool"]]).toEqual([
      expect.objectContaining({ title: "Lasso", shortcut: "L" }),
      expect.objectContaining({ title: "Hand", shortcut: "H" }),
      expect.objectContaining({ title: "Space", shortcut: "S" }),
    ]);
  });

  it("shows the tools first, one line between two groups and plain names", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const palette = modeler.diagram.container.querySelector(".djs-palette")!;
    const groups = [...palette.querySelectorAll("[data-group]")];
    expect(groups.map((group) => group.getAttribute("data-group"))).toEqual([
      "tools",
      "actor",
      "workObject",
      "group",
    ]);
    expect(palette.querySelector(".separator")).toBeNull();
    const names = [...palette.querySelectorAll(".entry")].map((entry) =>
      entry.getAttribute("aria-label"),
    );
    expect(names).toEqual([
      ...["Lasso", "Hand", "Space"],
      ...["Person", "Group", "System"],
      ...["Document", "Folder", "Call", "Email", "Conversation", "Info"],
      "Group frame",
    ]);
  });

  it("arms the hand tool from its palette entry", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    clickOn(toolEntry(modeler, "hand-tool"), centreOf(canvasSvg(modeler)));
    expect(modeler.diagram.get<{ isActive(): boolean }>("handTool").isActive()).toBe(true);
    pressEscape();
  });

  it("arms the hand tool from its palette entry on a read-only story too (guide §13.5)", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    modeler.setReadOnly(true);
    clickOn(toolEntry(modeler, "hand-tool"), centreOf(canvasSvg(modeler)));
    expect(modeler.diagram.get<{ isActive(): boolean }>("handTool").isActive()).toBe(true);
    pressEscape();
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("draws the hand's glyph as egon-core draws the lasso's: a mask of the same size and colour", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const glyphOf = (action: string) => getComputedStyle(toolEntry(modeler, action), "::before");
    const hand = glyphOf("hand-tool");
    const lasso = glyphOf("lasso-tool");

    expect(hand.maskImage).toMatch(/^url\("data:image\/svg\+xml/);
    expect(hand.maskImage).not.toBe(lasso.maskImage);
    for (const property of ["width", "height", "backgroundColor", "maskSize"] as const)
      expect(hand[property], property).toBe(lasso[property]);
  });
});
