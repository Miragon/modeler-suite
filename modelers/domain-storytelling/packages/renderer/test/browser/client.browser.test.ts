import "../../src/style/domain-storytelling.css";

import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Shape } from "diagram-js/lib/model/Types";
import type Clipboard from "diagram-js/lib/features/clipboard/Clipboard";
import type CopyPaste from "diagram-js/lib/features/copy-paste/CopyPaste";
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
} from "../../src/index.js";
import { TestDialogChrome } from "./support/dialog-chrome.js";
import { canvasSvg, hitOf, mounts } from "./support/mount.js";
import {
  centreOf,
  clickOn,
  doubleClickOn,
  keyboardClickOn,
  keyOn,
  pressEscape,
  pressOn,
} from "./support/pointer.js";
import { CANONICAL_TEXTS, FIRST_ACTIVITY, MOVIEGOER } from "./support/stories.js";

type SessionPurpose = "live" | "rehearsal" | "visualExport";

interface Current<T> {
  readonly current: T;
}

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
        (injector: Injector, eventBus: EventBus) => {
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
      expect(injector.get<Current<SessionPurpose>>("editorSessionPurpose").current).toBe("live");
    }
    expect(moviegoer(modeler)).toBeDefined();
  });

  it("stays on the live session through a visual export, which egon-core draws in a session of its own", async () => {
    const recorder = sessionRecorder();
    const modeler = mounts.modeler({ additionalModules: [recorder.module] });
    await modeler.importText(EXAMPLE_DOCUMENT);
    const live = modeler.diagram.get<Injector>("injector");
    const before = recorder.built.length;

    await modeler.extensions.exportSVG();

    expect(recorder.built.length).toBeGreaterThan(before);
    expect(modeler.diagram.get<Injector>("injector")).toBe(live);
  });

  it("stays on the live session after a rejected import", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    await expect(modeler.importText("{")).rejects.toThrow();
    expect(drawnIn(modeler)).toBe(true);
    expect(moviegoer(modeler)).toBeDefined();
  });

  it("hands out the live session's services as they are", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const injector = modeler.diagram.get<Injector>("injector");

    for (const name of ["canvas", "zoomScroll", "eventBus", "elementRegistry"])
      expect(modeler.diagram.get(name)).toBe(injector.get(name));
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

function copyOne(modeler: CollaborativeDomainStoryModeler, id: string): void {
  const registry = modeler.diagram.get<ElementRegistry>("elementRegistry");
  modeler.diagram.get<Selection>("selection").select(registry.get(id)!);
  modeler.diagram.get<EditorActions>("editorActions").trigger("copy", {});
}

/** Pastes onto the canvas at a point, as the drop of a paste does. */
function pasteAt(modeler: CollaborativeDomainStoryModeler): void {
  modeler.diagram.get<CopyPaste>("copyPaste").paste({
    element: modeler.diagram.get<Canvas>("canvas").getRootElement(),
    point: { x: 900, y: 600 },
  } as never);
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

function namesOfType(text: string, type: string): string[] {
  const document = JSON.parse(text) as {
    domainStory: { businessObjects: { type: string; name?: string }[] };
  };
  return document.domainStory.businessObjects
    .filter((element) => element.type === type)
    .map((element) => element.name ?? "")
    .sort();
}

/** The example with an icon set that has no artwork for its actors. */
function withoutActorArtwork(text: string): string {
  const document = JSON.parse(text) as { iconSet: { actors: Record<string, string> } };
  document.iconSet.actors = {};
  return JSON.stringify(document, null, 2);
}

// Miragon/egon-core#394, fixed in 0.6.0: a copy stopped `diagram.clear`, so the next import drew
// on top of the story before, or threw "element <id> already exists" for the same ids. Since
// 0.7.0 what was copied belongs to the client and outlives every import (egon-core#469).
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

  it("keeps what was copied across the host's import of the same story, as VS Code's undo does", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    copyOne(modeler, MOVIEGOER);
    const changes: string[] = [];
    modeler.onContentChanged(() => changes.push(modeler.exportText()));

    await modeler.importText(EXAMPLE_DOCUMENT);
    pasteAt(modeler);

    expect(namesOfType(modeler.exportText(), "domainStory:actorPerson")).toEqual(
      [...namesOfType(EXAMPLE_DOCUMENT, "domainStory:actorPerson"), "Moviegoer"].sort(),
    );
    expect(changes).toHaveLength(1);
    modeler.diagram.get<CommandStack>("commandStack").undo();
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("pastes nothing into a story without artwork for the copied icons, and keeps the copy", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    copyEverything(modeler);
    const withoutArtwork = withoutActorArtwork(EXAMPLE_DOCUMENT);
    await modeler.importText(withoutArtwork);
    const exported = modeler.exportText();
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));

    pasteAt(modeler);

    expect(modeler.exportText()).toBe(exported);
    expect(changes).toBe(0);
    expect(modeler.diagram.get<Clipboard>("clipboard").isEmpty()).toBe(false);
  });

  it("keeps what was copied across an import of another story that has the copied icons", async () => {
    const [, otherStory] = CANONICAL_TEXTS;
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    copyOne(modeler, MOVIEGOER);

    await modeler.importText(otherStory!);
    pasteAt(modeler);

    expect(drawnIds(modeler)).toHaveLength(storyIds(otherStory!).length + 1);
  });
});

interface LabelEditor {
  isActive(): boolean;
  activate(element: unknown): boolean;
  cancel(): void;
  complete(): void;
  $textbox: HTMLElement;
  _active?: { element: Shape };
}

interface ZoomScroll {
  stepZoom(direction: number): void;
}

function labelEditor(modeler: CollaborativeDomainStoryModeler): LabelEditor {
  return modeler.diagram.get<LabelEditor>("directEditing");
}

/** Opens the moviegoer's label editor and types after its label, uncommitted. */
function typeIntoLabel(modeler: CollaborativeDomainStoryModeler, typed: string): HTMLElement {
  expect(labelEditor(modeler).activate(moviegoer(modeler))).toBe(true);
  const content = labelEditor(modeler).$textbox.querySelector<HTMLElement>(
    ".djs-direct-editing-content",
  )!;
  content.innerText = `${content.innerText}${typed}`;
  return content;
}

function editedText(modeler: CollaborativeDomainStoryModeler): string | undefined {
  return labelEditor(modeler).$textbox.querySelector<HTMLElement>(".djs-direct-editing-content")
    ?.innerText;
}

// egon-core#463, in egon-core since 0.7.0: the shell's zoom panel, its keys, its fit and its refit
// after a resize are the host's view changes, which the contract's law L5 says never commit what
// the user has open.
describe("diagram: the host's view changes", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  const hostViewChanges: Array<[string, (modeler: CollaborativeDomainStoryModeler) => void]> = [
    ["canvas.zoom(level)", (modeler) => modeler.diagram.get<Canvas>("canvas").zoom(1.7)],
    [
      "canvas.zoom('fit-viewport')",
      (modeler) => void modeler.diagram.get<Canvas>("canvas").zoom("fit-viewport"),
    ],
    [
      "canvas.viewbox(box)",
      (modeler) =>
        void modeler.diagram
          .get<Canvas>("canvas")
          .viewbox({ x: -200, y: -150, width: 800, height: 600 }),
    ],
    [
      "canvas.scroll(delta)",
      (modeler) => void modeler.diagram.get<Canvas>("canvas").scroll({ dx: 40, dy: 30 }),
    ],
    ["canvas.resized()", (modeler) => modeler.diagram.get<Canvas>("canvas").resized()],
    [
      "zoomScroll.stepZoom(1)",
      (modeler) => modeler.diagram.get<ZoomScroll>("zoomScroll").stepZoom(1),
    ],
  ];

  it.each(hostViewChanges)(
    "%s through diagram.get keeps the open label editor with its input, uncommitted",
    async (_name, change) => {
      const modeler = mounts.modeler();
      await modeler.importText(EXAMPLE_DOCUMENT);
      typeIntoLabel(modeler, "Edited");

      change(modeler);

      expect(labelEditor(modeler).isActive()).toBe(true);
      expect(editedText(modeler)).toBe("MoviegoerEdited");
      expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    },
  );

  it("a read of the view leaves the label editor alone", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const content = typeIntoLabel(modeler, "Edited");
    const canvas = modeler.diagram.get<Canvas>("canvas");

    canvas.zoom();
    canvas.viewbox();
    canvas.getSize();

    expect(labelEditor(modeler).$textbox.querySelector(".djs-direct-editing-content")).toBe(
      content,
    );
  });

  it("a view change an extension module makes counts as the host's too, and keeps the label editor open", async () => {
    const canvases: Array<{ purpose: Current<SessionPurpose>; canvas: Canvas }> = [];
    const viewChanger: ModuleDeclaration = {
      __init__: ["testViewChanger"],
      testViewChanger: [
        "factory",
        [
          "editorSessionPurpose",
          "canvas",
          (purpose: Current<SessionPurpose>, canvas: Canvas) => {
            canvases.push({ purpose, canvas });
            return {};
          },
        ],
      ],
    };
    const modeler = mounts.modeler({ additionalModules: [viewChanger] });
    await modeler.importText(EXAMPLE_DOCUMENT);
    typeIntoLabel(modeler, "Edited");
    const moduleCanvas = canvases
      .filter(({ purpose }) => purpose.current === "live")
      .at(-1)!.canvas;

    moduleCanvas.zoom(1.7);

    expect(labelEditor(modeler).isActive()).toBe(true);
    expect(editedText(modeler)).toBe("MoviegoerEdited");
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("the user's own wheel on the canvas still commits it", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    typeIntoLabel(modeler, "Edited");

    modeler.diagram
      .get<Canvas>("canvas")
      .getContainer()
      .dispatchEvent(
        new WheelEvent("wheel", {
          ...centreOf(canvasSvg(modeler)),
          deltaY: 40,
          bubbles: true,
          cancelable: true,
        }),
      );

    expect(labelEditor(modeler).isActive()).toBe(false);
    expect(modeler.exportText()).toContain('"name": "MoviegoerEdited"');
  });
});

// egon-core#462, in egon-core since 0.7.0: the shell's viewport tells an import's view changes
// from the user's by these events, and its empty-file hint follows `import.done`.
describe("importText: diagram-js's import events on the live session", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  function recordImportEvents(modeler: CollaborativeDomainStoryModeler): string[] {
    const fired: string[] = [];
    const eventBus = modeler.diagram.get<EventBus>("eventBus");
    eventBus.on(
      ["import.render.start", "import.done", "shape.added"],
      (event: { type: string; error?: unknown }) => {
        const name =
          event.type === "import.done" && event.error ? "import.done (error)" : event.type;
        if (fired.at(-1) !== name) fired.push(name);
      },
    );
    return fired;
  }

  it("fires import.render.start before the story is drawn and import.done after it", async () => {
    const modeler = mounts.modeler();
    await modeler.importText("");
    const fired = recordImportEvents(modeler);

    await modeler.importText(EXAMPLE_DOCUMENT);

    expect(fired).toEqual(["import.render.start", "shape.added", "import.done"]);
  });

  it("fires import.done with the error of a rejected import", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const fired = recordImportEvents(modeler);

    await expect(modeler.importText("{")).rejects.toThrow();

    expect(fired).toEqual(["import.render.start", "import.done (error)"]);
  });
});

function centreOfShape(shape: Shape): { x: number; y: number } {
  return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
}

function shapes(modeler: CollaborativeDomainStoryModeler): Shape[] {
  return modeler.diagram
    .get<ElementRegistry>("elementRegistry")
    .filter((element) => element.parent !== undefined && !("waypoints" in element)) as Shape[];
}

/** Free area: a toolbar of 48 px on the left and a panel of 320 px on the right. */
const INSETS = { top: 0, right: 320, bottom: 0, left: 48 };

// egon-core#467, in egon-core since 0.7.0 (its ADR EDT-10).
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

    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));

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
    expect(labelEditor(modeler).isActive()).toBe(true);
    expect(labelEditor(modeler)._active?.element).toBe(created);
    expect(changes).toBe(1);
    expect(modeler.exportText()).not.toBe(before);
  });

  it("is one undo step", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EMPTY_DOCUMENT);
    keyboardClickOn(paletteEntry(modeler, "domainStory-workObjectDocument"));
    expect(shapes(modeler)).toHaveLength(1);
    labelEditor(modeler).cancel();
    modeler.diagram.get<CommandStack>("commandStack").undo();
    expect(shapes(modeler)).toEqual([]);
    expect(modeler.exportText()).toBe(EMPTY_DOCUMENT);
  });

  it("puts a second element down-right of the first instead of on top of it", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EMPTY_DOCUMENT);
    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    const [first, second] = shapes(modeler);
    // egon-core's step is 20 diagram units; the guide's §5.5 says 24 (Miragon/egon-core#497).
    expect(centreOfShape(second!).x - centreOfShape(first!).x).toBe(20);
    expect(centreOfShape(second!).y - centreOfShape(first!).y).toBe(20);
  });

  it("leaves a click of the pointer to diagram-js's create, which follows the pointer", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EMPTY_DOCUMENT);
    clickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    expect(shapes(modeler)).toEqual([]);
    expect(modeler.interaction.active()).toBe(true);
    pressEscape();
    expect(shapes(modeler)).toEqual([]);
  });
});

interface Toggle {
  isActive(): boolean;
}

async function lockedModeler(): Promise<CollaborativeDomainStoryModeler> {
  const modeler = mounts.modeler();
  await modeler.importText(EXAMPLE_DOCUMENT);
  modeler.setReadOnly(true);
  return modeler;
}

function focusedCanvas(modeler: CollaborativeDomainStoryModeler): SVGSVGElement {
  modeler.diagram.get<Canvas>("canvas").focus();
  return canvasSvg(modeler);
}

function numberingPopupOpen(modeler: CollaborativeDomainStoryModeler): boolean {
  return modeler.diagram.container.querySelector("[data-numbering-popup-mount]") !== null;
}

// egon-core#460 and #464, in egon-core since 0.7.0 (its ADR EDT-11): the IDE editor locks the canvas
// while the file is invalid or read-only (guide §13.5).
describe("the arrow keys", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  async function withTheMoviegoerSelected(): Promise<CollaborativeDomainStoryModeler> {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    modeler.diagram.get<Selection>("selection").select(moviegoer(modeler));
    return modeler;
  }

  function placeOf(modeler: CollaborativeDomainStoryModeler): { x: number; y: number } {
    const { x, y } = moviegoer(modeler);
    return { x, y };
  }

  it("move the selection by a pixel, with Shift by ten, each press one undo step", async () => {
    const modeler = await withTheMoviegoerSelected();
    const { x, y } = placeOf(modeler);

    keyOn(canvasSvg(modeler), { key: "ArrowRight" });
    expect(placeOf(modeler)).toEqual({ x: x + 1, y });
    keyOn(canvasSvg(modeler), { key: "ArrowDown", shiftKey: true });
    expect(placeOf(modeler)).toEqual({ x: x + 1, y: y + 10 });

    const commandStack = modeler.diagram.get<CommandStack>("commandStack");
    commandStack.undo();
    expect(placeOf(modeler)).toEqual({ x: x + 1, y });
    commandStack.undo();
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(commandStack.canUndo()).toBe(false);
  });

  it("move the canvas with Ctrl, not the selection", async () => {
    const modeler = await withTheMoviegoerSelected();
    const canvas = modeler.diagram.get<Canvas>("canvas");
    const before = canvas.viewbox();

    keyOn(canvasSvg(modeler), { key: "ArrowRight", ctrlKey: true });

    expect(canvas.viewbox().x).not.toBe(before.x);
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("move everything that is selected, the activities and a group with its members", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const registry = modeler.diagram.get<ElementRegistry>("elementRegistry");
    const placeOfShape = (id: string) => {
      const { x, y } = registry.get(id) as Shape;
      return { x, y };
    };
    const ids = [MOVIEGOER, "shape_box_office", "shape_cashier"];
    const before = ids.map(placeOfShape);
    keyOn(canvasSvg(modeler), { key: "a", ctrlKey: true });

    keyOn(canvasSvg(modeler), { key: "ArrowLeft", shiftKey: true });

    expect(ids.map(placeOfShape)).toEqual(before.map(({ x, y }) => ({ x: x - 10, y })));
    modeler.diagram.get<CommandStack>("commandStack").undo();
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("move nothing on a read-only story", async () => {
    const modeler = await withTheMoviegoerSelected();
    modeler.setReadOnly(true);
    keyOn(canvasSvg(modeler), { key: "ArrowRight" });
    keyOn(canvasSvg(modeler), { key: "ArrowRight", shiftKey: true });
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(modeler.diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
  });
});

describe("the read-only lock: setReadOnly", () => {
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
    expect(labelEditor(modeler).isActive()).toBe(false);
    doubleClickOn(hitOf(modeler, FIRST_ACTIVITY));
    expect(numberingPopupOpen(modeler)).toBe(false);
    modeler.diagram.get<Selection>("selection").select(moviegoer(modeler));
    keyOn(focusedCanvas(modeler), { key: "e" });
    expect(labelEditor(modeler).isActive()).toBe(false);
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
    modeler.diagram.get<Modeling>("modeling").moveElements([moviegoer(modeler)], { x: 40, y: 0 });
    const moved = modeler.exportText();
    modeler.setReadOnly(true);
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
    pressEscape();
  });

  it("closes what was open when it comes: the label editor and the activity popup", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    doubleClickOn(hitOf(modeler, MOVIEGOER));
    expect(labelEditor(modeler).isActive()).toBe(true);
    modeler.setReadOnly(true);
    expect(labelEditor(modeler).isActive()).toBe(false);
    modeler.setReadOnly(false);
    doubleClickOn(hitOf(modeler, FIRST_ACTIVITY));
    expect(numberingPopupOpen(modeler)).toBe(true);
    modeler.setReadOnly(true);
    expect(numberingPopupOpen(modeler)).toBe(false);
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
  });

  it("holds through imports and is lifted again", async () => {
    const modeler = await lockedModeler();
    await modeler.importText(EMPTY_DOCUMENT);
    await modeler.importText(EXAMPLE_DOCUMENT);
    expect(modeler.isReadOnly()).toBe(true);
    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    modeler.setReadOnly(false);
    expect(modeler.isReadOnly()).toBe(false);
    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    expect(modeler.exportText()).not.toBe(EXAMPLE_DOCUMENT);
  });

  it("holds in every session egon-core builds while it holds, which an extension module reads", async () => {
    const seen: Array<[SessionPurpose, boolean]> = [];
    const recorder: ModuleDeclaration = {
      __init__: ["testReadOnlyRecorder"],
      testReadOnlyRecorder: [
        "factory",
        [
          "editorSessionPurpose",
          "editorReadOnly",
          (purpose: Current<SessionPurpose>, readOnly: Current<boolean>) => {
            seen.push([purpose.current, readOnly.current]);
            return {};
          },
        ],
      ],
    };
    const modeler = mounts.modeler({ additionalModules: [recorder] });
    await modeler.importText(EXAMPLE_DOCUMENT);
    modeler.setReadOnly(true);
    seen.length = 0;

    await modeler.importText(CANONICAL_TEXTS[1]!);
    await modeler.extensions.exportSVG();

    expect(seen.map(([purpose]) => purpose)).toContain("visualExport");
    expect(seen.every(([, readOnly]) => readOnly)).toBe(true);
  });

  it("tells extension modules when it changes, once per change", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const seen: boolean[] = [];
    modeler.diagram
      .get<EventBus>("eventBus")
      .on("dst.readOnly.changed", (event: { readOnly: boolean }) => void seen.push(event.readOnly));
    modeler.setReadOnly(true);
    modeler.setReadOnly(true);
    expect(modeler.diagram.get<Current<boolean>>("editorReadOnly").current).toBe(true);
    modeler.setReadOnly(false);
    expect(seen).toEqual([true, false]);
  });

  it("holds a viewer for good, which shows no palette and no context pad", async () => {
    const viewer = mounts.viewer();
    await viewer.importText(EXAMPLE_DOCUMENT);
    expect(viewer.meta.editable).toBe(false);
    expect(viewer.isReadOnly()).toBe(true);
    expect(() => viewer.setReadOnly(false)).toThrow();
    expect(viewer.isReadOnly()).toBe(true);
    expect(viewer.diagram.container.querySelector(".djs-palette")).toBeNull();
    clickOn(hitOf(viewer, MOVIEGOER)).release();
    expect(viewer.diagram.container.querySelector(".djs-context-pad")).toBeNull();
    const svg = focusedCanvas(viewer);
    viewer.diagram.get<Selection>("selection").select(moviegoer(viewer));
    keyOn(svg, { key: "Delete" });
    expect(viewer.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(viewer.diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
  });
});

function dragBy(modeler: CollaborativeDomainStoryModeler, id: string, dx: number): void {
  const hit = hitOf(modeler, id);
  const at = centreOf(hit);
  const pointer = pressOn(hit, at);
  pointer.moveTo({ clientX: at.clientX + dx, clientY: at.clientY + 20 }, modeler.diagram.container);
  pointer.release();
}

// egon-core ignores a stop of an event it relies on and reports it through `reportError` (its ADR
// ARC-10): the suite's modules (live session, palette tools, the version banner's no-op) must
// never stop one.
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
    const directEditing = labelEditor(modeler);

    modeler.diagram.get<Modeling>("modeling").moveElements([moviegoer(modeler)], { x: 40, y: 0 });
    dragBy(modeler, MOVIEGOER, 60);
    doubleClickOn(hitOf(modeler, MOVIEGOER));
    expect(directEditing.isActive()).toBe(true);
    directEditing.complete();
    clickOn(hitOf(modeler, MOVIEGOER)).release();
    doubleClickOn(hitOf(modeler, FIRST_ACTIVITY));

    modeler.setReadOnly(true);
    const svg = canvasSvg(modeler);
    modeler.diagram.get<Canvas>("canvas").focus();
    dragBy(modeler, MOVIEGOER, 80);
    doubleClickOn(hitOf(modeler, MOVIEGOER));
    clickOn(hitOf(modeler, MOVIEGOER)).release();
    keyboardClickOn(paletteEntry(modeler, "domainStory-actorPerson"));
    clickOn(paletteEntry(modeler, "domainStory-group")).release();
    modeler.diagram.get<Selection>("selection").select(moviegoer(modeler));
    for (const key of [
      { key: "Delete" },
      { key: "e" },
      { key: "v", ctrlKey: true },
      { key: "z", ctrlKey: true },
    ])
      keyOn(svg, key);
    await modeler.importText(modeler.exportText());
    modeler.setReadOnly(false);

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
      modeler.diagram.get<Modeling>("modeling").moveElements([moviegoer(modeler)], { x: 40, y: 0 });
      mounts.unmountAll();
      expect(mounts.reportedErrors()).toEqual([
        expect.stringContaining("An extension module stopped elements.changed"),
      ]);
    } finally {
      globalThis.reportError = pageReportError;
    }
  });
});

describe("the Story properties dialog of the modeler", () => {
  const chrome = new TestDialogChrome();

  afterEach(() => {
    chrome.removeAll();
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  async function opened(): Promise<CollaborativeDomainStoryModeler> {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    modeler.showStoryProperties(chrome);
    expect(chrome.open()).toHaveLength(1);
    return modeler;
  }

  it("closes when a text comes in from outside, so its Apply cannot put older values back", async () => {
    const modeler = await opened();
    await modeler.importText(EXAMPLE_DOCUMENT.replace("Buying a cinema ticket", "From a peer"));
    expect(chrome.open()).toEqual([]);
    expect(modeler.storyProperties().title).toBe("From a peer");
  });

  it("stays open over a text the import refuses, which changes nothing", async () => {
    const modeler = await opened();
    await expect(modeler.importText("{")).rejects.toThrow();
    expect(chrome.open()).toHaveLength(1);
  });

  it("closes when the story is locked, and opens on no read-only story", async () => {
    const modeler = await opened();
    modeler.setReadOnly(true);
    expect(chrome.open()).toEqual([]);
    modeler.showStoryProperties(chrome);
    expect(chrome.open()).toEqual([]);
    modeler.setReadOnly(false);
    modeler.showStoryProperties(chrome);
    expect(chrome.open()).toHaveLength(1);

    const viewer = mounts.viewer();
    await viewer.importText(EXAMPLE_DOCUMENT);
    chrome.removeAll();
    viewer.showStoryProperties(chrome);
    expect(chrome.open()).toEqual([]);
  });

  it("is one at a time and closes with the modeler", async () => {
    const modeler = await opened();
    modeler.showStoryProperties(chrome);
    expect(chrome.open()).toHaveLength(1);
    modeler.destroy();
    expect(chrome.open()).toEqual([]);
    modeler.showStoryProperties(chrome);
    expect(chrome.open()).toEqual([]);
  });
});
