import { afterEach, describe, expect, it } from "vitest";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element } from "diagram-js/lib/model/Types";
import { Modeler } from "../../src/index.js";
import { isWardleyShape, type WardleyShape } from "../../src/model/di-types.js";
import type WardleyLinkEditing from "../../src/link-editing/WardleyLinkEditing.js";
import "../../src/assets/wardley.css";
import {
  TEA_SHOP,
  nextFrame,
  padEntry,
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

describe("links (OWM url)", () => {
  it("sets a link on a palette-created submap that round-trips through the DSL", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const entry = target.container.querySelector<HTMLElement>(
      '.djs-palette .entry[data-action="create.submap"]',
    )!;
    pressKey(entry, "Enter");
    (document.activeElement as HTMLElement | null)?.blur();
    const submap = findByLabel(target, "Submap");
    expect(submap.businessObject).toBeUndefined();

    const pad = await selectAndOpenPad(target, submap);
    const link = padEntry(pad, "link")!;
    link.focus();
    pressKey(link, "Enter");
    const input = target.container.querySelector<HTMLInputElement>(".wardley-link-input")!;
    expect(document.activeElement).toBe(input);
    input.value = " https://example.com/sub[map]\n.wmap ";
    pressKey(input, "Enter");

    const commandStack = target.get<CommandStack>("commandStack");
    const dsl = target.exportDSL();
    expect(dsl).toMatch(/^url \S.* \[https:\/\/example\.com\/submap\.wmap\]$/m);
    expect(dsl).toMatch(/^submap Submap \[[^\]]+\] url\(.+\)$/m);

    commandStack.undo();
    expect(target.exportDSL()).not.toContain("example.com");
    commandStack.redo();

    await target.importDSL(target.exportDSL());
    const reimported = target.exportMap().elements.find((el) => el.label === "Submap");
    expect(reimported).toMatchObject({ urlRef: "https://example.com/submap.wmap" });
  });

  it("stores a component link and offers to open it", async () => {
    const target = mount(1024, 768, { openRelativeLink: () => {} });
    await target.importDSL(TEA_SHOP);
    const kettle = findByLabel(target, "Kettle");
    const linkEditing = target.get<WardleyLinkEditing>("wardleyLinkEditing");
    expect(linkEditing.setLink(kettle, "./kettle.wmap")).toBe(true);
    expect(target.exportMap().elements.find((el) => el.label === "Kettle")).toMatchObject({
      url: "./kettle.wmap",
    });
    const pad = await selectAndOpenPad(target, kettle);
    expect(padEntry(pad, "open-link")).not.toBeNull();
    expect(padEntry(pad, "link")?.getAttribute("aria-label")).toBe("Edit link…");
  });

  it("rejects javascript: addresses when editing and never offers to open them", async () => {
    const target = mount();
    await target.importDSL(TEA_SHOP);
    const kettle = findByLabel(target, "Kettle");
    const linkEditing = target.get<WardleyLinkEditing>("wardleyLinkEditing");
    expect(linkEditing.setLink(kettle, "javascript:alert(1)")).toBe(false);
    expect(linkEditing.setLink(kettle, "java\nscript:alert(1)")).toBe(false);

    linkEditing.activate(kettle);
    const input = target.container.querySelector<HTMLInputElement>(".wardley-link-input")!;
    input.value = "JavaScript:alert(1)";
    pressKey(input, "Enter");
    expect(input.isConnected).toBe(true);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    // The same visible, announced error as the name editor, not a hover-only tooltip.
    expect(input.classList.contains("wardley-label-input--error")).toBe(true);
    expect(input.hasAttribute("title")).toBe(false);
    const caption = document.getElementById(input.getAttribute("aria-describedby")!)!;
    expect(caption.getAttribute("role")).toBe("alert");
    expect(caption.textContent).toContain("relative path");
    pressKey(input, "Escape");
    expect(caption.isConnected).toBe(false);
    expect(target.exportMap().elements.find((el) => el.label === "Kettle")).not.toHaveProperty(
      "url",
    );

    await target.importDSL(`title Shared
url Evil [javascript:alert(1)]
component Trap [0.5, 0.5] url(Evil)`);
    const trap = findByLabel(target, "Trap");
    const pad = await selectAndOpenPad(target, trap);
    expect(padEntry(pad, "open-link")).toBeNull();
  });
});
