import { afterEach, describe, expect, it, vi } from "vitest";
import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type { Element } from "diagram-js/lib/model/Types";
import { Modeler, type WardleyReadOnly } from "../../src/index.js";
import { isWardleyShape, type WardleyShape } from "../../src/model/di-types.js";
import type WardleyDrawTool from "../../src/draw-tool/WardleyDrawTool.js";
import "../../src/assets/wardley.css";
import {
  TEA_SHOP,
  mapWithLinkedKettle,
  nextFrame,
  padEntry,
  pointerClick,
  pressKey,
  type LinkHandlers,
} from "./support/tea-shop-chrome.js";

let container: HTMLElement | undefined;
let modeler: Modeler | undefined;

function mount(width = 1024, height = 768, links: LinkHandlers = {}): Modeler {
  container = document.createElement("div");
  document.body.appendChild(container);
  // The viewer sizes its container from these options (default 100%), not from inline styles.
  modeler = new Modeler({ container, width, height, ...links });
  return modeler;
}

afterEach(() => {
  modeler?.destroy();
  container?.remove();
  modeler = undefined;
  container = undefined;
});

function findByLabel(target: Modeler, label: string): WardleyShape {
  const shape = target
    .get<ElementRegistry>("elementRegistry")
    .find((el) => isWardleyShape(el) && el.wardleyLabel === label) as WardleyShape | undefined;
  if (!shape) throw new Error(`shape not found: ${label}`);
  return shape;
}

async function selectAndOpenPad(target: Modeler, shape: WardleyShape): Promise<HTMLElement> {
  target.get<Selection>("selection").select(shape as unknown as Element);
  await nextFrame();
  const pad = target.container.querySelector<HTMLElement>(".djs-context-pad.open");
  if (!pad) throw new Error("context pad not open");
  return pad;
}

function canvasSvgOf(target: Modeler): SVGElement {
  return target.get<Canvas>("canvas").getContainer().querySelector(":scope > svg")!;
}

/** Ends whatever a tool or an entry started, so the next test starts from a quiet canvas. */
function stopTools(target: Modeler): void {
  target.get<Dragging>("dragging").cancel(true);
  target.get<WardleyDrawTool>("wardleyDrawTool").cancel();
}

describe("context pad", () => {
  it("is a compact icon grid with delete last", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const pad = await selectAndOpenPad(target, findByLabel(target, "Cup of Tea"));

    expect(pad.getBoundingClientRect().height).toBeLessThan(80);
    const entries = Array.from(pad.querySelectorAll<HTMLElement>(".entry"));
    for (const entry of entries) {
      const box = entry.getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.height).toBeGreaterThanOrEqual(24);
      expect(entry.getAttribute("role")).toBe("button");
      expect(entry.tabIndex).toBe(0);
      expect(entry.getAttribute("aria-label")).toBeTruthy();
    }
    const actions = entries.map((entry) => entry.dataset["action"]);
    expect(actions[0]).toBe("edit-label");
    expect(actions.at(-1)).toBe("delete");
    expect(actions).toEqual([
      "edit-label",
      "append",
      "connect",
      "evolve",
      "settings",
      "color",
      "link",
      "delete",
    ]);
    for (const action of ["append", "connect", "evolve"]) {
      expect(padEntry(pad, action)?.getAttribute("draggable")).toBe("true");
    }
  });

  it("offers no label editing for unlabelled attitude regions", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const region = target
      .get<ElementRegistry>("elementRegistry")
      .find((el) => isWardleyShape(el) && el.wardleyType === "attitude") as WardleyShape;
    const pad = await selectAndOpenPad(target, region);
    expect(padEntry(pad, "edit-label")).toBeNull();
    expect(padEntry(pad, "delete")).not.toBeNull();
  });

  it("activates entries with Enter and Space", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const kettle = findByLabel(target, "Kettle");
    let pad = await selectAndOpenPad(target, kettle);

    const edit = padEntry(pad, "edit-label")!;
    edit.focus();
    pressKey(edit, "Enter");
    const input = target.container.querySelector<HTMLTextAreaElement>(".wardley-label-input");
    expect(input?.value).toBe("Kettle");
    input!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    pad = await selectAndOpenPad(target, kettle);
    const remove = padEntry(pad, "delete")!;
    remove.focus();
    pressKey(remove, " ");
    expect(target.get<ElementRegistry>("elementRegistry").get(kettle.id)).toBeUndefined();
    expect(document.activeElement?.tagName.toLowerCase()).toBe("svg");
  });

  it("hands the focus to the canvas after a pointer click on Delete, so Cmd/Ctrl+Z undoes it", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const kettle = findByLabel(target, "Kettle");
    const pad = await selectAndOpenPad(target, kettle);
    const remove = padEntry(pad, "delete")!;
    remove.focus();
    pointerClick(remove);
    expect(target.get<ElementRegistry>("elementRegistry").get(kettle.id)).toBeUndefined();

    const svg = canvasSvgOf(target);
    expect(document.activeElement).toBe(svg);
    svg.dispatchEvent(
      new KeyboardEvent("keydown", { key: "z", metaKey: true, bubbles: true, cancelable: true }),
    );
    expect(target.get<ElementRegistry>("elementRegistry").get(kettle.id)).toBeDefined();
  });

  it.each(["append", "connect", "evolve"])(
    "hands the focus to the canvas after a pointer click on %s",
    async (action) => {
      const target = mount();
      await target.importDSL(TEA_SHOP);
      const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
      const entry = padEntry(pad, action)!;
      entry.focus();
      pointerClick(entry);
      expect(document.activeElement).toBe(canvasSvgOf(target));
      stopTools(target);
    },
  );

  it.each([
    [
      "evolve-clear",
      "component",
      "title Evolved\ncomponent Kettle [0.43, 0.35]\nevolve Kettle 0.8",
    ],
    ["stroke-style", "drawing", "title Drawn\nline [[0.5, 0.8], [0.4, 0.9], [0.3, 0.85]]"],
  ])("hands the focus to the canvas after a pointer click on %s", async (action, type, dsl) => {
    const target = mount();
    await target.importDSL(dsl);
    const shape = target
      .get<ElementRegistry>("elementRegistry")
      .find((el) => isWardleyShape(el) && el.wardleyType === type) as WardleyShape;
    const pad = await selectAndOpenPad(target, shape);
    const before = target.exportDSL();
    const entry = padEntry(pad, action)!;
    entry.focus();
    pointerClick(entry);
    expect(target.exportDSL()).not.toBe(before);
    expect(document.activeElement).toBe(canvasSvgOf(target));
  });

  it("hands the focus to the canvas after a pointer click on open-link", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    try {
      const target = mount();
      await target.importDSL(`title Linked
url Spec [https://example.com/kettle]
component Kettle [0.43, 0.35] url(Spec)`);
      const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
      const entry = padEntry(pad, "open-link")!;
      entry.focus();
      pointerClick(entry);
      expect(open).toHaveBeenCalledWith(
        "https://example.com/kettle",
        "_blank",
        "noopener,noreferrer",
      );
      expect(document.activeElement).toBe(canvasSvgOf(target));
    } finally {
      open.mockRestore();
    }
  });

  it.each([
    ["edit-label", ".wardley-label-input"],
    ["color", ".wardley-color-picker"],
  ])("leaves the focus in what %s opens", async (action, opened) => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    const entry = padEntry(pad, action)!;
    entry.focus();
    pointerClick(entry);
    expect(document.activeElement?.closest(opened)).not.toBeNull();
  });

  it("appends a connected component with Enter (no pointer to drag to)", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const power = findByLabel(target, "Power");
    const pad = await selectAndOpenPad(target, power);
    const append = padEntry(pad, "append")!;
    append.focus();
    pressKey(append, "Enter");

    const map = target.exportMap();
    const created = map.elements.find((el) => el.label === "Component");
    expect(created).toBeDefined();
    expect(map.edges.some((edge) => edge.from === power.id && edge.to === created!.id)).toBe(true);
    expect(created!.position.visibility).toBeLessThan(power.visibility);
  });

  it("draws every entry with a 16px Lucide icon at stroke 2.5 (guide §5.14)", async () => {
    const target = mount(1024, 768, { chooseLinkTarget: () => Promise.resolve(undefined) });
    await target.importDSL(`title Pad Icons
url Docs [https://example.com/docs]
component Cup of Tea [0.79, 0.61] url(Docs)
component Kettle [0.43, 0.35]
evolve Kettle 0.62
note Watch the price [0.30, 0.20]
line [[0.5, 0.8], [0.4, 0.9], [0.3, 0.85]]
Cup of Tea -> Kettle`);
    const registry = target.get<ElementRegistry>("elementRegistry");
    const targets = [
      findByLabel(target, "Cup of Tea"),
      findByLabel(target, "Kettle"),
      registry.find((el) => isWardleyShape(el) && el.wardleyType === "note"),
      registry.find((el) => isWardleyShape(el) && el.wardleyType === "drawing"),
      registry.find((el) => (el as { wardleyType?: string }).wardleyType === "dependency"),
    ] as unknown as Element[];

    const iconByAction = new Map<string, string>();
    for (const element of targets) {
      target.get<Selection>("selection").select(element);
      await nextFrame();
      const pad = target.container.querySelector<HTMLElement>(".djs-context-pad.open")!;
      for (const entry of pad.querySelectorAll<HTMLElement>(".entry")) {
        const action = entry.dataset["action"]!;
        const icon = entry.querySelector("svg")!;
        expect(icon.getAttribute("width"), action).toBe("16");
        expect(icon.getAttribute("height"), action).toBe("16");
        expect(icon.getAttribute("viewBox"), action).toBe("0 0 24 24");
        expect(icon.getAttribute("stroke-width"), action).toBe("2.5");
        expect(icon.getAttribute("stroke"), action).toBe("currentColor");
        expect(icon.getAttribute("fill"), action).toBe("none");
        expect(icon.getAttribute("stroke-linecap"), action).toBe("round");
        expect(icon.querySelector("mask"), action).toBeNull();
        expect(icon.outerHTML, action).not.toMatch(/#[0-9a-f]{3,8}\b/i);
        iconByAction.set(action, icon.innerHTML);
      }
    }

    expect([...iconByAction.keys()].sort()).toEqual([
      "append",
      "color",
      "connect",
      "delete",
      "edit-label",
      "edit-value",
      "evolve",
      "evolve-clear",
      "link",
      "link-map",
      "open-link",
      "settings",
      "stroke-style",
    ]);
    expect(iconByAction.get("evolve-clear")).not.toBe(iconByAction.get("evolve"));
    expect(iconByAction.get("link-map")).not.toBe(iconByAction.get("link"));
    expect(iconByAction.get("edit-value")).toBe(iconByAction.get("edit-label"));
  });

  it("keeps working for connections", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const connection = target
      .get<ElementRegistry>("elementRegistry")
      .find((el) => (el as { wardleyType?: string }).wardleyType === "dependency")!;
    target.get<Selection>("selection").select(connection);
    await nextFrame();
    const pad = target.container.querySelector<HTMLElement>(".djs-context-pad.open")!;
    const actions = Array.from(pad.querySelectorAll<HTMLElement>(".entry")).map(
      (entry) => entry.dataset["action"],
    );
    expect(actions).toEqual(["edit-value", "delete"]);
  });
});

describe("Link to map…", () => {
  const LINKED_ADDRESS = "details/kettle.wmap";

  /** A host's picker that answers once the test says so. */
  function pendingChoice(): {
    chooseLinkTarget: () => Promise<string | undefined>;
    answer: (address: string | undefined) => void;
  } {
    let answer: (address: string | undefined) => void = () => {};
    return {
      chooseLinkTarget: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
      answer: (address) => answer(address),
    };
  }

  it("is missing in a host that can't choose maps", async () => {
    const target = mount(1024, 768, { openRelativeLink: () => {} });
    await target.importDSL(TEA_SHOP);
    const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    expect(padEntry(pad, "link")).not.toBeNull();
    expect(padEntry(pad, "link-map")).toBeNull();
  });

  it("is missing on elements that carry no link", async () => {
    const target = mount(1024, 768, { chooseLinkTarget: () => Promise.resolve(LINKED_ADDRESS) });
    await target.importDSL(TEA_SHOP);
    const pad = await selectAndOpenPad(target, findByLabel(target, "Business"));
    expect(padEntry(pad, "link-map")).toBeNull();
  });

  it("links a component to the chosen map as one undoable step and offers to open it", async () => {
    const chooseLinkTarget = vi.fn(() => Promise.resolve(LINKED_ADDRESS));
    const target = mount(1024, 768, { openRelativeLink: () => {}, chooseLinkTarget });
    await target.importDSL(TEA_SHOP);
    const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    const entry = padEntry(pad, "link-map")!;
    expect(entry.getAttribute("aria-label")).toBe("Link to map…");
    entry.focus();
    pointerClick(entry);

    expect(document.activeElement).toBe(canvasSvgOf(target));
    await vi.waitFor(() =>
      expect(target.exportMap().elements.find((el) => el.label === "Kettle")).toMatchObject({
        url: LINKED_ADDRESS,
      }),
    );
    expect(chooseLinkTarget).toHaveBeenCalledTimes(1);
    const reopened = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    expect(padEntry(reopened, "open-link")?.getAttribute("aria-label")).toBe(
      `Open link (${LINKED_ADDRESS})`,
    );

    target.get<CommandStack>("commandStack").undo();
    expect(target.exportDSL()).not.toContain(LINKED_ADDRESS);
  });

  it("links a submap from the keyboard and hands the focus to the canvas once the pad re-renders", async () => {
    const target = mount(1024, 768, { chooseLinkTarget: () => Promise.resolve(LINKED_ADDRESS) });
    await target.importDSL(`title Overview
submap Payments [0.5, 0.5]`);
    const pad = await selectAndOpenPad(target, findByLabel(target, "Payments"));
    const entry = padEntry(pad, "link-map")!;
    entry.focus();
    pressKey(entry, "Enter");

    await vi.waitFor(() =>
      expect(target.exportMap().elements.find((el) => el.label === "Payments")).toMatchObject({
        urlRef: LINKED_ADDRESS,
      }),
    );
    expect(pad.isConnected).toBe(false);
    expect(document.activeElement).toBe(canvasSvgOf(target));
  });

  it("keeps the link when the user cancels", async () => {
    const host = pendingChoice();
    const target = mount(1024, 768, { chooseLinkTarget: host.chooseLinkTarget });
    await target.importDSL(mapWithLinkedKettle("https://example.com/kettle"));
    const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    pointerClick(padEntry(pad, "link-map")!);

    host.answer(undefined);
    await nextFrame();

    expect(target.get<CommandStack>("commandStack").canUndo()).toBe(false);
    expect(target.exportMap().elements.find((el) => el.label === "Kettle")).toMatchObject({
      url: "https://example.com/kettle",
    });
  });

  it("links nothing once an import removed the element while the host's picker was open", async () => {
    const host = pendingChoice();
    const target = mount(1024, 768, { chooseLinkTarget: host.chooseLinkTarget });
    await target.importDSL(TEA_SHOP);
    const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    pointerClick(padEntry(pad, "link-map")!);

    await target.importDSL(`title Tea Shop
component Cup of Tea [0.79, 0.61]`);
    host.answer(LINKED_ADDRESS);
    await nextFrame();

    expect(target.exportDSL()).not.toContain(LINKED_ADDRESS);
  });

  it("links the element an import brought back while the host's picker was open", async () => {
    const host = pendingChoice();
    const target = mount(1024, 768, { chooseLinkTarget: host.chooseLinkTarget });
    await target.importDSL(TEA_SHOP);
    const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    pointerClick(padEntry(pad, "link-map")!);

    await target.importDSL(TEA_SHOP);
    host.answer(LINKED_ADDRESS);

    await vi.waitFor(() =>
      expect(target.exportMap().elements.find((el) => el.label === "Kettle")).toMatchObject({
        url: LINKED_ADDRESS,
      }),
    );
  });

  it("links nothing once the canvas was locked while the host's picker was open", async () => {
    const host = pendingChoice();
    const target = mount(1024, 768, { chooseLinkTarget: host.chooseLinkTarget });
    await target.importDSL(TEA_SHOP);
    const pad = await selectAndOpenPad(target, findByLabel(target, "Kettle"));
    pointerClick(padEntry(pad, "link-map")!);

    target.get<WardleyReadOnly>("wardleyReadOnly").setReadOnly(true);
    host.answer(LINKED_ADDRESS);
    await nextFrame();

    expect(target.exportDSL()).not.toContain(LINKED_ADDRESS);
  });
});

describe("keyboard isolation from the editor shortcuts", () => {
  it("moves focus between pad entries with arrow keys instead of nudging the element", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const kettle = findByLabel(target, "Kettle");
    const position = { x: kettle.x, y: kettle.y };
    const pad = await selectAndOpenPad(target, kettle);
    const edit = padEntry(pad, "edit-label")!;
    edit.focus();

    const event = pressKey(edit, "ArrowRight");
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(padEntry(pad, "append"));
    pressKey(document.activeElement as HTMLElement, "ArrowLeft");
    expect(document.activeElement).toBe(edit);
    pressKey(edit, "End");
    expect(document.activeElement).toBe(padEntry(pad, "delete"));
    expect({ x: kettle.x, y: kettle.y }).toEqual(position);

    pressKey(document.activeElement as HTMLElement, "Escape");
    expect(document.activeElement?.tagName.toLowerCase()).toBe("svg");
  });
});
