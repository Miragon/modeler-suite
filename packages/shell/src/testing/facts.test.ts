import { describe, expect, it } from "vitest";
import {
  buildShell,
  buildWebShell,
  clearShellPage,
  clearWebPage,
  place,
  useSerializingPage,
} from "../../test/support/probe-page.js";
import { MODE_ROLES, ShellProbes } from "./facts.js";
import { KitPage } from "./kit-page.js";

describe("ShellProbes in a page", () => {
  const page = useSerializingPage(clearShellPage);

  it("snapshots ARIA, menu and appearance facts", async () => {
    buildShell();
    const aria = await KitPage.of(page).inPage(ShellProbes.ariaProbe, { root: ".cd-shell" });
    expect(aria?.order).toEqual([
      "menu",
      "palette",
      "canvas",
      "status",
      "problems",
      "legend",
      "zoom",
    ]);
    expect(aria?.controlled?.attributes.role).toBe("menu");
    expect(aria?.entries.map((entry) => entry.group)).toEqual(["tools", "tools"]);
    expect(aria?.legendTitle).toBe("Legend");
    expect(aria?.legendClose?.attributes["aria-label"]).toBe("Close legend");
    expect(aria?.status?.visible).toBe(false);

    const menu = await KitPage.of(page).inPage(ShellProbes.menuProbe, { root: ".cd-shell" });
    const noChip = { shortcut: "", keyShortcuts: null, description: "" };
    expect(menu?.items).toEqual([
      {
        role: "menuitemradio",
        name: "Big picture",
        checked: "true",
        disabled: null,
        haspopup: null,
        group: "Level",
        ...noChip,
      },
      {
        role: "menuitem",
        name: "Export as PNG",
        checked: null,
        disabled: null,
        haspopup: null,
        group: null,
        ...noChip,
      },
    ]);

    document.documentElement.setAttribute("data-cd-theme", "light");
    const zoom = document.querySelector('[data-chrome="zoom"]')!;
    zoom.setAttribute("data-cd-theme", "dark");
    const facts = await KitPage.of(page).inPage(ShellProbes.appearanceProbe, {
      root: ".cd-shell",
      roles: MODE_ROLES,
    });
    expect(facts?.themed.map((entry) => [entry.relation, entry.theme])).toEqual([
      ["ancestor", "light"],
      ["descendant", "dark"],
    ]);
    expect(facts?.parts.map((entry) => entry.name)).toEqual([
      "root",
      "canvas",
      "menu",
      "palette",
      "problems",
      "legend",
      "zoom",
      "unknown",
      "dropdown",
    ]);
    document.documentElement.removeAttribute("data-cd-theme");
  });

  it("reads the surround and the read-only state", async () => {
    const root = buildShell();
    root.style.setProperty("--cd-ui-grund", "rgb(249, 247, 247)");
    root.style.setProperty("--cd-ui-text", "rgb(29, 29, 29)");
    root.querySelector<HTMLElement>(".cd-shell-canvas")!.style.backgroundColor =
      "rgb(249, 247, 247)";

    const surround = await KitPage.of(page).inPage(ShellProbes.surroundProbe, {
      root: ".cd-shell",
    });
    expect(surround?.container).toBe(true);
    expect(surround?.painted?.description).toBe("div.cd-shell-canvas");
    expect(root.querySelector("[data-modeler-shell-conformance]")).toBeNull();

    root.setAttribute("data-readonly", "");
    root.querySelector('[data-chrome="status"]')!.removeAttribute("hidden");
    await expect(
      KitPage.of(page).inPage(ShellProbes.readOnlyStateProbe, { root: ".cd-shell" }),
    ).resolves.toMatchObject({
      readOnly: true,
      status: { attributes: { role: "alert" }, visible: true },
    });
    await expect(
      KitPage.of(page).inPage(ShellProbes.readOnlyStateProbe, { root: ".nothing" }),
    ).resolves.toBeNull();
  });

  it("lists the open menu's entries with the group the shell wrote on them", async () => {
    const root = buildShell();
    await expect(
      KitPage.of(page).inPage(ShellProbes.menuEntriesProbe, { root: ".nothing" }),
    ).resolves.toBeNull();
    const menu = root.querySelector('[role="menu"]')!;
    menu.innerHTML = `
      <div role="group" aria-label="Level" data-menu-id="level" data-menu-group="model"><div role="menuitemradio" aria-checked="true">Big picture</div></div>
      <button role="menuitemcheckbox" data-menu-id="legend" data-menu-group="model" aria-checked="true">Legend</button>
      <div role="separator"></div>
      <button role="menuitem" data-menu-id="export-png" data-menu-group="export" aria-disabled="true">Export as PNG</button>
      <div role="separator"></div>
      <button role="menuitem" data-menu-id="shortcuts" data-menu-group="help" aria-haspopup="dialog">Keyboard shortcuts…</button>
      <button role="menuitem" data-menu-id="clear" data-menu-group="model" data-danger aria-keyshortcuts="Meta+Backspace">Clear<span class="cd-shell-menu-shortcut" aria-hidden="true">⌘⌫</span></button>
      <button role="menuitem">Foreign</button>`;
    for (const item of menu.querySelectorAll("[role^='menuitem']")) place(item, 0, 0, 10, 10);
    const rest = {
      value: null,
      checked: null,
      icon: false,
      popup: null,
      keyShortcuts: null,
      shortcut: null,
      danger: false,
    };
    await expect(
      KitPage.of(page).inPage(ShellProbes.menuEntriesProbe, { root: ".cd-shell" }),
    ).resolves.toEqual([
      {
        name: "Big picture",
        role: "menuitemradio",
        menuId: "level",
        disabled: false,
        group: "model",
        ...rest,
        checked: "true",
      },
      {
        name: "Legend",
        role: "menuitemcheckbox",
        menuId: "legend",
        disabled: false,
        group: "model",
        ...rest,
        checked: "true",
      },
      {
        name: "Export as PNG",
        role: "menuitem",
        menuId: "export-png",
        disabled: true,
        group: "export",
        ...rest,
      },
      {
        name: "Keyboard shortcuts…",
        role: "menuitem",
        menuId: "shortcuts",
        disabled: false,
        group: "help",
        ...rest,
        popup: "dialog",
      },
      {
        name: "Clear",
        role: "menuitem",
        menuId: "clear",
        disabled: false,
        group: "model",
        ...rest,
        keyShortcuts: "Meta+Backspace",
        shortcut: "⌘⌫",
        danger: true,
      },
      { name: "Foreign", role: "menuitem", menuId: null, disabled: false, group: null, ...rest },
    ]);
  });

  it("names menu items as assistive technology does, leaving out what it skips", async () => {
    const root = buildShell();
    root.insertAdjacentHTML(
      "beforeend",
      '<span id="n1">Map</span><span id="n2" aria-label="size…">x</span>',
    );
    const menu = root.querySelector('[role="menu"]')!;
    menu.innerHTML = `
      <button role="menuitem" aria-haspopup="dialog"><span>Keyboard shortcuts…</span><span><span class="cd-shell-menu-shortcut" aria-hidden="true">?</span></span></button>
      <button role="menuitem" aria-label=" ">Export <span hidden>as</span><span style="display: none">to</span> PNG</button>
      <button role="menuitem" aria-label="Open file">Open…</button>
      <button role="menuitem" aria-labelledby="n1 missing n2" aria-label="Ignored">Ignored</button>
      <button role="menuitem"><span style="visibility: hidden">Gone <b style="visibility: visible">Shown</b></span> <svg aria-label="Warning"></svg></button>
      <button role="menuitem"><span style="visibility: hidden" aria-label="Hidden label">x</span>Save…</button>
      <button role="menuitem"><img alt="Picture"> Insert…</button>
      <button role="menuitem"><span style="display: block">Keyboard</span><span style="display: inline-block">map…</span></button>
      <button role="menuitem" title="Tooltip name"><span aria-hidden="true">X</span></button>`;
    for (const item of menu.querySelectorAll("[role^='menuitem']")) place(item, 0, 0, 10, 10);
    const names = [
      "Keyboard shortcuts…",
      "Export PNG",
      "Open file",
      "Map size…",
      "Shown Warning",
      "Save…",
      "Picture Insert…",
      "Keyboard map…",
      "Tooltip name",
    ];
    const items =
      (await KitPage.of(page).inPage(ShellProbes.menuProbe, { root: ".cd-shell" }))?.items ?? [];
    expect(items.map((item) => item.name)).toEqual(names);
    const entries =
      (await KitPage.of(page).inPage(ShellProbes.menuEntriesProbe, { root: ".cd-shell" })) ?? [];
    expect(entries.map((entry) => entry.name)).toEqual(names);
  });

  it("reads a menu item's shortcut chip, aria-keyshortcuts and description", async () => {
    const root = buildShell();
    const menu = root.querySelector('[role="menu"]')!;
    menu.innerHTML = `
      <button role="menuitem" aria-keyshortcuts="Meta+E">Export as SVG<span class="cd-shell-menu-shortcut" aria-hidden="true">⌘E</span></button>
      <button role="menuitem" aria-describedby="c2 missing">Go to diagram<span id="c2" class="cd-shell-menu-shortcut" aria-hidden="true"> G  then D </span></button>
      <button role="menuitem" aria-describedby="c3">Print<span id="c3" class="cd-shell-menu-shortcut" hidden>⌘P</span></button>
      <button role="menuitem">Plain</button>`;
    for (const element of menu.querySelectorAll("[role^='menuitem'], .cd-shell-menu-shortcut")) {
      place(element, 0, 0, 10, 10);
    }
    const items =
      (await KitPage.of(page).inPage(ShellProbes.menuProbe, { root: ".cd-shell" }))?.items ?? [];
    expect(
      items.map(({ name, shortcut, keyShortcuts, description }) => ({
        name,
        shortcut,
        keyShortcuts,
        description,
      })),
    ).toEqual([
      { name: "Export as SVG", shortcut: "⌘E", keyShortcuts: "Meta+E", description: "" },
      { name: "Go to diagram", shortcut: "G then D", keyShortcuts: null, description: "G then D" },
      { name: "Print", shortcut: "", keyShortcuts: null, description: "⌘P" },
      { name: "Plain", shortcut: "", keyShortcuts: null, description: "" },
    ]);
  });

  it("tells whether the focus is on the canvas <svg> or on the control the kit activated", async () => {
    const root = buildShell();
    const zoomIn = '[data-chrome="zoom"] [data-zoom="in"]';
    const at = () =>
      KitPage.of(page).inPage(ShellProbes.focusPlaceProbe, { root: ".cd-shell", selector: zoomIn });
    root.querySelector<HTMLElement>('[data-zoom="in"]')!.focus();
    await expect(at()).resolves.toEqual({ focused: "button", canvas: false, control: true });
    root.querySelector<SVGElement>(".djs-container > svg")!.focus();
    await expect(at()).resolves.toEqual({ focused: "svg", canvas: true, control: false });
    root.querySelector<HTMLElement>('[data-action="lasso-tool"]')!.focus();
    await expect(at()).resolves.toEqual({
      focused: "div.entry",
      canvas: false,
      control: false,
    });
    (document.activeElement as HTMLElement).blur();
    await expect(at()).resolves.toEqual({ focused: "<body>", canvas: false, control: false });
  });
});

describe("ShellProbes of the web column (0.2)", () => {
  const page = useSerializingPage(clearWebPage);

  it("snapshots the primary action, the legal links, the pill's list and the web DOM order", async () => {
    buildWebShell();
    const facts = await KitPage.of(page).inPage(ShellProbes.ariaProbe, { root: ".cd-shell" });
    expect(facts?.order).toEqual([
      "menu",
      "primary",
      "palette",
      "canvas",
      "hint",
      "empty-state",
      "problems",
      "legal",
      "zoom",
      "toasts",
    ]);
    expect(facts?.primary?.attributes["aria-label"]).toBe("Share");
    expect(facts?.primaryCollapsed).toBe(true);
    expect(facts?.legal?.tag).toBe("nav");
    expect(facts?.legalLinks).toEqual([
      {
        text: "© 2026 Miragon GmbH",
        href: "https://www.miragon.io/",
        lang: null,
        target: "_blank",
        rel: "noopener noreferrer",
      },
      {
        text: "Impressum",
        href: "https://www.miragon.io/impressum/",
        lang: "de",
        target: "_blank",
        rel: "noopener noreferrer",
      },
    ]);
    expect(facts?.problemsControlled?.attributes.role).toBe("dialog");
  });
});
