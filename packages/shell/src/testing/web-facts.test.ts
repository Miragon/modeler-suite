import { describe, expect, it } from "vitest";
import {
  buildWebShell,
  clearWebPage,
  place,
  rect,
  useSerializingPage,
} from "../../test/support/probe-page.js";
import { PageProbes } from "./page-tools.js";
import { WebProbes } from "./web-facts.js";
import { KitPage } from "./kit-page.js";

describe("WebProbes of the web column (0.2)", () => {
  const page = useSerializingPage(clearWebPage);

  it("reads <html>'s mode, its metas and the stored choice, also from a blocked storage", async () => {
    document.documentElement.setAttribute("data-cd-theme", "system");
    document.documentElement.setAttribute("data-cd-kontrast", "hoch");
    document.documentElement.classList.add("cd-shell-no-transition");
    document.head.innerHTML = `
      <meta name="color-scheme" content="light dark">
      <meta name="theme-color" content="#335DE5" media="(prefers-color-scheme: light)">
      <meta name="theme-color" content="#1D1D1D" media="(prefers-color-scheme: dark)">`;
    localStorage.setItem("miragon.darstellung", "dark");
    await expect(
      KitPage.of(page).inPage(WebProbes.webModeProbe, { key: "miragon.darstellung" }),
    ).resolves.toEqual({
      theme: "system",
      kontrast: "hoch",
      colorScheme: "light dark",
      themeColors: [
        { content: "#335DE5", media: "(prefers-color-scheme: light)" },
        { content: "#1D1D1D", media: "(prefers-color-scheme: dark)" },
      ],
      stored: "dark",
      storageBlocked: false,
      noTransition: true,
    });
    // A browser that blocks storage throws on reading window.localStorage itself.
    const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });
    try {
      await expect(
        KitPage.of(page).inPage(WebProbes.webModeProbe, { key: "miragon.darstellung" }),
      ).resolves.toMatchObject({
        stored: null,
        storageBlocked: true,
      });
    } finally {
      if (descriptor) Object.defineProperty(window, "localStorage", descriptor);
      else delete (window as { localStorage?: unknown }).localStorage;
    }
  });

  it("records a mode switch with its frames until the kit reads it", async () => {
    document.head.innerHTML = `<meta name="color-scheme" content="light dark"><meta name="theme-color" content="#335DE5" media="(prefers-color-scheme: light)">`;
    await KitPage.of(page).inPage(WebProbes.watchModeProbe, null);
    const html = document.documentElement;
    html.classList.add("cd-shell-no-transition");
    html.setAttribute("data-cd-theme", "dark");
    html.setAttribute("data-cd-kontrast", "hoch");
    document.querySelector('meta[name="color-scheme"]')!.setAttribute("content", "dark");
    document.querySelector('meta[name="theme-color"]')!.setAttribute("content", "#1D1D1D");
    await new Promise((resolve) => setTimeout(resolve, 0));
    const changes = await KitPage.of(page).inPage(WebProbes.modeChangesProbe, null);
    expect(changes.map((change) => [change.part, change.value])).toEqual([
      ["no-transition", "on"],
      ["theme", "dark"],
      ["kontrast", "hoch"],
      ["color-scheme", "dark"],
      ["theme-color", "#1D1D1D (prefers-color-scheme: light)"],
    ]);
    expect(new Set(changes.map((change) => change.frame)).size).toBe(1);
    await expect(KitPage.of(page).inPage(WebProbes.modeChangesProbe, null)).resolves.toEqual([]);
  });

  it("reads the top row: palette width, menu edge and the primary action", async () => {
    const root = buildWebShell();
    const palette = root.querySelector<HTMLElement>('[data-chrome="palette"]')!;
    for (const [property, value] of [
      ["offsetWidth", 648],
      ["clientWidth", 646],
      ["scrollWidth", 646],
    ] as const) {
      Object.defineProperty(palette, property, { value, configurable: true });
    }
    await expect(
      KitPage.of(page).inPage(WebProbes.topRowProbe, { root: ".cd-shell" }),
    ).resolves.toEqual({
      container: { width: 1280, height: 900 },
      paletteRow: "top",
      paletteWidth: 648,
      menuRight: 52,
      primary: {
        box: { left: 1228, top: 12, width: 40, height: 40 },
        client: { x: 1248, y: 32 },
        collapsed: true,
        ariaLabel: "Share",
        describedBy: null,
        label: null,
      },
    });
    root.removeAttribute("data-primary");
    const label = root.querySelector<HTMLElement>(".cd-shell-primary-label")!;
    label.hidden = false;
    place(label, 1252, 22, 38, 20);
    await expect(
      KitPage.of(page).inPage(WebProbes.topRowProbe, { root: ".cd-shell" }),
    ).resolves.toMatchObject({
      primary: { collapsed: false, label: "Share" },
    });
    await expect(
      KitPage.of(page).inPage(WebProbes.topRowProbe, { root: ".nothing" }),
    ).resolves.toBeNull();
  });

  it("counts clicks on the primary action until the stand-ins go", async () => {
    const root = buildWebShell();
    await expect(
      KitPage.of(page).inPage(WebProbes.countClicksProbe, {
        root: ".cd-shell",
        selector: '[data-chrome="primary"]',
      }),
    ).resolves.toBe(true);
    const primary = root.querySelector<HTMLElement>('[data-chrome="primary"]')!;
    primary.click();
    primary.click();
    await expect(KitPage.of(page).inPage(WebProbes.clicksProbe, null)).resolves.toBe(2);
    await KitPage.of(page).inPage(PageProbes.removeInjectedProbe, null);
    primary.click();
    await expect(KitPage.of(page).inPage(WebProbes.clicksProbe, null)).resolves.toBe(2);
    await expect(
      KitPage.of(page).inPage(WebProbes.countClicksProbe, {
        root: ".cd-shell",
        selector: ".nothing",
      }),
    ).resolves.toBe(false);
  });

  it("reads the start screen, the work chrome it hides and the inert canvas", async () => {
    buildWebShell();
    const facts = await KitPage.of(page).inPage(WebProbes.emptyStateProbe, {
      root: ".cd-shell",
      work: ["menu", "zoom", "legend"],
    });
    expect(facts).toEqual({
      shown: true,
      card: {
        visible: true,
        box: { left: 440, top: 300, width: 400, height: 300 },
        tag: "section",
        labelledBy: "Demo Modeler",
      },
      komet: { tag: "img", alt: "", width: 64, height: 64 },
      heading: { tag: "h1", text: "Demo Modeler" },
      buttons: [
        { variant: "primary", name: "New diagram", height: 36, client: { x: 560, y: 518 } },
        { variant: "ghost", name: "Show example", height: 36, client: { x: 688, y: 518 } },
      ],
      hint: "Or drop a file here · Open a file… ⌘O",
      openLink: { name: "Open a file…", keyShortcuts: "Meta+O", chip: "⌘O", underlined: true },
      work: [
        { name: "menu", visibility: expect.any(String), visible: true },
        { name: "zoom", visibility: "hidden", visible: false },
        { name: "hint", visibility: "hidden", visible: false },
      ],
      canvasInert: true,
      legalVisible: true,
    });
    document.querySelector(".cd-shell-empty-state-open")!.removeAttribute("style");
    const plain = await KitPage.of(page).inPage(WebProbes.emptyStateProbe, {
      root: ".cd-shell",
      work: [],
    });
    expect(plain?.openLink?.underlined).toBe(false);
  });

  it("reads each legal link's lines and the link after each separator", async () => {
    const root = buildWebShell();
    place(root.querySelector('[data-chrome="legal"] a[lang]')!, 160, 868, 66, 20);
    place(root.querySelector('[data-chrome="legal"] a:not([lang])')!, 20, 848, 130, 40);
    place(root.querySelector('[data-chrome="legal"] [aria-hidden="true"]')!, 152, 868, 6, 20);
    const original = Range.prototype.getClientRects;
    // a range over a link stands for its line boxes: the copyright on two lines, Impressum on one
    Range.prototype.getClientRects = function (this: Range) {
      const box = (this.startContainer as Element).getBoundingClientRect();
      const lines = Math.round(box.height / 20);
      return Array.from({ length: lines }, (_, line) =>
        rect(box.left, box.top + line * 20, box.width, 20),
      ) as unknown as DOMRectList;
    };
    try {
      const facts = await KitPage.of(page).inPage(WebProbes.legalLineProbe, { root: ".cd-shell" });
      expect(facts?.links.map((link) => [link.text, link.lines])).toEqual([
        ["© 2026 Miragon GmbH", [858, 878]],
        ["Impressum", [878]],
      ]);
      expect(facts?.separators).toEqual([{ centerY: 878, next: 1 }]);
    } finally {
      Range.prototype.getClientRects = original;
    }
  });

  it("names the owner of the focus and blurs it", async () => {
    const root = buildWebShell();
    await expect(
      KitPage.of(page).inPage(WebProbes.focusOwnerProbe, { root: ".cd-shell" }),
    ).resolves.toEqual({
      owner: "body",
      description: "<body>",
    });
    root.querySelector<HTMLElement>('[data-variant="primary"]')!.focus();
    await expect(
      KitPage.of(page).inPage(WebProbes.focusOwnerProbe, { root: ".cd-shell" }),
    ).resolves.toEqual({
      owner: "empty-state",
      description: "button",
    });
    root.querySelector(".cd-shell-canvas")!.removeAttribute("inert");
    root.querySelector<SVGElement>(".djs-container > svg")!.focus();
    await expect(
      KitPage.of(page).inPage(WebProbes.focusOwnerProbe, { root: ".cd-shell" }),
    ).resolves.toMatchObject({
      owner: "canvas",
    });
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    await expect(
      KitPage.of(page).inPage(WebProbes.focusOwnerProbe, { root: ".cd-shell" }),
    ).resolves.toMatchObject({
      owner: "outside",
    });
    await KitPage.of(page).inPage(WebProbes.blurProbe, null);
    expect(document.activeElement).toBe(document.body);
  });

  it("reads the pill, the list it controls, its rows and the focus", async () => {
    const root = buildWebShell();
    root.querySelector<HTMLElement>("button.cd-shell-problem")!.focus();
    const facts = await KitPage.of(page).inPage(WebProbes.popoverProbe, { root: ".cd-shell" });
    expect(facts?.pill).toMatchObject({
      attributes: { "aria-haspopup": "dialog", "aria-controls": "p1" },
      box: { left: 12, top: 820, width: 120, height: 40 },
      client: { x: 72, y: 840 },
      visible: true,
    });
    expect(facts?.popover).toMatchObject({
      visible: true,
      title: "Problems",
      attributes: { role: "dialog" },
    });
    expect(facts?.rows).toEqual([
      {
        button: true,
        height: 56,
        icon: true,
        text: "The box has no name. Box 1",
        client: { x: 172, y: 728 },
      },
      {
        button: false,
        height: 36,
        icon: true,
        text: "Two boxes overlap.",
        client: { x: 172, y: 778 },
      },
    ]);
    expect(facts?.focus).toBe("popover");
    root.querySelector<HTMLElement>('[data-chrome="problems"]')!.focus();
    await expect(
      KitPage.of(page).inPage(WebProbes.popoverProbe, { root: ".cd-shell" }),
    ).resolves.toMatchObject({
      focus: "pill",
    });
  });
});
