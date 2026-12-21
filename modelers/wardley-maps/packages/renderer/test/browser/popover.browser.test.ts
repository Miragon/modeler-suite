import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import {
  createAxisLabelsPopover,
  createMapSizePopover,
  createTitleDialog,
} from "../../src/index.js";
import { MenuHosts, chromeOf, popoverPanel, pressEscape } from "./support/menu-hosts.js";
import "../../src/assets/wardley.css";

const hosts = new MenuHosts();
const mount = () => hosts.mount();
const keep = <T extends { destroy(): void }>(handle: T): T => hosts.keep(handle);

afterEach(() => hosts.destroyAll());

// diagram-js's dragging puts down the tool it holds armed on any Escape `keyup` on the document,
// whatever its target. The popover takes Escape on `keydown` and stops it at its panel, before the
// shell's chrome sees it, so it keeps the `keyup` from the page itself (guide §5.4, #482).
describe("Escape in a popover and a tool armed from the palette (#498)", () => {
  const POPOVERS = {
    "Map size…": createMapSizePopover,
    "X-axis labels…": createAxisLabelsPopover,
  };

  type Mounted = Awaited<ReturnType<typeof mount>>;

  function lassoEntry(target: Mounted): HTMLElement {
    const found = target.root.querySelector<HTMLElement>(
      '.djs-palette .entry[data-action="lasso-tool"]',
    );
    if (!found) throw new Error("no lasso entry");
    return found;
  }

  /** The lasso entry's `aria-pressed` and the drag that holds the lasso armed (null: none). */
  function lassoState(target: Mounted): [string | null, string | null] {
    return [
      lassoEntry(target).getAttribute("aria-pressed"),
      target.modeler.get<Dragging>("dragging").context()?.prefix ?? null,
    ];
  }

  const ARMED_LASSO = ["true", "lasso.selection"];
  const RELEASED_LASSO = ["false", null];

  function focusLassoEntry(target: Mounted): void {
    lassoEntry(target).focus({ focusVisible: true } as FocusOptions);
    expect(document.activeElement).toBe(lassoEntry(target));
  }

  async function armTheLasso(target: Mounted): Promise<void> {
    focusLassoEntry(target);
    await userEvent.keyboard(" ");
    expect(lassoState(target)).toEqual(ARMED_LASSO);
  }

  it.each(Object.entries(POPOVERS))(
    "keeps the lasso armed when Escape closes %s, and the next Escape on its entry puts it down",
    async (_, create) => {
      const target = await mount();
      await armTheLasso(target);
      target.trigger.focus();
      const popover = keep(create(chromeOf(target), target.modeler));
      popover.open();
      expect(document.activeElement?.closest(".wardley-popover")).not.toBeNull();

      await userEvent.keyboard("{Escape}");
      expect(popover.isOpen()).toBe(false);
      expect(document.activeElement).toBe(target.trigger);
      expect(lassoState(target)).toEqual(ARMED_LASSO);

      focusLassoEntry(target);
      await userEvent.keyboard("{Escape}");
      expect(lassoState(target)).toEqual(RELEASED_LASSO);
    },
  );

  it("lets the next Escape through when the press that closed the popover was never released", async () => {
    const target = await mount();
    await armTheLasso(target);
    const popover = keep(createMapSizePopover(chromeOf(target), target.modeler));
    popover.open();
    // The window lost the focus while the key was down, so no keyup follows this press.
    pressEscape(popoverPanel(target, "wardley-map-size").querySelector("select")!);
    expect(popover.isOpen()).toBe(false);
    expect(lassoState(target)).toEqual(ARMED_LASSO);

    focusLassoEntry(target);
    await userEvent.keyboard("{Escape}");
    expect(lassoState(target)).toEqual(RELEASED_LASSO);
  });
});

describe("the popovers and dialogs in high contrast (guide §5.3, §6)", () => {
  const page = document.documentElement;

  afterEach(() => {
    page.removeAttribute("data-cd-theme");
    page.removeAttribute("data-cd-kontrast");
  });

  function roleColour(scope: HTMLElement, role: string): string {
    const probe = document.createElement("span");
    probe.style.color = `var(${role})`;
    scope.append(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  }

  /** The popover with its focused field, then the title dialog with its primary button. */
  async function chromeIn(mode: (root: HTMLElement) => void) {
    const target = await mount();
    mode(target.root);
    const popover = keep(createAxisLabelsPopover(chromeOf(target), target.modeler));
    popover.open();
    const panel = popoverPanel(target, "wardley-axis-labels");
    const field = panel.querySelector<HTMLInputElement>("input")!;
    expect(document.activeElement).toBe(field);
    const popoverLook = {
      shadow: getComputedStyle(panel).boxShadow,
      border: getComputedStyle(panel).borderTopColor,
      focusRing: getComputedStyle(field).outlineWidth,
    };
    popover.close();

    const dialog = keep(createTitleDialog(chromeOf(target), target.modeler));
    dialog.open();
    const element = target.root.querySelector<HTMLDialogElement>("dialog.wardley-title-dialog")!;
    const dialogPanel = element.querySelector<HTMLElement>(".wardley-dialog-panel")!;
    const primary = element.querySelector<HTMLElement>('.wardley-button[data-variant="primary"]')!;
    return {
      root: target.root,
      popover: popoverLook,
      dialog: {
        shadow: getComputedStyle(dialogPanel).boxShadow,
        border: getComputedStyle(dialogPanel).borderTopColor,
        primaryShadow: getComputedStyle(primary).boxShadow,
      },
    };
  }

  function expectHighContrast(chrome: Awaited<ReturnType<typeof chromeIn>>): void {
    const contour = roleColour(chrome.root, "--cd-ui-kontur");
    expect(chrome.popover).toEqual({ shadow: "none", border: contour, focusRing: "3px" });
    expect(chrome.dialog).toEqual({ shadow: "none", border: contour, primaryShadow: "none" });
  }

  it("drops the shadows, draws contour borders and widens the focus on a high-contrast page", async () => {
    page.setAttribute("data-cd-kontrast", "hoch");
    expectHighContrast(await chromeIn(() => {}));
  });

  it("follows a high-contrast carrier around the chrome on a page in normal contrast", async () => {
    expectHighContrast(
      await chromeIn((root) => {
        root.setAttribute("data-cd-theme", "light");
        root.setAttribute("data-cd-kontrast", "hoch");
      }),
    );
  });

  it("keeps normal contrast for a carrier in normal contrast on a high-contrast page", async () => {
    page.setAttribute("data-cd-theme", "dark");
    page.setAttribute("data-cd-kontrast", "hoch");
    const chrome = await chromeIn((root) => root.setAttribute("data-cd-theme", "light"));
    const line = roleColour(chrome.root, "--cd-ui-linie");
    expect(chrome.popover).toMatchObject({ border: line, focusRing: "2px" });
    expect(chrome.popover.shadow).not.toBe("none");
    expect(chrome.dialog.border).toBe(line);
    expect(chrome.dialog.shadow).not.toBe("none");
    expect(chrome.dialog.primaryShadow).not.toBe("none");
  });
});
