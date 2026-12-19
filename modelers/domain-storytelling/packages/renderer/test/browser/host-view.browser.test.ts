import "../../src/style/domain-storytelling.css";

import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Injector } from "didi";
import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import type { CollaborativeDomainStoryModeler } from "../../src/index.js";
import { mounts } from "./support/mount.js";
import { MOVIEGOER } from "./support/stories.js";

interface LabelEditor {
  isActive(): boolean;
  activate(element: unknown): boolean;
  $textbox: HTMLElement;
}

interface ZoomScroll {
  stepZoom(direction: number): void;
}

function labelEditor(modeler: CollaborativeDomainStoryModeler): LabelEditor {
  return modeler.diagram.get<LabelEditor>("directEditing");
}

/** Opens the moviegoer's label editor and types after its label, uncommitted. */
function typeIntoLabel(modeler: CollaborativeDomainStoryModeler, typed: string): HTMLElement {
  const moviegoer = modeler.diagram.get<ElementRegistry>("elementRegistry").get(MOVIEGOER);
  expect(labelEditor(modeler).activate(moviegoer)).toBe(true);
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

/** The session's own canvas, as diagram-js's modules (and the user's scroll or zoom) reach it. */
function sessionCanvas(modeler: CollaborativeDomainStoryModeler): Canvas {
  return modeler.diagram.get<Injector>("injector").get<Canvas>("canvas");
}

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

  it("a view change of the session's own still commits it, as egon-core decides for the user's", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    typeIntoLabel(modeler, "Edited");

    sessionCanvas(modeler).zoom(1.7);

    expect(labelEditor(modeler).isActive()).toBe(false);
    expect(modeler.exportText()).toContain('"name": "MoviegoerEdited"');
  });

  it("hands out one host-facing canvas per session, and the session's other services as they are", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(EXAMPLE_DOCUMENT);
    const injector = modeler.diagram.get<Injector>("injector");

    expect(modeler.diagram.get("canvas")).toBe(modeler.diagram.get("canvas"));
    expect(modeler.diagram.get<Canvas>("canvas").getContainer()).toBe(
      sessionCanvas(modeler).getContainer(),
    );
    expect(modeler.diagram.get("eventBus")).toBe(injector.get("eventBus"));
    expect(modeler.diagram.get("elementRegistry")).toBe(injector.get("elementRegistry"));
  });
});

describe("importText: diagram-js's import events", () => {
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
