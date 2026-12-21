import { expect, test, afterEach, describe } from "vitest";
import {
  Modeler,
  isCmContext,
  type CmContext,
  type CmLabelEditing,
} from "@miragon/context-maps-renderer";
import { emptyDocument, parseDocumentText } from "@miragon/context-maps-schema-model";
import { draft } from "./support/draft";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const sampleReading = parseDocumentText(contextMapsNotation.exampleText);
if (!sampleReading.ok) throw new Error(sampleReading.error);
const SAMPLE_DOCUMENT = sampleReading.document;

describe("the palette's tools", () => {
  function mount(): { modeler: Modeler; container: HTMLDivElement } {
    const container = document.createElement("div");
    container.style.width = "900px";
    container.style.height = "640px";
    document.body.appendChild(container);
    return { modeler: new Modeler({ container }), container };
  }

  function importTwoContexts(modeler: Modeler): void {
    const doc = draft(emptyDocument("m"));
    doc.contexts = [
      { id: "a", label: "A", position: { x: 100, y: 200 }, size: { width: 200, height: 110 } },
      { id: "b", label: "B", position: { x: 600, y: 200 }, size: { width: 200, height: 110 } },
    ];
    modeler.importDocument(doc);
  }

  /** Map a canvas point to client coordinates (viewbox-aware). */
  function clientPoint(
    modeler: Modeler,
    x: number,
    y: number,
  ): { clientX: number; clientY: number } {
    const canvas = modeler.get<{
      viewbox(): { x: number; y: number; scale: number };
      getContainer(): HTMLElement;
    }>("canvas");
    const viewbox = canvas.viewbox();
    const rect = canvas.getContainer().getBoundingClientRect();
    return {
      clientX: (x - viewbox.x) * viewbox.scale + rect.left,
      clientY: (y - viewbox.y) * viewbox.scale + rect.top,
    };
  }

  test("the palette offers the lasso tool ahead of the create entries", () => {
    const { modeler, container } = mount();
    try {
      importTwoContexts(modeler);
      const actions = [...container.querySelectorAll(".djs-palette .entry")].map((entry) =>
        entry.getAttribute("data-action"),
      );
      expect(actions).toEqual([
        "lasso-tool",
        "context.core",
        "context.supporting",
        "context.generic",
      ]);
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("the lasso tool rubber-band selects multiple contexts", () => {
    const { modeler, container } = mount();
    try {
      importTwoContexts(modeler);
      const selection = modeler.get<{ get(): unknown[] }>("selection");
      const eventBus = modeler.get<{ createEvent(data: unknown): Event }>("eventBus");
      const dragging = modeler.get<{ move(event: Event): void; end(): void }>("dragging");

      const lassoEntry = container.querySelector<HTMLElement>(
        '.djs-palette [data-action="lasso-tool"]',
      )!;
      lassoEntry.dispatchEvent(
        new MouseEvent("click", { bubbles: true, button: 0, ...clientPoint(modeler, 50, 150) }),
      );
      // armed: diagram-js' tool manager highlights the palette entry
      expect(lassoEntry.classList.contains("highlighted-entry")).toBe(true);

      // the armed tool hands over to the actual rubber-band drag on the next
      // canvas press — driven directly here (synthetic events carry no DOM target)
      const lassoTool = modeler.get<{
        activateLasso(event: MouseEvent, autoActivate?: boolean): void;
      }>("lassoTool");
      lassoTool.activateLasso(
        new MouseEvent("mousedown", { button: 0, ...clientPoint(modeler, 50, 150) }),
        true,
      );
      const end = clientPoint(modeler, 850, 400);
      dragging.move(eventBus.createEvent({ x: 850, y: 400, ...end }) as unknown as Event);
      dragging.end();

      expect(selection.get()).toHaveLength(2);
      expect(lassoEntry.classList.contains("highlighted-entry")).toBe(false);
    } finally {
      modeler.destroy();
      container.remove();
    }
  });
});

describe("a keyboard create from the palette", () => {
  const wrappers: HTMLElement[] = [];

  afterEach(() => {
    for (const wrapper of wrappers.splice(0)) wrapper.remove();
  });

  function mountModeler(options: ConstructorParameters<typeof Modeler>[0] = {}): Modeler {
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "position:absolute;left:0;top:0;width:900px;height:640px";
    const container = document.createElement("div");
    wrapper.append(container);
    document.body.appendChild(wrapper);
    wrappers.push(wrapper);
    const modeler = new Modeler({ container, ...options });
    modeler.importDocument(SAMPLE_DOCUMENT);
    return modeler;
  }

  interface SelectionLike {
    get(): Array<{ id: string }>;
    select(elements: unknown): void;
  }

  test("Enter on a creating palette entry places a selected context in the free rectangle", () => {
    const insets = { top: 88, right: 24, bottom: 64, left: 24 };
    const modeler = mountModeler({ freeArea: { insets: () => insets } });
    try {
      const entry = modeler.container.querySelector<HTMLElement>(
        '.djs-palette [data-action="context.core"]',
      )!;
      expect(entry.getAttribute("title")).toBeNull();
      expect(entry.getAttribute("aria-label")).toBe("Core domain");

      const keyboardClick = () =>
        entry.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }),
        );
      const ids = () =>
        new Set(
          modeler
            .get<{ getAll(): unknown[] }>("elementRegistry")
            .getAll()
            .filter(isCmContext)
            .map((context) => (context as CmContext).id),
        );
      const before = ids();
      keyboardClick();
      const created = [...ids()].filter((id) => !before.has(id));
      expect(created).toHaveLength(1);

      const selection = modeler.get<SelectionLike>("selection");
      expect(selection.get().map((element) => element.id)).toEqual(created);
      expect(modeler.get<CmLabelEditing>("cmLabelEditing").openEdit()?.elementId).toBe(created[0]);

      const canvas = modeler.get<{
        viewbox(): {
          x: number;
          y: number;
          scale: number;
          outer: { width: number; height: number };
        };
      }>("canvas");
      const viewbox = canvas.viewbox();
      const shape = modeler.get<{ get(id: string): CmContext }>("elementRegistry").get(created[0]!);
      const centreOnScreen = {
        x: (shape.x + shape.width / 2 - viewbox.x) * viewbox.scale,
        y: (shape.y + shape.height / 2 - viewbox.y) * viewbox.scale,
      };
      expect(centreOnScreen.x).toBeCloseTo((900 - 24 - 24) / 2 + 24, 0);
      expect(centreOnScreen.y).toBeCloseTo((640 - 88 - 64) / 2 + 88, 0);

      modeler.get<CmLabelEditing>("cmLabelEditing").cancel();
      keyboardClick();
      const second = [...ids()].filter((id) => !before.has(id) && id !== created[0]);
      const next = modeler.get<{ get(id: string): CmContext }>("elementRegistry").get(second[0]!);
      expect(next.x - shape.x).toBe(24);
      expect(next.y - shape.y).toBe(24);
    } finally {
      modeler.destroy();
    }
  });
});
