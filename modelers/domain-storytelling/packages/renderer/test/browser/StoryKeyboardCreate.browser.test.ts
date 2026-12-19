import "../../src/style/domain-storytelling.css";

import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Shape } from "diagram-js/lib/model/Types";
import { EMPTY_DOCUMENT, EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler } from "../../src/index.js";
import { centreOf, clickOn, keyboardClickOn, pressEscape } from "./support/pointer.js";
import { mounts, canvasSvg } from "./support/mount.js";

interface DirectEditing {
  isActive(): boolean;
  getValue(): string;
  _active?: { element: Shape };
}

const ACTOR_ENTRY = '.djs-palette [data-action="domainStory-actorPerson"]';
const WORK_OBJECT_ENTRY = '.djs-palette [data-action="domainStory-workObjectDocument"]';

function entry(modeler: CollaborativeDomainStoryModeler, selector: string): HTMLElement {
  const found = modeler.diagram.container.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`${selector} is not in the palette`);
  return found;
}

function shapes(modeler: CollaborativeDomainStoryModeler): Shape[] {
  return modeler.diagram
    .get<ElementRegistry>("elementRegistry")
    .filter((element) => element.parent !== undefined && !("waypoints" in element)) as Shape[];
}

function centreOfShape(shape: Shape): { x: number; y: number } {
  return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
}

/** Free area: a toolbar of 48 px on the left and a panel of 320 px on the right. */
const INSETS = { top: 0, right: 320, bottom: 0, left: 48 };

describe("creating from the palette with the keyboard (guide §5.5)", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("places one element in the centre of the free area, selected, its label editor open", async () => {
    const modeler = mounts.modeler({ freeArea: { insets: () => INSETS } });
    await modeler.importText(EMPTY_DOCUMENT);
    const before = modeler.exportText();
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));

    keyboardClickOn(entry(modeler, ACTOR_ENTRY));

    const [created, ...others] = shapes(modeler);
    expect(others).toEqual([]);
    expect(created!.type).toBe("domainStory:actorPerson");
    const canvas = modeler.diagram.get<Canvas>("canvas");
    const { x, y, scale } = canvas.viewbox();
    const { width, height } = canvas.getSize();
    const expected = {
      x: x + (INSETS.left + (width - INSETS.left - INSETS.right) / 2) / scale,
      y: y + height / 2 / scale,
    };
    // diagram-js rounds a new shape's corner to whole pixels.
    expect(Math.abs(centreOfShape(created!).x - expected.x)).toBeLessThan(1);
    expect(Math.abs(centreOfShape(created!).y - expected.y)).toBeLessThan(1);
    expect(modeler.diagram.get<Selection>("selection").get()).toEqual([created]);
    const directEditing = modeler.diagram.get<DirectEditing>("directEditing");
    expect(directEditing.isActive()).toBe(true);
    expect(directEditing._active?.element).toBe(created);
    expect(changes).toBe(1);
    expect(modeler.exportText()).not.toBe(before);
  });

  it("is one undo step", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EMPTY_DOCUMENT);
    keyboardClickOn(entry(modeler, WORK_OBJECT_ENTRY));
    expect(shapes(modeler)).toHaveLength(1);
    modeler.diagram.get<DirectEditing & { cancel(): void }>("directEditing").cancel();
    modeler.diagram.get<CommandStack>("commandStack").undo();
    expect(shapes(modeler)).toEqual([]);
    expect(modeler.exportText()).toBe(EMPTY_DOCUMENT);
  });

  it("puts a second element down-right of the first instead of on top of it", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EMPTY_DOCUMENT);
    keyboardClickOn(entry(modeler, ACTOR_ENTRY));
    keyboardClickOn(entry(modeler, ACTOR_ENTRY));
    const [first, second] = shapes(modeler);
    expect(centreOfShape(second!).x - centreOfShape(first!).x).toBe(24);
    expect(centreOfShape(second!).y - centreOfShape(first!).y).toBe(24);
  });

  it("leaves a click of the pointer to diagram-js's create, which follows the pointer", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EMPTY_DOCUMENT);
    clickOn(entry(modeler, ACTOR_ENTRY));
    expect(shapes(modeler)).toEqual([]);
    expect(modeler.interaction.active()).toBe(true);
    pressEscape();
    expect(shapes(modeler)).toEqual([]);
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

  it("arms the hand tool from its palette entry", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    clickOn(entry(modeler, '.djs-palette [data-action="hand-tool"]'), centreOf(canvasSvg(modeler)));
    expect(modeler.diagram.get<{ isActive(): boolean }>("handTool").isActive()).toBe(true);
    pressEscape();
  });
});
