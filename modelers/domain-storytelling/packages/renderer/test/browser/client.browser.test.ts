import "../../src/style/domain-storytelling.css";

import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Shape } from "diagram-js/lib/model/Types";
import type Clipboard from "diagram-js/lib/features/clipboard/Clipboard";
import type EditorActions from "diagram-js/lib/features/editor-actions/EditorActions";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Injector, ModuleDeclaration } from "didi";
import { EMPTY_DOCUMENT, EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import {
  CONTAINER_CLASS,
  createCollaborativeModeler,
  type CollaborativeDomainStoryModeler,
  type StoryReadOnly,
} from "../../src/index.js";
import { canvasSvg, hitOf, mounts } from "./support/mount.js";
import {
  centreOf,
  clickOn,
  doubleClickOn,
  keyboardClickOn,
  keyOn,
  pressOn,
} from "./support/pointer.js";
import { CANONICAL_TEXTS, FIRST_ACTIVITY, MOVIEGOER } from "./support/stories.js";

/** Records the injector of every editor session egon-core builds, and which ones it disposed. */
function sessionRecorder() {
  const built: Injector[] = [];
  const disposed = new Set<Injector>();
  const module: ModuleDeclaration = {
    __init__: ["testSessionRecorder"],
    testSessionRecorder: [
      "factory",
      [
        "injector",
        "eventBus",
        (injector: Injector, eventBus: { on(event: string, listener: () => void): void }) => {
          built.push(injector);
          eventBus.on("diagram.destroy", () => {
            disposed.add(injector);
          });
          return {};
        },
      ],
    ],
  };
  const live = () => built.filter((injector) => !disposed.has(injector));
  return { module, built, live };
}

function drawnIn(modeler: CollaborativeDomainStoryModeler): boolean {
  const container = modeler.diagram.get<Canvas>("canvas").getContainer();
  return modeler.diagram.container.contains(container);
}

describe("diagram: the live editor session", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("reads the session that draws into the container, through every kind of import", async () => {
    const recorder = sessionRecorder();
    const modeler = mounts.modeler({ additionalModules: [recorder.module] });
    const imports = [EXAMPLE_DOCUMENT, ...CANONICAL_TEXTS, EMPTY_DOCUMENT, "", EXAMPLE_DOCUMENT];
    for (const text of imports) {
      await modeler.importText(text);
      const injector = modeler.diagram.get<Injector>("injector");
      expect(drawnIn(modeler)).toBe(true);
      expect(recorder.built).toContain(injector);
      expect(recorder.live()).toContain(injector);
    }
    expect(modeler.diagram.get<ElementRegistry>("elementRegistry").get(MOVIEGOER)).toBeDefined();
  });

  it("stays on the live session after a rejected import", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    await expect(modeler.importText("{")).rejects.toThrow();
    expect(drawnIn(modeler)).toBe(true);
    expect(modeler.diagram.get<ElementRegistry>("elementRegistry").get(MOVIEGOER)).toBeDefined();
  });

  it("is there before the first import, as the shell reads it right after creating the modeler", () => {
    const modeler = createCollaborativeModeler();
    try {
      expect(modeler.diagram.container.classList.contains(CONTAINER_CLASS)).toBe(true);
      expect(modeler.diagram.get<Canvas>("canvas")).toBeDefined();
      expect(modeler.diagram.get("noSuchService", false)).toBeUndefined();
      expect(() => modeler.diagram.get("noSuchService")).toThrow();
    } finally {
      modeler.destroy();
    }
  });

  it("works when the host moves the container itself instead of calling attachTo", async () => {
    const modeler = createCollaborativeModeler();
    const slot = document.createElement("div");
    slot.style.cssText = "position: fixed; inset: 0 auto auto 0; width: 800px; height: 600px;";
    document.body.append(slot);
    try {
      slot.append(modeler.diagram.container);
      await modeler.importText(EXAMPLE_DOCUMENT);
      expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
      expect(slot.querySelector(`[data-element-id="${MOVIEGOER}"]`)).not.toBeNull();
    } finally {
      modeler.destroy();
      slot.remove();
    }
  });

  it("attaches once, to an element, and destroys twice without a throw", () => {
    const modeler = createCollaborativeModeler();
    const host = document.createElement("div");
    document.body.append(host);
    expect(() => modeler.attachTo(undefined as never)).toThrow();
    modeler.attachTo(host);
    expect(host.contains(modeler.diagram.container)).toBe(true);
    expect(() => modeler.attachTo(host)).toThrow();
    modeler.destroy();
    expect(host.contains(modeler.diagram.container)).toBe(false);
    expect(() => modeler.destroy()).not.toThrow();
    host.remove();
  });
});

describe("egon-core's version box", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("stays out of the canvas, whose bottom right corner holds the shell's zoom panel", async () => {
    const modeler = mounts.modeler();
    for (const text of [EXAMPLE_DOCUMENT, ...CANONICAL_TEXTS]) {
      await modeler.importText(text);
      expect(modeler.diagram.container.querySelector("[data-version-banner-mount]")).toBeNull();
    }
  });
});

function copyEverything(modeler: CollaborativeDomainStoryModeler): void {
  const registry = modeler.diagram.get<ElementRegistry>("elementRegistry");
  modeler.diagram
    .get<Selection>("selection")
    .select(registry.filter((element) => element.parent !== undefined));
  modeler.diagram.get<EditorActions>("editorActions").trigger("copy", {});
}

/** The ids the registry holds besides the root: what the canvas shows. */
function drawnIds(modeler: CollaborativeDomainStoryModeler): string[] {
  const registry = modeler.diagram.get<ElementRegistry>("elementRegistry");
  return registry
    .filter((element) => element.parent !== undefined && !element.id.endsWith("_label"))
    .map((element) => element.id)
    .sort();
}

function storyIds(text: string): string[] {
  const document = JSON.parse(text) as { domainStory: { businessObjects: { id: string }[] } };
  return document.domainStory.businessObjects.map((element) => element.id).sort();
}

// Miragon/egon-core#394, fixed in 0.6.0: a copy stopped `diagram.clear`, so the next import drew
// on top of the story before, or threw "element <id> already exists" for the same ids.
describe("an import after a copy", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("shows only the imported story, whether its ids are new or the same", async () => {
    const [, otherStory] = CANONICAL_TEXTS;
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    copyEverything(modeler);
    expect(modeler.diagram.get<Clipboard>("clipboard").isEmpty()).toBe(false);

    await modeler.importText(otherStory!);
    expect(drawnIds(modeler)).toEqual(storyIds(otherStory!));

    await modeler.importText(EXAMPLE_DOCUMENT);
    copyEverything(modeler);
    await modeler.importText(EXAMPLE_DOCUMENT.replace("Two seats", "Three seats"));
    await modeler.importText(EXAMPLE_DOCUMENT);
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(drawnIds(modeler)).toEqual(storyIds(EXAMPLE_DOCUMENT));
  });

  it("starts the imported story with an empty clipboard, which egon-core scopes to one story", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    copyEverything(modeler);
    await modeler.importText(EXAMPLE_DOCUMENT);
    expect(modeler.diagram.get<Clipboard>("clipboard").isEmpty()).toBe(true);
  });
});

interface DirectEditing {
  isActive(): boolean;
  cancel(): void;
  complete(): void;
}

function dragBy(modeler: CollaborativeDomainStoryModeler, id: string, dx: number): void {
  const hit = hitOf(modeler, id);
  const at = centreOf(hit);
  const pointer = pressOn(hit, at);
  pointer.moveTo({ clientX: at.clientX + dx, clientY: at.clientY + 20 }, modeler.diagram.container);
  pointer.release();
}

function paletteEntry(modeler: CollaborativeDomainStoryModeler, action: string): HTMLElement {
  const entry = modeler.diagram.container.querySelector<HTMLElement>(
    `.djs-palette [data-action="${action}"]`,
  );
  if (!entry) throw new Error(`${action} is not in the palette`);
  return entry;
}

// egon-core 0.6 ignores a stop of an event it relies on and reports it through `reportError`
// (ADR ARC-10): the suite's modules (live session, read-only lock, keyboard creation, palette
// tools, the version banner's no-op) must never stop one.
describe("egon-core's reportError", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("hears nothing from import, edit, the lock, keyboard creation, undo, redo and destroy", async () => {
    const modeler = mounts.modeler({
      freeArea: { insets: () => ({ top: 0, right: 320, bottom: 0, left: 48 }) },
    });
    await modeler.importText(EXAMPLE_DOCUMENT);
    const moviegoer = () =>
      modeler.diagram.get<ElementRegistry>("elementRegistry").get(MOVIEGOER) as Shape;
    const directEditing = modeler.diagram.get<DirectEditing>("directEditing");
    const lock = modeler.diagram.get<StoryReadOnly>("domainStoryReadOnly");

    modeler.diagram.get<Modeling>("modeling").moveElements([moviegoer()], { x: 40, y: 0 });
    dragBy(modeler, MOVIEGOER, 60);
    doubleClickOn(hitOf(modeler, MOVIEGOER));
    expect(directEditing.isActive()).toBe(true);
    directEditing.complete();
    clickOn(hitOf(modeler, MOVIEGOER)).release();
    doubleClickOn(hitOf(modeler, FIRST_ACTIVITY));

    lock.setReadOnly(true);
    const svg = canvasSvg(modeler);
    modeler.diagram.get<Canvas>("canvas").focus();
    dragBy(modeler, MOVIEGOER, 80);
    doubleClickOn(hitOf(modeler, MOVIEGOER));
    clickOn(hitOf(modeler, MOVIEGOER)).release();
    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    clickOn(paletteEntry(modeler, "domainStory-group")).release();
    modeler.diagram.get<Selection>("selection").select(moviegoer());
    for (const key of [
      { key: "Delete" },
      { key: "e" },
      { key: "v", ctrlKey: true },
      { key: "z", ctrlKey: true },
    ])
      keyOn(svg, key);
    await modeler.importText(modeler.exportText());
    lock.setReadOnly(false);

    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    expect(directEditing.isActive()).toBe(true);
    directEditing.cancel();
    keyboardClickOn(paletteEntry(modeler, "domainStory-workObjectDocument"));
    directEditing.complete();
    clickOn(paletteEntry(modeler, "hand-tool")).release();

    const commandStack = modeler.diagram.get<CommandStack>("commandStack");
    commandStack.undo();
    commandStack.undo();
    commandStack.redo();
    modeler.diagram.get<Canvas>("canvas").focus();
    keyOn(svg, { key: "z", ctrlKey: true });
    keyOn(svg, { key: "y", ctrlKey: true });

    copyEverything(modeler);
    await modeler.importText(EMPTY_DOCUMENT);
    await modeler.importText(EXAMPLE_DOCUMENT);
    await expect(modeler.importText("{")).rejects.toThrow();
    modeler.destroy();
  });

  it("hears an extension module that stops an event the core relies on", async () => {
    const pageReportError = globalThis.reportError;
    globalThis.reportError = () => undefined;
    try {
      const stopsChanges = {
        __init__: ["testStopsChanges"],
        testStopsChanges: [
          "factory",
          [
            "eventBus",
            (eventBus: EventBus) => {
              eventBus.on("elements.changed", 2000, () => false);
              return {};
            },
          ],
        ],
      };
      const modeler = mounts.modeler({ additionalModules: [stopsChanges] });
      await modeler.importText(EXAMPLE_DOCUMENT);
      modeler.diagram
        .get<Modeling>("modeling")
        .moveElements(
          [modeler.diagram.get<ElementRegistry>("elementRegistry").get(MOVIEGOER) as Shape],
          { x: 40, y: 0 },
        );
      mounts.unmountAll();
      expect(mounts.reportedErrors()).toEqual([
        expect.stringContaining("An extension module stopped elements.changed"),
      ]);
    } finally {
      globalThis.reportError = pageReportError;
    }
  });
});
