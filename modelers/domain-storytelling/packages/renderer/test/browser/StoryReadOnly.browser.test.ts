import "../../src/style/domain-storytelling.css";

import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Shape } from "diagram-js/lib/model/Types";
import { EMPTY_DOCUMENT, EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import Diagram from "diagram-js";
import { DOCUMENT_LOCK } from "@miragon/modeler-diagram-js";
import { afterEach, describe, expect, it } from "vitest";
import {
  READ_ONLY_CHANGED_EVENT,
  VIEWER_CLASS,
  type CollaborativeDomainStoryModeler,
  type StoryReadOnly,
} from "../../src/index.js";
import { STORY_CLIENT_STATE, type StoryClientState } from "../../src/model/index.js";
import { storyReadOnlyModule } from "../../src/read-only/index.js";
import {
  centreOf,
  clickOn,
  doubleClickOn,
  keyboardClickOn,
  keyOn,
  pressOn,
} from "./support/pointer.js";
import { mounts, canvasSvg, hitOf } from "./support/mount.js";
import { FIRST_ACTIVITY, MOVIEGOER } from "./support/stories.js";

interface Toggle {
  isActive(): boolean;
}

function lockOf(modeler: CollaborativeDomainStoryModeler): StoryReadOnly {
  return modeler.diagram.get<StoryReadOnly>("domainStoryReadOnly");
}

async function lockedModeler(): Promise<CollaborativeDomainStoryModeler> {
  const modeler = mounts.modeler();
  await modeler.importText(EXAMPLE_DOCUMENT);
  lockOf(modeler).setReadOnly(true);
  return modeler;
}

function moviegoer(modeler: CollaborativeDomainStoryModeler): Shape {
  return modeler.diagram.get<ElementRegistry>("elementRegistry").get(MOVIEGOER) as Shape;
}

function paletteEntry(modeler: CollaborativeDomainStoryModeler, action: string): HTMLElement {
  const entry = modeler.diagram.container.querySelector<HTMLElement>(
    `.djs-palette [data-action="${action}"]`,
  );
  if (!entry) throw new Error(`${action} is not in the palette`);
  return entry;
}

function focusedCanvas(modeler: CollaborativeDomainStoryModeler): SVGSVGElement {
  modeler.diagram.get<Canvas>("canvas").focus();
  return canvasSvg(modeler);
}

function numberingPopupOpen(modeler: CollaborativeDomainStoryModeler): boolean {
  return modeler.diagram.container.querySelector("[data-numbering-popup-mount]") !== null;
}

describe("the read-only lock", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("vetoes a move by the pointer", async () => {
    const modeler = await lockedModeler();
    const hit = hitOf(modeler, MOVIEGOER);
    const at = centreOf(hit);
    const pointer = pressOn(hit, at);
    pointer.moveTo(
      { clientX: at.clientX + 80, clientY: at.clientY + 60 },
      modeler.diagram.container,
    );
    pointer.release();
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("keeps the context pad shut and leaves selection working", async () => {
    const modeler = await lockedModeler();
    clickOn(hitOf(modeler, MOVIEGOER)).release();
    modeler.diagram.get<Selection>("selection").select(moviegoer(modeler));
    expect(modeler.diagram.get<Selection>("selection").get()).toEqual([moviegoer(modeler)]);
    expect(modeler.diagram.get<{ isOpen(): boolean }>("contextPad").isOpen()).toBe(false);
  });

  it("keeps the label editor and the activity popup shut, by double click and by E", async () => {
    const modeler = await lockedModeler();
    doubleClickOn(hitOf(modeler, MOVIEGOER));
    expect(modeler.diagram.get<Toggle>("directEditing").isActive()).toBe(false);
    doubleClickOn(hitOf(modeler, FIRST_ACTIVITY));
    expect(numberingPopupOpen(modeler)).toBe(false);
    modeler.diagram.get<Selection>("selection").select(moviegoer(modeler));
    keyOn(focusedCanvas(modeler), { key: "e" });
    expect(modeler.diagram.get<Toggle>("directEditing").isActive()).toBe(false);
  });

  it("ignores the editing keys: Delete, Backspace, paste, undo", async () => {
    const modeler = await lockedModeler();
    modeler.diagram.get<Selection>("selection").select(moviegoer(modeler));
    const svg = focusedCanvas(modeler);
    keyOn(svg, { key: "Delete" });
    keyOn(svg, { key: "Backspace" });
    keyOn(svg, { key: "c", ctrlKey: true });
    keyOn(svg, { key: "v", ctrlKey: true });
    keyOn(svg, { key: "d", ctrlKey: true });
    keyOn(svg, { key: "x", ctrlKey: true });
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("refuses undo by key, past edits included", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    modeler.diagram
      .get<{ moveElements(elements: Shape[], delta: { x: number; y: number }): void }>("modeling")
      .moveElements([moviegoer(modeler)], { x: 40, y: 0 });
    const moved = modeler.exportText();
    lockOf(modeler).setReadOnly(true);
    const svg = focusedCanvas(modeler);
    keyOn(svg, { key: "z", ctrlKey: true });
    keyOn(svg, { key: "y", ctrlKey: true });
    expect(modeler.exportText()).toBe(moved);
  });

  it("keeps the palette's creating entries shut, by pointer and by keyboard, and the lasso open", async () => {
    const modeler = await lockedModeler();
    clickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    expect(modeler.interaction.active()).toBe(false);
    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    keyboardClickOn(paletteEntry(modeler, "domainStory-group"));
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    clickOn(paletteEntry(modeler, "lasso-tool"));
    expect(modeler.diagram.get<Toggle>("lassoTool").isActive()).toBe(true);
  });

  it("closes what was open when it comes: the label editor and the activity popup", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    doubleClickOn(hitOf(modeler, MOVIEGOER));
    expect(modeler.diagram.get<Toggle>("directEditing").isActive()).toBe(true);
    lockOf(modeler).setReadOnly(true);
    expect(modeler.diagram.get<Toggle>("directEditing").isActive()).toBe(false);
    lockOf(modeler).setReadOnly(false);
    doubleClickOn(hitOf(modeler, FIRST_ACTIVITY));
    expect(numberingPopupOpen(modeler)).toBe(true);
    lockOf(modeler).setReadOnly(true);
    expect(numberingPopupOpen(modeler)).toBe(false);
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("holds through imports and is lifted again", async () => {
    const modeler = await lockedModeler();
    await modeler.importText(EMPTY_DOCUMENT);
    await modeler.importText(EXAMPLE_DOCUMENT);
    expect(lockOf(modeler).isReadOnly()).toBe(true);
    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    lockOf(modeler).setReadOnly(false);
    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    expect(modeler.exportText()).not.toBe(EXAMPLE_DOCUMENT);
  });

  // egon-core builds a session anew for an import's rehearsal, an export and an import it cannot
  // apply in place, each with its own lock over the client's shared state.
  it("holds in every session of the client, a session built while it holds included", () => {
    const state: StoryClientState = { readOnly: false, lockedForGood: false, freeArea: undefined };
    const containers: HTMLElement[] = [];
    const session = () => {
      const container = document.body.appendChild(document.createElement("div"));
      containers.push(container);
      return new Diagram({
        canvas: { container },
        modules: [storyReadOnlyModule, { [STORY_CLIENT_STATE]: ["value", state] }],
      });
    };
    const first = session();
    first.get<StoryReadOnly>("domainStoryReadOnly").setReadOnly(true);
    const second = session();
    const lock = second.get<StoryReadOnly>("domainStoryReadOnly");
    expect(lock.isReadOnly()).toBe(true);
    expect(lock.isLockedBy(DOCUMENT_LOCK)).toBe(true);
    const seen: boolean[] = [];
    second
      .get<EventBus>("eventBus")
      .on(
        READ_ONLY_CHANGED_EVENT,
        (event: { readOnly: boolean }) => void seen.push(event.readOnly),
      );
    lock.setReadOnly(false);
    expect(seen).toEqual([false]);
    expect(first.get<StoryReadOnly>("domainStoryReadOnly").isReadOnly()).toBe(false);
    for (const diagram of [first, second]) diagram.destroy();
    for (const container of containers) container.remove();
  });

  it("tells when it changes, once per change", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const seen: boolean[] = [];
    modeler.diagram
      .get<EventBus>("eventBus")
      .on(
        READ_ONLY_CHANGED_EVENT,
        (event: { readOnly: boolean }) => void seen.push(event.readOnly),
      );
    lockOf(modeler).setReadOnly(true);
    lockOf(modeler).setReadOnly(true);
    lockOf(modeler).setReadOnly(false);
    expect(seen).toEqual([true, false]);
  });

  it("holds a viewer for good, which shows no palette", async () => {
    const viewer = mounts.viewer();
    await viewer.importText(EXAMPLE_DOCUMENT);
    expect(viewer.meta.editable).toBe(false);
    lockOf(viewer).setReadOnly(false);
    expect(lockOf(viewer).isReadOnly()).toBe(true);
    expect(viewer.diagram.container.classList.contains(VIEWER_CLASS)).toBe(true);
    const palette = viewer.diagram.container.querySelector(".djs-palette");
    expect(palette === null || getComputedStyle(palette).display === "none").toBe(true);
    keyboardClickOn(paletteEntry(viewer, "domainStory-actorPerson"));
    const svg = focusedCanvas(viewer);
    viewer.diagram.get<Selection>("selection").select(moviegoer(viewer));
    keyOn(svg, { key: "Delete" });
    expect(viewer.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(viewer.diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
  });
});
