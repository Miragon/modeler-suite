import { afterEach, expect, test, describe } from "vitest";
import { userEvent } from "vitest/browser";
import { Modeler, type cmConnectHandlesModule } from "@miragon/context-maps-renderer";
import {
  emptyDocument,
  type CmDocument,
  parseDocumentText,
} from "@miragon/context-maps-schema-model";
import { draft, type Draft } from "./support/draft";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const sampleReading = parseDocumentText(contextMapsNotation.exampleText);
if (!sampleReading.ok) throw new Error(sampleReading.error);
const SAMPLE_DOCUMENT = sampleReading.document;

describe("the keys of the focused canvas", () => {
  /**
   * The keyboard acts only while the canvas itself has the focus (diagram-js 15's rule), so every
   * pointer action that leaves the focus elsewhere and opens nothing hands it back to the canvas.
   * No modeler shell here: hosts that embed the renderer without it must get the same.
   */

  const wrappers: HTMLElement[] = [];

  afterEach(() => {
    for (const wrapper of wrappers.splice(0)) wrapper.remove();
  });

  function mapDocument(): Draft<CmDocument> {
    const doc = draft(emptyDocument("m"));
    doc.contexts = [
      { id: "a", label: "A", position: { x: 100, y: 200 }, size: { width: 200, height: 110 } },
      { id: "b", label: "B", position: { x: 600, y: 200 }, size: { width: 200, height: 110 } },
    ];
    doc.relationships = [{ id: "r", from: "a", to: "b", pattern: "customer-supplier" }];
    return doc;
  }

  interface Mounted {
    modeler: Modeler;
    wrapper: HTMLElement;
    container: HTMLElement;
    svg: SVGSVGElement;
    /** Page text beside the canvas, the kind of host content a click moves the focus away to. */
    text: HTMLElement;
  }

  function mount(additionalModules: (typeof cmConnectHandlesModule)[] = []): Mounted {
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "position:absolute;left:0;top:0;width:900px;height:700px";
    const text = document.createElement("p");
    text.textContent = "Host text";
    text.style.cssText = "margin:0;height:40px";
    const container = document.createElement("div");
    container.style.cssText = "width:900px;height:640px";
    wrapper.append(text, container);
    document.body.appendChild(wrapper);
    wrappers.push(wrapper);
    const modeler = new Modeler({ container, additionalModules });
    modeler.importDocument(mapDocument());
    const svg = container.querySelector<SVGSVGElement>(".djs-container > svg")!;
    return { modeler, wrapper, container, svg, text };
  }

  function select(modeler: Modeler, id: string): void {
    const registry = modeler.get<{ get(id: string): unknown }>("elementRegistry");
    modeler.get<{ select(element: unknown): void }>("selection").select(registry.get(id));
  }

  function exists(modeler: Modeler, id: string): boolean {
    return modeler.get<{ get(id: string): unknown }>("elementRegistry").get(id) !== undefined;
  }

  function press(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  }

  test("the keys act on the focused canvas", async () => {
    const { modeler, svg } = mount();
    try {
      select(modeler, "a");
      svg.focus();
      await userEvent.keyboard("{Backspace}");
      expect(exists(modeler, "a")).toBe(false);
      await userEvent.keyboard("{Control>}z{/Control}");
      expect(exists(modeler, "a")).toBe(true);
    } finally {
      modeler.destroy();
    }
  });

  test("after a click on host text the keys leave the map alone", async () => {
    const { modeler, svg, text } = mount();
    try {
      select(modeler, "a");
      svg.focus();
      await userEvent.click(text);
      expect(document.activeElement).toBe(document.body);

      await userEvent.keyboard("{Backspace}");
      await userEvent.keyboard("{Delete}");
      expect(exists(modeler, "a")).toBe(true);
    } finally {
      modeler.destroy();
    }
  });

  for (const hide of ["display: none", "inert", "nothing"] as const) {
    test(`a key with the page focused passes the canvas (${hide} on its container)`, () => {
      const { modeler, container } = mount();
      try {
        modeler.setMeta({ title: "Renamed" });
        select(modeler, "a");
        if (hide === "display: none") container.style.display = "none";
        if (hide === "inert") container.inert = true;

        expect(press(document.body, { key: "Backspace" }).defaultPrevented).toBe(false);
        expect(press(document.body, { key: "z", ctrlKey: true }).defaultPrevented).toBe(false);
        expect(press(document.body, { key: "a", metaKey: true }).defaultPrevented).toBe(false);
        expect(exists(modeler, "a")).toBe(true);
        expect(modeler.exportDocument().title).toBe("Renamed");
        expect(modeler.get<{ get(): unknown[] }>("selection").get()).toHaveLength(1);
      } finally {
        modeler.destroy();
      }
    });
  }

  for (const hide of ["inert", "display: none", "visibility: hidden"] as const) {
    test(`a key that reaches the canvas before the browser moves the focus off it passes, once the host set ${hide} on its container`, () => {
      const { modeler, container, svg } = mount();
      try {
        modeler.setMeta({ title: "Renamed" });
        select(modeler, "a");
        svg.focus();
        if (hide === "inert") container.inert = true;
        else if (hide === "display: none") container.style.display = "none";
        else container.style.visibility = "hidden";
        expect(document.activeElement).toBe(svg);

        for (const init of [
          { key: "Backspace" },
          { key: "Delete" },
          { key: "z", ctrlKey: true },
          { key: "a", metaKey: true },
        ]) {
          expect(press(svg, init).defaultPrevented, init.key).toBe(false);
        }
        expect(exists(modeler, "a")).toBe(true);
        expect(modeler.exportDocument().title).toBe("Renamed");
        expect(modeler.get<{ get(): unknown[] }>("selection").get()).toHaveLength(1);
      } finally {
        modeler.destroy();
      }
    });
  }

  test("an editor inside the canvas container keeps its keys", () => {
    const { modeler, container } = mount();
    try {
      select(modeler, "a");
      const editContextField = document.createElement("div");
      editContextField.tabIndex = 0;
      (editContextField as HTMLElement & { editContext?: unknown }).editContext = new (
        globalThis as unknown as { EditContext: new () => unknown }
      ).EditContext();
      const monaco = document.createElement("div");
      monaco.className = "monaco-editor";
      const monacoInput = document.createElement("div");
      monacoInput.tabIndex = 0;
      monaco.append(monacoInput);
      container.querySelector(".djs-container")!.append(editContextField, monaco);

      for (const field of [editContextField, monacoInput]) {
        field.focus();
        expect(press(field, { key: "Backspace" }).defaultPrevented).toBe(false);
        expect(press(field, { key: "a", ctrlKey: true }).defaultPrevented).toBe(false);
      }
      expect(exists(modeler, "a")).toBe(true);
    } finally {
      modeler.destroy();
    }
  });

  test("a keydown without a key or inside an IME composition does nothing", () => {
    const { modeler, svg } = mount();
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent): void => {
      errors.push(event.error);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    try {
      select(modeler, "a");
      for (const target of [svg, document.body]) {
        target.dispatchEvent(new Event("keydown", { bubbles: true, cancelable: true }));
      }
      expect(errors).toEqual([]);

      expect(press(svg, { key: "Backspace", isComposing: true }).defaultPrevented).toBe(false);
      expect(exists(modeler, "a")).toBe(true);
    } finally {
      window.removeEventListener("error", onError);
      modeler.destroy();
    }
  });
});

describe("the keys a host relies on", () => {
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

  function press(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  }

  function canvasSvg(modeler: Modeler): SVGSVGElement {
    return modeler.container.querySelector<SVGSVGElement>(".djs-container > svg")!;
  }

  interface SelectionLike {
    get(): Array<{ id: string }>;
    select(elements: unknown): void;
  }

  test("Cmd/Ctrl+A on the canvas selects every context and relationship and prevents the key", () => {
    const modeler = mountModeler();
    try {
      const selection = modeler.get<SelectionLike>("selection");
      const event = press(canvasSvg(modeler), { key: "a", ctrlKey: true });
      expect(event.defaultPrevented).toBe(true);
      expect(selection.get()).toHaveLength(
        SAMPLE_DOCUMENT.contexts.length + SAMPLE_DOCUMENT.relationships.length,
      );
    } finally {
      modeler.destroy();
    }
  });

  test("keys from outside the canvas or already handled never reach the canvas", () => {
    const modeler = mountModeler();
    try {
      const selection = modeler.get<SelectionLike>("selection");
      const outside = document.createElement("button");
      document.body.append(outside);
      expect(press(outside, { key: "a", metaKey: true }).defaultPrevented).toBe(false);
      outside.remove();

      const handled = new KeyboardEvent("keydown", {
        key: "a",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      });
      handled.preventDefault();
      canvasSvg(modeler).dispatchEvent(handled);
      expect(selection.get()).toHaveLength(0);
    } finally {
      modeler.destroy();
    }
  });

  test("Delete on a focused palette entry is the palette's and keeps the selection", () => {
    const modeler = mountModeler();
    try {
      const selection = modeler.get<SelectionLike>("selection");
      const registry = modeler.get<{ get(id: string): unknown }>("elementRegistry");
      selection.select(registry.get("ctx_cfp"));
      const entry = modeler.container.querySelector<HTMLElement>(
        '.djs-palette [data-action="lasso-tool"]',
      )!;
      expect(press(entry, { key: "Delete" }).defaultPrevented).toBe(false);
      expect(registry.get("ctx_cfp")).toBeDefined();
    } finally {
      modeler.destroy();
    }
  });

  test("without undo keys Cmd/Ctrl+Z goes on to the host, unprevented and unhandled", () => {
    const modeler = mountModeler({ undoRedoKeys: false });
    try {
      modeler.setMeta({ title: "Renamed" });
      for (const init of [
        { key: "z", metaKey: true },
        { key: "z", ctrlKey: true, shiftKey: true },
        { key: "y", ctrlKey: true },
      ]) {
        expect(press(canvasSvg(modeler), init).defaultPrevented).toBe(false);
      }
      expect(modeler.exportDocument().title).toBe("Renamed");
    } finally {
      modeler.destroy();
    }
  });
});
