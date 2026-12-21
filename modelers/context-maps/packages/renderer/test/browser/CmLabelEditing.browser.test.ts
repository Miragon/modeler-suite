/// <reference types="@vitest/browser-playwright" />
import { afterEach, beforeEach, describe, expect, it, test } from "vitest";
import { cdp, userEvent } from "vitest/browser";
import { type AppearanceRequest } from "@miragon/modeler-api";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import {
  Modeler,
  createCollaborativeModeler,
  type CmContext,
  type CmElement,
  type CmLabelEditing,
  type CollaborativeContextMapsModeler,
  isCmContext,
} from "@miragon/context-maps-renderer";
import {
  emptyDocument,
  serializeDocumentText,
  type CmDocument,
} from "@miragon/context-maps-schema-model";
import { draft, type Draft } from "./support/draft";
import type EventBus from "diagram-js/lib/core/EventBus";

describe("the inline editors", () => {
  function mapDocument(): Draft<CmDocument> {
    const doc = draft(emptyDocument("Inline editors"));
    doc.contexts = [
      {
        id: "billing",
        label: "Billing",
        team: "Finance Team",
        position: { x: 100, y: 200 },
        size: { width: 200, height: 110 },
      },
      {
        id: "shipping",
        label: "Shipping",
        position: { x: 600, y: 200 },
        size: { width: 200, height: 110 },
      },
    ];
    doc.relationships = [
      { id: "invoices", from: "billing", to: "shipping", pattern: "customer-supplier" },
    ];
    return doc;
  }

  type Editor = "context name" | "team" | "relationship name";

  const EDITORS: readonly Editor[] = ["context name", "team", "relationship name"];

  const page = document.documentElement;

  /** Chrome DevTools Protocol's bit for the Ctrl key in `Input.dispatchKeyEvent`. */
  const CTRL = 2;

  function pressKey(target: EventTarget, init: KeyboardEventInit): void {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }),
    );
  }

  /** An input method composing in the focused field, driven through Chromium's own IME input. */
  const inputMethod = {
    async compose(text: string): Promise<void> {
      await cdp().send("Input.imeSetComposition", {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      });
    },
    async press(key: "Enter" | "Escape", modifiers = 0): Promise<void> {
      const keyCode = key === "Enter" ? 13 : 27;
      for (const type of ["rawKeyDown", "keyUp"] as const) {
        await cdp().send("Input.dispatchKeyEvent", {
          type,
          key,
          code: key,
          windowsVirtualKeyCode: keyCode,
          modifiers,
        });
      }
    },
    async confirm(text: string): Promise<void> {
      await cdp().send("Input.insertText", { text });
    },
  };

  /** A colour as the browser computes it, resolved where the editors resolve their roles. */
  function computedColour(scope: HTMLElement, colour: string): string {
    const probe = document.createElement("span");
    probe.style.color = colour;
    scope.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  }

  function focusRing(box: HTMLElement): {
    style: string;
    width: string;
    offset: string;
    colour: string;
  } {
    const style = getComputedStyle(box);
    return {
      style: style.outlineStyle,
      width: style.outlineWidth,
      offset: style.outlineOffset,
      colour: style.outlineColor,
    };
  }

  /**
   * diagram-js-direct-editing never calls `focus()`: its selection range moves the focus into the
   * content only inside a frame that has the focus, as it has for a user who opened the editor. So
   * every case clicks into the frame first and does not depend on a case before it.
   */
  async function focusTheFrame(): Promise<void> {
    const target = document.createElement("div");
    target.style.width = "16px";
    target.style.height = "16px";
    document.body.append(target);
    await userEvent.click(target);
    target.remove();
    expect(document.hasFocus()).toBe(true);
  }

  /** The text box of the open name or team editor, once its content has the focus. */
  function editorBox(scope: HTMLElement): HTMLElement {
    const box = scope.querySelector<HTMLElement>(".djs-direct-editing-parent");
    const content = box?.querySelector<HTMLElement>(".djs-direct-editing-content");
    if (!box || !content) throw new Error("no name or team editor opened");
    expect(document.activeElement).toBe(content);
    return box;
  }

  describe("the inline editors of a map", () => {
    let container: HTMLElement;
    let modeler: Modeler;

    function element(id: string): CmElement {
      const found = modeler.get<ElementRegistry>("elementRegistry").get(id);
      if (!found) throw new Error(`no element ${id}`);
      return found as unknown as CmElement;
    }

    function open(editor: Editor): HTMLElement {
      const labelEditing = modeler.get<CmLabelEditing>("cmLabelEditing");
      if (editor === "context name") labelEditing.activate(element("billing"));
      else if (editor === "team") labelEditing.activateTeam(element("billing") as CmContext);
      else labelEditing.activate(element("invoices"));
      return editorBox(container);
    }

    function promptField(): HTMLTextAreaElement | null {
      return container.querySelector<HTMLTextAreaElement>(".cm-pad-prompt__field");
    }

    function openDescription(id: string): HTMLTextAreaElement {
      modeler.get<Selection>("selection").select(element(id));
      const entry = container.querySelector('.djs-context-pad.open [data-action="description"]');
      if (!entry) throw new Error("no description entry in the context pad");
      entry.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
      const field = promptField();
      if (!field) throw new Error("the description editor did not open");
      expect(document.activeElement).toBe(field);
      return field;
    }

    function description(id: string): string | undefined {
      return modeler.exportDocument().contexts.find((context) => context.id === id)?.description;
    }

    beforeEach(async () => {
      await focusTheFrame();
      container = document.createElement("div");
      container.style.width = "1024px";
      container.style.height = "768px";
      document.body.appendChild(container);
      modeler = new Modeler({ container });
      modeler.importDocument(mapDocument());
    });

    afterEach(async () => {
      await cdp().send("Emulation.setEmulatedMedia", { features: [] });
      page.removeAttribute("data-cd-kontrast");
      modeler.destroy();
      container.remove();
    });

    describe("an input method that is composing in the description editor (#358)", () => {
      it("leaves Escape and Cmd/Ctrl+Enter to the composition, then saves on Cmd/Ctrl+Enter", async () => {
        const field = openDescription("shipping");
        const compositionEnds: string[] = [];
        field.addEventListener("compositionend", (event) =>
          compositionEnds.push((event as CompositionEvent).data),
        );

        await inputMethod.compose("はいそう");
        await inputMethod.press("Escape");
        await inputMethod.press("Enter", CTRL);
        expect(promptField()).toBe(field);
        expect(field.value).toBe("はいそう");
        expect(description("shipping")).toBeUndefined();

        await inputMethod.confirm("配送");
        expect(compositionEnds).toEqual(["配送"]);
        // Safari sends the key that confirmed or cancelled the candidate after compositionend.
        pressKey(field, { key: "Enter", keyCode: 229, ctrlKey: true });
        pressKey(field, { key: "Escape", keyCode: 229 });
        expect(promptField()).toBe(field);
        expect(field.value).toBe("配送");
        expect(description("shipping")).toBeUndefined();

        await inputMethod.press("Enter", CTRL);
        expect(promptField()).toBeNull();
        expect(description("shipping")).toBe("配送");
      });

      it("still discards on an Escape after the composition", async () => {
        const before = modeler.exportDocument();
        const field = openDescription("shipping");
        await inputMethod.compose("はいそう");
        await inputMethod.confirm("配送");

        await inputMethod.press("Escape");
        expect(promptField()).toBeNull();
        expect(field.isConnected).toBe(false);
        expect(modeler.exportDocument()).toEqual(before);
      });
    });

    describe("the focus ring of the name and team editor (#357, guide §8)", () => {
      it.each(EDITORS)(
        "shows the ring around the %s editor, next to its dashed accent border",
        (editor) => {
          const box = open(editor);
          expect(focusRing(box)).toEqual({
            style: "solid",
            width: "2px",
            offset: "2px",
            colour: computedColour(container, "var(--cd-ui-fokus)"),
          });
          const border = getComputedStyle(box);
          expect(border.borderTopStyle).toBe("dashed");
          expect(border.borderTopColor).toBe(computedColour(container, "var(--cd-ui-interaktion)"));
        },
      );

      it.each(EDITORS)("widens the ring of the %s editor to 3px in high contrast", (editor) => {
        page.setAttribute("data-cd-kontrast", "hoch");
        const box = open(editor);
        expect(focusRing(box)).toMatchObject({ style: "solid", width: "3px", offset: "2px" });
      });

      // Chromium forces every outline to Highlight under forced colours by itself, so these cases
      // show that the ring survives there, not the stylesheet's own Highlight for other engines.
      it.each(EDITORS)("keeps the ring of the %s editor in forced colours", async (editor) => {
        await cdp().send("Emulation.setEmulatedMedia", {
          features: [{ name: "forced-colors", value: "active" }],
        });
        const box = open(editor);
        expect(focusRing(box)).toMatchObject({ style: "solid", width: "2px" });
        expect(focusRing(box).colour).toBe(computedColour(document.body, "Highlight"));
      });
    });

    describe("the description editor's ring and card (#393, guide §5.3, §8)", () => {
      function card(): HTMLElement {
        return container.querySelector<HTMLElement>(".cm-pad-prompt")!;
      }

      it("shows the 2px ring around the field and the card's shadow", () => {
        const field = openDescription("billing");
        expect(focusRing(field)).toEqual({
          style: "solid",
          width: "2px",
          offset: "2px",
          colour: computedColour(container, "var(--cd-ui-fokus)"),
        });
        expect(getComputedStyle(card()).boxShadow).not.toBe("none");
      });

      it("widens the ring to 3px and drops the card's shadow in high contrast", () => {
        page.setAttribute("data-cd-kontrast", "hoch");
        const field = openDescription("billing");
        expect(focusRing(field)).toMatchObject({ style: "solid", width: "3px", offset: "2px" });
        expect(getComputedStyle(card()).boxShadow).toBe("none");
      });

      it("keeps the ring in forced colours", async () => {
        await cdp().send("Emulation.setEmulatedMedia", {
          features: [{ name: "forced-colors", value: "active" }],
        });
        const field = openDescription("billing");
        expect(focusRing(field)).toMatchObject({ style: "solid", width: "2px" });
        expect(focusRing(field).colour).toBe(computedColour(document.body, "Highlight"));
      });
    });
  });

  interface Carrier {
    theme: string;
    kontrast?: "hoch";
  }

  interface Mode {
    page?: Carrier;
    /** A mode carrier between the page and the map's host. */
    carrier?: Carrier;
    request?: AppearanceRequest;
  }

  function carry(element: HTMLElement, carrier: Carrier): void {
    element.setAttribute("data-cd-theme", carrier.theme);
    if (carrier.kontrast) element.setAttribute("data-cd-kontrast", carrier.kontrast);
  }

  const HIGH = { width: "3px", shadow: "no shadow" };
  const NORMAL = { width: "2px", shadow: "its shadow" };

  /** High contrast is the nearest mode carrier's (guide §13.3), the map's container among them. */
  const CARRIERS: ({ title: string; mode: Mode } & typeof HIGH)[] = [
    {
      title: "for a request of high contrast, also on a page in normal contrast",
      mode: { request: { theme: "light", contrast: "high" } },
      ...HIGH,
    },
    {
      title: "for a request of normal contrast on a high-contrast page",
      mode: {
        page: { theme: "dark", kontrast: "hoch" },
        request: { theme: "light", contrast: "normal" },
      },
      ...NORMAL,
    },
    {
      title: "inside a carrier in normal contrast between a high-contrast page and the map (#401)",
      mode: { page: { theme: "light", kontrast: "hoch" }, carrier: { theme: "light" } },
      ...NORMAL,
    },
    {
      title: "for a request of high contrast inside a carrier in normal contrast (#401)",
      mode: { carrier: { theme: "light" }, request: { theme: "light", contrast: "high" } },
      ...HIGH,
    },
  ];

  describe("the editors under a host's appearance and the nearest mode carrier (#357, #393, #401)", () => {
    const modelers: CollaborativeContextMapsModeler[] = [];
    const wrappers: HTMLElement[] = [];

    beforeEach(focusTheFrame);

    afterEach(() => {
      page.removeAttribute("data-cd-theme");
      page.removeAttribute("data-cd-kontrast");
      for (const modeler of modelers.splice(0)) modeler.destroy();
      for (const wrapper of wrappers.splice(0)) wrapper.remove();
    });

    async function mapIn(mode: Mode): Promise<CollaborativeContextMapsModeler> {
      if (mode.page) carry(page, mode.page);
      const modeler = createCollaborativeModeler();
      if (mode.request) modeler.appearance.set(mode.request);
      const host = attachedHost();
      const wrapper = host.parentElement!;
      wrappers.push(wrapper);
      if (mode.carrier) carry(wrapper, mode.carrier);
      modeler.attachTo(host);
      modelers.push(modeler);
      await modeler.importText(serializeDocumentText(mapDocument()));
      return modeler;
    }

    function billing(modeler: CollaborativeContextMapsModeler): CmContext {
      const found = modeler.diagram.get<ElementRegistry>("elementRegistry").get("billing");
      if (!found) throw new Error("no element billing");
      return found as unknown as CmContext;
    }

    function nameEditorOf(modeler: CollaborativeContextMapsModeler): HTMLElement {
      modeler.diagram.get<CmLabelEditing>("cmLabelEditing").activate(billing(modeler));
      return editorBox(modeler.diagram.container);
    }

    function descriptionEditorOf(modeler: CollaborativeContextMapsModeler): {
      field: HTMLTextAreaElement;
      card: HTMLElement;
    } {
      const map = modeler.diagram.container;
      modeler.diagram.get<Selection>("selection").select(billing(modeler));
      map
        .querySelector('.djs-context-pad.open [data-action="description"]')!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
      const field = map.querySelector<HTMLTextAreaElement>(".cm-pad-prompt__field")!;
      expect(document.activeElement).toBe(field);
      return { field, card: map.querySelector<HTMLElement>(".cm-pad-prompt")! };
    }

    it.each(CARRIERS)("gives the name editor a $width ring $title", async ({ mode, width }) => {
      const box = nameEditorOf(await mapIn(mode));
      expect(focusRing(box)).toMatchObject({ style: "solid", width, offset: "2px" });
    });

    it.each(CARRIERS)(
      "gives the description field a $width ring and its card $shadow $title",
      async ({ mode, width, shadow }) => {
        const { field, card } = descriptionEditorOf(await mapIn(mode));
        expect(focusRing(field)).toMatchObject({ style: "solid", width, offset: "2px" });
        expect(getComputedStyle(card).boxShadow === "none").toBe(shadow === "no shadow");
      },
    );
  });
});

describe("the editors through a view change", () => {
  interface CanvasLike {
    viewbox(box?: { x: number; y: number; width: number; height: number }): {
      x: number;
      y: number;
      scale: number;
    };
    zoom(): number;
    scroll(delta: { dx: number; dy: number }): void;
    getAbsoluteBBox(element: unknown): { x: number; y: number; width: number; height: number };
  }

  function mount(): { modeler: Modeler; container: HTMLDivElement } {
    const container = document.createElement("div");
    container.style.width = "900px";
    container.style.height = "640px";
    document.body.appendChild(container);
    return { modeler: new Modeler({ container, width: 900, height: 640 }), container };
  }

  function twoContexts(): Draft<CmDocument> {
    const doc = draft(emptyDocument("m"));
    doc.contexts = [
      { id: "a", label: "A", position: { x: 100, y: 200 }, size: { width: 200, height: 110 } },
      { id: "b", label: "B", position: { x: 600, y: 200 }, size: { width: 200, height: 110 } },
    ];
    return doc;
  }

  function contextA(modeler: Modeler): CmContext {
    const registry = modeler.get<{ getAll(): unknown[] }>("elementRegistry");
    return registry
      .getAll()
      .filter(isCmContext)
      .find((context) => context.id === "a")!;
  }

  function countChanges(modeler: Modeler): () => number {
    let changes = 0;
    modeler.on("commandStack.changed", () => (changes += 1));
    return () => changes;
  }

  /** diagram-js schedules pad updates and the focus restore in later tasks; let them run. */
  const scheduledWork = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));

  test("a view change keeps the label editor open with its text and moves it with the element", async () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(twoContexts());
      const changes = countChanges(modeler);
      const before = modeler.exportText();
      const canvas = modeler.get<CanvasLike>("canvas");
      const labelEditing = modeler.get<CmLabelEditing>("cmLabelEditing");
      const a = contextA(modeler);

      labelEditing.activate(a);
      const content = container.querySelector<HTMLElement>(".djs-direct-editing-content")!;
      const box = container.querySelector<HTMLElement>(".djs-direct-editing-parent")!;
      content.innerText = "Billing, half typed";
      const leftBefore = box.style.left;
      const zoomBefore = canvas.zoom();
      const fontSizeBefore = parseFloat(content.style.fontSize);

      canvas.viewbox({ x: 40, y: 140, width: 450, height: 320 });

      expect(changes()).toBe(0);
      expect(modeler.exportText()).toBe(before);
      expect(labelEditing.openEdit()).toEqual({ elementId: "a", text: "Billing, half typed" });
      expect(container.querySelector(".djs-direct-editing-content")).toBe(content);
      const zoom = canvas.zoom();
      const bbox = canvas.getAbsoluteBBox(a);
      expect(box.style.left).not.toBe(leftBefore);
      expect(parseFloat(box.style.left)).toBeCloseTo(bbox.x + 10 * zoom, 1);
      expect(parseFloat(box.style.width)).toBeCloseTo(bbox.width - 20 * zoom, 1);
      expect(zoom).not.toBeCloseTo(zoomBefore, 2);
      expect(parseFloat(content.style.fontSize)).toBeCloseTo(
        (fontSizeBefore * zoom) / zoomBefore,
        1,
      );

      content.dispatchEvent(new KeyboardEvent("keydown", { keyCode: 13, bubbles: true }));
      expect(a.cmLabel).toBe("Billing, half typed");
      expect(changes()).toBe(1);
      await scheduledWork();
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("starting a drag still completes the open label editor", async () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(twoContexts());
      const a = contextA(modeler);
      modeler.get<CmLabelEditing>("cmLabelEditing").activate(a);
      container.querySelector<HTMLElement>(".djs-direct-editing-content")!.innerText = "Dragged";

      modeler.get<{ fire(name: string, data?: unknown): void }>("eventBus").fire("drag.init", {});

      expect(a.cmLabel).toBe("Dragged");
      expect(container.querySelector(".djs-direct-editing-content")).toBeNull();
      await scheduledWork();
    } finally {
      modeler.destroy();
      container.remove();
    }
  });

  test("a view change keeps the description prompt open with its text, beside its pad entry", async () => {
    const { modeler, container } = mount();
    try {
      modeler.importDocument(twoContexts());
      const changes = countChanges(modeler);
      const canvas = modeler.get<CanvasLike>("canvas");
      const a = contextA(modeler);
      modeler.get<{ select(element: unknown): void }>("selection").select(a);
      await scheduledWork();
      container
        .querySelector(`.djs-context-pad.open [data-action="description"]`)!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
      const card = container.querySelector<HTMLElement>(".cm-pad-prompt")!;
      const field = card.querySelector<HTMLTextAreaElement>("textarea")!;
      field.value = "Handles invoicing, half typed";
      const entryOf = (): DOMRect =>
        container
          .querySelector(`.djs-context-pad.open [data-action="description"]`)!
          .getBoundingClientRect();
      const entryBefore = entryOf();
      const cardBefore = card.getBoundingClientRect();

      canvas.scroll({ dx: 120, dy: -40 });
      await scheduledWork();

      expect(changes()).toBe(0);
      expect(a.description).toBeUndefined();
      expect(card.isConnected).toBe(true);
      expect(field.value).toBe("Handles invoicing, half typed");
      expect(document.activeElement).toBe(field);
      const entryAfter = entryOf();
      const cardAfter = card.getBoundingClientRect();
      expect(entryAfter.left - entryBefore.left).toBeCloseTo(120, 0);
      expect(cardAfter.left - cardBefore.left).toBeCloseTo(entryAfter.left - entryBefore.left, 0);

      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }),
      );
      expect(a.description).toBe("Handles invoicing, half typed");
      expect(changes()).toBe(1);
      await scheduledWork();
    } finally {
      modeler.destroy();
      container.remove();
    }
  });
});

describe("a destroy while an editor is open", () => {
  // A host may destroy the modeler while an editor on the canvas holds typed text (#439). The
  // teardown removes the canvas container, which takes the focus off the editor: its blur must not
  // commit the text to a map that is being destroyed, nor restore the focus to a canvas that is gone.

  const TYPED = "typed";

  /** Past diagram-js's debounced focus restore and the work a commit would schedule. */
  const SETTLE_MS = 100;

  type Editor = "description" | "context name" | "team";

  const EDITORS: readonly Editor[] = ["description", "context name", "team"];

  /** What a case needs of the map, whether the host holds the `Modeler` or the contract instance. */
  interface HostedMap {
    get<T>(name: string): T;
    readonly container: HTMLElement;
  }

  interface Mounted {
    map: HostedMap;
    destroy(): void;
  }

  const wrappers: HTMLElement[] = [];
  const stopListening: (() => void)[] = [];

  afterEach(() => {
    for (const stop of stopListening.splice(0)) stop();
    for (const wrapper of wrappers.splice(0)) wrapper.remove();
  });

  const MOUNTS: Record<"Modeler" | "contract", () => Promise<Mounted>> = {
    async Modeler() {
      const container = document.createElement("div");
      container.style.cssText = "width:1024px;height:768px";
      document.body.append(container);
      wrappers.push(container);
      const modeler = new Modeler({ container });
      modeler.importText(mapText());
      return { map: modeler, destroy: () => modeler.destroy() };
    },
    async contract() {
      const modeler = createCollaborativeModeler();
      const host = attachedHost();
      wrappers.push(host.parentElement!);
      modeler.attachTo(host);
      await modeler.importText(mapText());
      return { map: modeler.diagram, destroy: () => modeler.destroy() };
    },
  };

  function mapText(): string {
    const doc = draft(emptyDocument("Destroy with an open editor"));
    doc.contexts = [
      {
        id: "billing",
        label: "Billing",
        team: "Finance Team",
        position: { x: 100, y: 200 },
        size: { width: 200, height: 110 },
      },
    ];
    return serializeDocumentText(doc);
  }

  /**
   * diagram-js-direct-editing moves the focus into its content only inside a frame that has the
   * focus, as it has for a user who opened the editor; and only a focused field can lose the focus.
   */
  async function focusTheFrame(): Promise<void> {
    const target = document.createElement("div");
    target.style.cssText = "width:16px;height:16px";
    document.body.append(target);
    await userEvent.click(target);
    target.remove();
    expect(document.hasFocus()).toBe(true);
  }

  /** Errors that reach the window: a throw in a timer or a dropped promise reaches no caller. */
  function listenForWindowErrors(): string[] {
    const errors: string[] = [];
    const onError = (event: ErrorEvent): void => {
      errors.push(String(event.error ?? event.message));
      event.preventDefault();
    };
    const onRejection = (event: PromiseRejectionEvent): void => {
      errors.push(String(event.reason));
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    stopListening.push(() => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    });
    return errors;
  }

  function billing(map: HostedMap): CmContext {
    const found = map.get<ElementRegistry>("elementRegistry").get("billing");
    if (!found) throw new Error("no context billing");
    return found as unknown as CmContext;
  }

  /** Opens the editor and types into it; returns the focused field. */
  function typeInto(map: HostedMap, editor: Editor): HTMLElement {
    if (editor === "description") {
      map.get<Selection>("selection").select(billing(map));
      map.container
        .querySelector('.djs-context-pad.open [data-action="description"]')!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
      const field = map.container.querySelector<HTMLTextAreaElement>(".cm-pad-prompt__field")!;
      field.value = TYPED;
      return field;
    }
    const labelEditing = map.get<CmLabelEditing>("cmLabelEditing");
    if (editor === "team") labelEditing.activateTeam(billing(map));
    else labelEditing.activate(billing(map));
    const content = map.container.querySelector<HTMLElement>(".djs-direct-editing-content")!;
    content.innerText = TYPED;
    return content;
  }

  describe.each(Object.keys(MOUNTS) as (keyof typeof MOUNTS)[])(
    "a destroy of the %s while an editor holds typed text (#439)",
    (mount) => {
      beforeEach(focusTheFrame);

      it.each(EDITORS)(
        "closes the %s editor without a command and throws nothing later",
        async (editor) => {
          const { map, destroy } = await MOUNTS[mount]();
          const field = typeInto(map, editor);
          expect(document.activeElement).toBe(field);
          let commands = 0;
          map.get<EventBus>("eventBus").on("commandStack.changed", () => commands++);
          const errors = listenForWindowErrors();

          destroy();
          await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

          expect({ commands, errors }).toEqual({ commands: 0, errors: [] });
          expect(field.isConnected).toBe(false);
        },
      );
    },
  );
});

describe("the editors on a map the host hides", () => {
  function mapDocument(): Draft<CmDocument> {
    const doc = draft(emptyDocument("Hidden chrome"));
    doc.contexts = [
      {
        id: "billing",
        label: "Billing",
        position: { x: 100, y: 200 },
        size: { width: 200, height: 110 },
      },
      {
        id: "shipping",
        label: "Shipping",
        position: { x: 500, y: 200 },
        size: { width: 200, height: 110 },
      },
    ];
    doc.relationships = [
      { id: "feed", from: "billing", to: "shipping", pattern: "upstream-downstream" },
    ];
    return doc;
  }

  /**
   * The ways a host hides a map it keeps. The browser moves the focus off the hidden control only at
   * its next rendering update, so each case presses its keys at the still-focused control first.
   */
  const hostHidings = [
    {
      how: "made it inert",
      hide: (host: HTMLElement) => (host.inert = true),
      show: (host: HTMLElement) => (host.inert = false),
    },
    {
      how: "hid it with display: none",
      hide: (host: HTMLElement) => (host.style.display = "none"),
      show: (host: HTMLElement) => host.style.removeProperty("display"),
    },
    {
      how: "hid it with visibility: hidden",
      hide: (host: HTMLElement) => host.style.setProperty("visibility", "hidden"),
      show: (host: HTMLElement) => host.style.removeProperty("visibility"),
    },
  ];

  /**
   * diagram-js-direct-editing moves the focus into its box only inside a frame that has the focus,
   * as it has for a user who opened the editor.
   */
  async function focusTheFrame(): Promise<void> {
    const target = document.createElement("div");
    target.style.width = "16px";
    target.style.height = "16px";
    document.body.append(target);
    await userEvent.click(target);
    target.remove();
    expect(document.hasFocus()).toBe(true);
  }

  describe("the map's own chrome on a map the host hides", () => {
    let host: HTMLElement;
    let modeler: Modeler;
    const keysAtWindow: string[] = [];
    const countKeyAtWindow = (event: KeyboardEvent) => keysAtWindow.push(event.key);

    beforeEach(async () => {
      await focusTheFrame();
      host = document.createElement("div");
      const container = document.createElement("div");
      container.style.width = "1024px";
      container.style.height = "768px";
      host.appendChild(container);
      document.body.appendChild(host);
      modeler = new Modeler({ container });
      modeler.importDocument(mapDocument());
      window.addEventListener("keydown", countKeyAtWindow);
    });

    afterEach(() => {
      window.removeEventListener("keydown", countKeyAtWindow);
      keysAtWindow.length = 0;
      modeler.destroy();
      host.remove();
    });

    function billing(): CmElement {
      return modeler.get<ElementRegistry>("elementRegistry").get("billing") as unknown as CmElement;
    }

    function directEditingIsActive(): boolean {
      return modeler.get<{ isActive(): boolean }>("directEditing").isActive();
    }

    function pressKey(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
      const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(event);
      return event;
    }

    /** Each key reaches the page untouched: not prevented and on to the window. */
    function expectLeftToPage(target: EventTarget, keys: readonly KeyboardEventInit[]): void {
      for (const init of keys) {
        const before = keysAtWindow.length;
        const name = `${init.ctrlKey ? "Ctrl+" : ""}${init.key}`;
        expect(pressKey(target, init).defaultPrevented, name).toBe(false);
        expect(keysAtWindow.length, `${name} at the window`).toBe(before + 1);
      }
    }

    it.each(hostHidings)(
      "the name editor neither saves nor closes once the host $how",
      ({ hide, show }) => {
        modeler.get<CmLabelEditing>("cmLabelEditing").activate(billing());
        const content = host.querySelector<HTMLElement>(".djs-direct-editing-content")!;
        expect(document.activeElement).toBe(content);
        content.innerText = "Invoicing";
        hide(host);

        expectLeftToPage(content, [
          { key: "Enter", keyCode: 13 },
          { key: "Escape", keyCode: 27 },
        ]);
        expect(directEditingIsActive()).toBe(true);
        expect(modeler.exportDocument().contexts[0]?.label).toBe("Billing");

        show(host);
        expect(pressKey(content, { key: "Enter", keyCode: 13 }).defaultPrevented).toBe(true);
        expect(directEditingIsActive()).toBe(false);
        expect(modeler.exportDocument().contexts[0]?.label).toBe("Invoicing");
      },
    );

    it.each(hostHidings)(
      "the description editor neither saves nor closes once the host $how",
      ({ hide, show }) => {
        modeler.get<Selection>("selection").select(billing());
        host
          .querySelector('.djs-context-pad.open [data-action="description"]')!
          .dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
        const field = host.querySelector<HTMLTextAreaElement>(".cm-pad-prompt__field")!;
        expect(document.activeElement).toBe(field);
        field.value = "Sends the invoices";
        hide(host);

        expectLeftToPage(field, [{ key: "Enter", ctrlKey: true }, { key: "Escape" }]);
        expect(field.isConnected).toBe(true);
        expect(modeler.exportDocument().contexts[0]?.description).toBeUndefined();

        show(host);
        expect(pressKey(field, { key: "Enter", ctrlKey: true }).defaultPrevented).toBe(true);
        expect(field.isConnected).toBe(false);
        expect(modeler.exportDocument().contexts[0]?.description).toBe("Sends the invoices");
      },
    );
  });
});
